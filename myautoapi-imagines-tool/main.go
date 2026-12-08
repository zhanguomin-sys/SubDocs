package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"time"
)

func main() {
	os.Exit(run(os.Args[1:], os.Stdout, os.Stderr))
}

func run(arguments []string, stdout, stderr io.Writer) int {
	if len(arguments) == 0 {
		writeResult(stderr, map[string]any{"ok": false, "error": "缺少命令：install、uninstall、generate、edit、models、paths、doctor、recover 或 version。"})
		return 2
	}

	var err error
	switch arguments[0] {
	case "install":
		options := installOptions{}
		for _, argument := range arguments[1:] {
			switch argument {
			case "--key-stdin":
				options.keyStdin = true
			case "--keep-key":
				options.keepKey = true
			case "--integrated":
				options.integrated = true
				options.compareProgrammingKey = true
			default:
				err = fmt.Errorf("安装参数无效：%s", argument)
			}
		}
		if options.keepKey && (options.keyStdin || options.integrated) {
			err = fmt.Errorf("--keep-key 只能单独用于升级现有安装。")
		}
		if err == nil {
			err = installWithOptions(stdout, os.Stdin, options)
		}
	case "uninstall":
		err = uninstall(stdout)
	case "generate", "edit":
		return runImage(arguments[0], arguments[1:], stdout, stderr)
	case "models":
		err = models(arguments[1:], stdout)
	case "paths":
		err = paths(arguments[1:], stdout)
	case "doctor":
		err = doctor(arguments[1:], stdout)
	case "recover":
		err = recoverOutputs(arguments[1:], stdout)
	case "version":
		_, err = fmt.Fprintln(stdout, version())
	default:
		err = fmt.Errorf("未知命令：%s", arguments[0])
	}
	if err == nil {
		return 0
	}

	if arguments[0] == "install" || arguments[0] == "uninstall" {
		action := "安装"
		if arguments[0] == "uninstall" {
			action = "卸载"
		}
		fmt.Fprintf(stderr, "%s失败：%s\n", action, redactError(err.Error(), ""))
		fmt.Fprintln(stderr, "本次操作未完成；写入前已停止或已恢复本次修改。")
		return 1
	}

	diagnostic := redactError(err.Error(), "")
	writeResult(stderr, map[string]any{"ok": false, "error": diagnostic})
	return 1
}

func writeResult(destination io.Writer, value any) {
	encoder := json.NewEncoder(destination)
	encoder.SetEscapeHTML(false)
	_ = encoder.Encode(value)
}

func runImage(command string, args []string, stdout, stderr io.Writer) int {
	start := time.Now()
	ctx, cancel := context.WithTimeout(context.Background(), generationTimeout)
	defer cancel()
	flow := &imageFlow{ctx: ctx, stderr: stderr, start: start}
	editMode := command == "edit"
	options, err := parseImageOptions(command, args, editMode)
	if err != nil {
		writeResult(stderr, flow.failure(err))
		return 1
	}
	if options.outputDir != "" {
		options.outputDir, err = filepath.Abs(options.outputDir)
		if err != nil {
			writeResult(stderr, flow.failure(atStage("prepare", fmt.Errorf("无法确定输出目录：%w", err))))
			return 1
		}
	}
	flow.progress("正在准备图片请求。")
	done := make(chan struct{})
	stop := make(chan struct{})
	go func() {
		defer close(done)
		ticker := time.NewTicker(10 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-stop:
				return
			case <-ticker.C:
				flow.progress("")
			}
		}
	}()
	client := flowClient{httpDoer: newHTTPClient(), flow: flow}
	endpoint := apiURL
	if editMode {
		endpoint = apiEditURL
	}
	if isBananaModel(options.model) {
		endpoint = apiResponsesURL
	}
	options.flow = flow
	var summary bytes.Buffer
	if editMode {
		err = runEdit(options, &summary, client, endpoint)
	} else {
		err = runGeneration(options, &summary, client, endpoint)
	}
	close(stop)
	<-done
	flow.mu.Lock()
	flow.closed = true
	flow.mu.Unlock()
	if err != nil {
		writeResult(stderr, flow.failure(err))
		return 1
	}
	_, _ = summary.WriteTo(stdout)
	return 0
}
