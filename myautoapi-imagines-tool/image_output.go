package main

import (
	"bytes"
	"encoding/binary"
	"errors"
	"fmt"
	"image/jpeg"
	"image/png"
	"os"
	"path/filepath"
)

func prepareImageOutput(root string) error {
	if err := os.MkdirAll(root, 0o777); err != nil {
		return err
	}
	probe, err := os.CreateTemp(root, ".myautoapi-write-*.tmp")
	if err != nil {
		return err
	}
	source := probe.Name()
	defer os.Remove(source)
	_, writeErr := probe.WriteString("1")
	if err := errors.Join(writeErr, probe.Close()); err != nil {
		return err
	}
	target := source + ".check"
	if err := publishImageFile(source, target); err != nil {
		return err
	}
	return os.Remove(target)
}

func saveOutputImage(root, requestedName, extension string, content []byte, number int) (string, error) {
	baseName := sanitizeOutputName(requestedName)
	if number > 0 {
		baseName = fmt.Sprintf("%s-%d", baseName, number)
	}
	staged, err := os.CreateTemp(root, ".myautoapi-image-*.tmp")
	if err != nil {
		return "", err
	}
	defer os.Remove(staged.Name())
	_, writeErr := staged.Write(content)
	if writeErr == nil {
		writeErr = staged.Sync()
	}
	if err := errors.Join(writeErr, staged.Close()); err != nil {
		return "", err
	}
	for attempt := 1; attempt <= 999; attempt++ {
		name := baseName
		if attempt > 1 {
			name = fmt.Sprintf("%s-%d", baseName, attempt)
		}
		path := filepath.Join(root, name+"."+extension)
		err := publishImageFile(staged.Name(), path)
		if os.IsExist(err) {
			continue
		}
		if err != nil {
			return "", err
		}
		return path, nil
	}
	return "", errors.New("同名图片过多，请换一个文件名。")
}

func completeImage(content []byte) (imageInfo, error) {
	info := inspectImage(content)
	switch info.format {
	case "png", "jpeg":
		width, height := int64(info.dimensions[0]), int64(info.dimensions[1])
		if width <= 0 || height <= 0 || width > 16*maxImagePixels/height {
			return info, errors.New("图片尺寸超出完整性校验范围。")
		}
		var err error
		if info.format == "png" {
			_, err = png.Decode(bytes.NewReader(content))
		} else {
			_, err = jpeg.Decode(bytes.NewReader(content))
		}
		if err != nil {
			return info, fmt.Errorf("图片解码失败：%w", err)
		}
	case "gif":
		if err := validateGIFDecodeBudget(content); err != nil {
			return info, err
		}
	case "webp":
		size := uint64(binary.LittleEndian.Uint32(content[4:8])) + 8
		if size != uint64(len(content)) || !completeWebPChunks(content[12:], true) {
			return info, errors.New("WebP 数据块不完整。")
		}
	default:
		return info, errors.New("收到无法识别的图片格式。")
	}
	return info, nil
}

func completeWebPChunks(content []byte, allowAnimation bool) bool {
	hasImage := false
	for len(content) >= 8 {
		size := uint64(binary.LittleEndian.Uint32(content[4:8]))
		next := 8 + size + size%2
		if next > uint64(len(content)) {
			return false
		}
		payload := content[8 : 8+size]
		switch string(content[:4]) {
		case "VP8 ":
			if len(payload) < 10 || !bytes.Equal(payload[3:6], []byte{0x9d, 0x01, 0x2a}) {
				return false
			}
			hasImage = true
		case "VP8L":
			if len(payload) < 5 || payload[0] != 0x2f {
				return false
			}
			hasImage = true
		case "ANMF":
			if !allowAnimation || len(payload) < 16 || !completeWebPChunks(payload[16:], false) {
				return false
			}
			hasImage = true
		}
		content = content[next:]
	}
	return len(content) == 0 && hasImage
}
