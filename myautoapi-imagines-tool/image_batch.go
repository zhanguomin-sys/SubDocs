package main

import (
	"errors"
	"fmt"
	"io"
	"path/filepath"
)

func runImageBatch(options generationOptions, stdout io.Writer, client httpDoer, endpoint string,
	request func(generationOptions, httpDoer, string, string) ([][]byte, error),
) error {
	root, err := codexHome()
	if err != nil {
		return err
	}
	apiKey, err := loadAPIKey(root)
	if err != nil {
		return err
	}
	if options.outputDir == "" {
		options.outputDir = "images"
	}
	options.outputDir, err = filepath.Abs(options.outputDir)
	if err != nil {
		return fmt.Errorf("无法确定输出目录：%w", err)
	}
	if err := prepareImageOutput(options.outputDir); err != nil {
		return atStage("prepare", fmt.Errorf("输出目录无法写入 %q：%w", options.outputDir, err))
	}
	paths, failures, err := saveImageBatch(options, func(one generationOptions) ([][]byte, error) {
		return request(one, client, endpoint, apiKey)
	})
	if len(paths) == 0 {
		if len(failures) != 0 {
			return atStage("save", fmt.Errorf("无法保存图片：%w", errors.Join(failures...)))
		}
		return err
	}
	summary := outputSummary(paths, options.n)
	addGIFSummary(summary, paths, options)
	if len(failures) != 0 {
		detail := redactError(errors.Join(failures...).Error(), apiKey)
		summary["warning"] = "部分图片保存失败，已保留其余成功图片。"
		summary["diagnostic"] = detail
		summary["save_error"] = detail
		summary["save_failed_count"] = len(failures)
	}
	writeResult(stdout, summary)
	return nil
}

func saveImageBatch(options generationOptions, request func(generationOptions) ([][]byte, error)) ([]string, []error, error) {
	type result struct {
		index  int
		images [][]byte
		err    error
	}
	results := make(chan result)
	workers := make(chan struct{}, maxConcurrentImageRequests)
	one := options
	one.n = 1
	for index := 0; index < options.n; index++ {
		go func(index int) {
			workers <- struct{}{}
			defer func() { <-workers }()
			if options.flow != nil && options.flow.ctx.Err() != nil {
				results <- result{index: index, err: atStage("request", options.flow.ctx.Err())}
				return
			}
			images, err := request(one)
			results <- result{index, images, err}
		}(index)
	}

	paths := make([]string, options.n)
	occupied := make([]bool, options.n)
	requestErrors := make([]error, options.n)
	var spare [][]byte
	var failures []error
	saved := 0
	save := func(index int, content []byte, info imageInfo) {
		occupied[index] = true
		number := 0
		if options.n > 1 {
			number = index + 1
		}
		path, err := saveOutputImage(options.outputDir, options.outputName, info.extension, content, number)
		if err != nil {
			failures = append(failures, fmt.Errorf("第 %d 张图片无法保存：%w", index+1, err))
			return
		}
		paths[index] = path
		saved++
		options.flow.progress(fmt.Sprintf("已保存 %d/%d 张图片。", saved, options.n))
	}
	for range options.n {
		item := <-results
		requestErrors[item.index] = item.err
		for _, content := range item.images {
			if occupied[item.index] && len(spare) == options.n-1 {
				break
			}
			info, err := completeImage(content)
			if err != nil {
				requestErrors[item.index] = atStage("response", err)
				continue
			}
			if !occupied[item.index] {
				save(item.index, content, info)
			} else {
				spare = append(spare, content)
			}
		}
	}
	// Some providers return more than one image for n=1. Use extras to fill
	// empty request slots once the results of the other requests are known.
	for index, used := range occupied {
		if !used && len(spare) > 0 {
			save(index, spare[0], inspectImage(spare[0]))
			spare = spare[1:]
		}
	}
	output := paths[:0]
	for _, path := range paths {
		if path != "" {
			output = append(output, path)
		}
	}
	if len(output) != 0 {
		return output, failures, nil
	}
	for _, err := range requestErrors {
		if err != nil {
			return output, failures, err
		}
	}
	return output, failures, atStage("response", errors.New("MyAutoAPI 未返回可保存的图片。"))
}
