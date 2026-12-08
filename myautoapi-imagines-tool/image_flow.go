package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptrace"
	"sync"
	"sync/atomic"
	"time"
)

const generationTimeout = 10 * time.Minute
const (
	notSent int32 = iota
	sendUnknown
	sent
)

type flowError struct {
	stage string
	err   error
}

func (e *flowError) Error() string { return e.err.Error() }
func (e *flowError) Unwrap() error { return e.err }

func atStage(stage string, err error) error {
	return &flowError{stage: stage, err: err}
}

type imageFlow struct {
	ctx      context.Context
	stderr   io.Writer
	start    time.Time
	mu       sync.Mutex
	message  string
	closed   bool
	dispatch atomic.Int32
}

func (f *imageFlow) progress(message string) {
	if f == nil {
		return
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.closed {
		return
	}
	if message != "" {
		f.message = message
	}
	elapsed := int(time.Since(f.start).Seconds())
	fmt.Fprintf(f.stderr, "[生图 %d:%02d] %s\n", elapsed/60, elapsed%60, f.message)
}

func imageStageError(stage string, err error, secret string) error {
	var staged *flowError
	if errors.As(err, &staged) {
		stage = staged.stage
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return atStage(stage, context.DeadlineExceeded)
	}
	return atStage(stage, errors.New(redactError(err.Error(), secret)))
}

func (f *imageFlow) failure(err error) map[string]any {
	stage := "prepare"
	var staged *flowError
	if errors.As(err, &staged) {
		stage = staged.stage
	}
	detail := redactError(err.Error(), "")
	if errors.Is(err, context.DeadlineExceeded) {
		detail = "本次生图已达到 10 分钟网络等待上限。"
	}
	var requestSent any
	status := "unknown"
	switch f.dispatch.Load() {
	case notSent:
		requestSent, status = false, "not_sent"
	case sent:
		requestSent, status = true, "sent"
	}
	message := detail
	if status != "not_sent" {
		message += "请先核对后台生成记录。"
	}
	return map[string]any{
		"ok": false, "error": message, "diagnostic": detail, "stage": stage,
		"request_sent": requestSent, "request_status": status,
	}
}

type flowClient struct {
	httpDoer
	flow *imageFlow
}

func (c flowClient) Do(request *http.Request) (*http.Response, error) {
	stage := "request"
	if request.Method == http.MethodGet {
		stage = "download"
	}
	if err := c.flow.ctx.Err(); err != nil {
		return nil, atStage(stage, err)
	}
	ctx := c.flow.ctx
	if stage == "download" {
		c.flow.progress("正在下载图片。")
	} else {
		c.flow.dispatch.CompareAndSwap(notSent, sendUnknown)
		c.flow.progress("正在提交图片请求。")
		ctx = httptrace.WithClientTrace(ctx, &httptrace.ClientTrace{
			WroteRequest: func(info httptrace.WroteRequestInfo) {
				if info.Err == nil {
					c.flow.dispatch.Store(sent)
					c.flow.progress("图片请求已写入连接，正在等待中转站。")
				}
			},
		})
	}
	response, err := c.httpDoer.Do(request.WithContext(ctx))
	if err != nil {
		return nil, atStage(stage, err)
	}
	if stage == "request" {
		c.flow.dispatch.Store(sent)
		c.flow.progress(fmt.Sprintf("正在接收中转站响应（HTTP %d）。", response.StatusCode))
	} else {
		c.flow.progress(fmt.Sprintf("正在接收图片文件（HTTP %d）。", response.StatusCode))
	}
	return response, nil
}
