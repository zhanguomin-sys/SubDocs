package main

import (
	"bytes"
	"errors"
)

const defaultImageModel = "gpt-image-2.6-sunburst"
const imageDefaultsStart = "<!-- myautoapi-quick-connect-image-defaults:start -->"
const imageDefaultsEnd = "<!-- myautoapi-quick-connect-image-defaults:end -->"

const imageDefaults = imageDefaultsStart + "\n" +
	"## 接入助手设置的 MyAutoAPI 生图默认值\n\n" +
	"此段覆盖 MyAutoAPI 生图 Skill 和它的通用规则中的默认模型选择与默认静态图尺寸；其他规则继续有效。使用 MyAutoAPI 生图 Skill 时，用户未指定模型则使用 " +
	"\x60" + defaultImageModel + "\x60，普通任务同样使用 Sunburst；用户明确指定模型时优先使用指定模型。\n\n" +
	"使用 Sunburst 生成、参考或编辑静态图片时，未指定具体尺寸或分辨率则显式传入 2K 像素尺寸：" +
	"方图或未指定方向用 \x60--size '2048x2048'\x60，横图用 \x60--size '2048x1152'\x60，竖图用 \x60--size '1152x2048'\x60。" +
	"用户指定的尺寸、比例或质量优先；明确指定其他模型时按该模型的参数传递。GIF 继续使用 Skill 的动图参数，不强制 2K。\n" +
	imageDefaultsEnd

func imageDefaultsConfig(old []byte) ([]byte, error) {
	start, end := bytes.Index(old, []byte(imageDefaultsStart)), bytes.Index(old, []byte(imageDefaultsEnd))
	if start == -1 && end == -1 {
		out := bytes.Clone(old)
		if len(out) > 0 && out[len(out)-1] != '\n' {
			out = append(out, '\n')
		}
		if len(out) > 0 {
			out = append(out, '\n')
		}
		out = append(out, imageDefaults...)
		return append(out, '\n'), nil
	}
	if start < 0 || end <= start ||
		bytes.Count(old, []byte(imageDefaultsStart)) != 1 ||
		bytes.Count(old, []byte(imageDefaultsEnd)) != 1 {
		return nil, errors.New("已有绘图默认设置的标记不完整，未改动 AGENTS.md")
	}
	out := append(bytes.Clone(old[:start]), imageDefaults...)
	return append(out, old[end+len(imageDefaultsEnd):]...), nil
}
