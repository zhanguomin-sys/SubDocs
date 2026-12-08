package main

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestImageFlowReportsUncertainSendAndResponse(t *testing.T) {
	for _, received := range []bool{false, true} {
		var stderr bytes.Buffer
		flow := &imageFlow{ctx: context.Background(), stderr: &stderr, start: time.Now()}
		client := flowClient{flow: flow, httpDoer: release082Doer(func(*http.Request) (*http.Response, error) {
			if !received {
				return nil, errors.New("synthetic connection error")
			}
			return &http.Response{StatusCode: 503, Body: io.NopCloser(strings.NewReader(""))}, nil
		})}
		req, _ := http.NewRequest(http.MethodPost, "https://synthetic.invalid", nil)
		resp, err := client.Do(req)
		if received {
			defer resp.Body.Close()
			_, err = decodeImageResponse(resp.StatusCode, nil, client, 0, "")
		}
		result := flow.failure(err)
		if received {
			if result["request_sent"] != true || result["stage"] != "response" || !strings.Contains(stderr.String(), "HTTP 503") {
				t.Fatalf("missing confirmed response: %v, progress=%s", result, &stderr)
			}
		} else if result["request_sent"] != nil || result["stage"] != "request" {
			t.Fatalf("unconfirmed submit marked as sent or safe to retry: %v", result)
		}
	}
}

func TestImageFlowCancelsQueuedRequestsAndKeepsCompletedImage(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	flow := &imageFlow{ctx: ctx, stderr: io.Discard, start: time.Now()}
	opt := testGenerationOptions(t.TempDir())
	opt.flow = flow
	opt.n = 8
	var started atomic.Int32
	allWorkersStarted := make(chan struct{})
	generate := func(generationOptions) ([][]byte, error) {
		index := started.Add(1)
		if index == int32(maxConcurrentImageRequests) {
			close(allWorkersStarted)
		}
		if index == 1 {
			<-allWorkersStarted
			cancel()
			return [][]byte{tinyPNG}, nil
		}
		<-ctx.Done()
		return nil, ctx.Err()
	}
	images, failures, err := saveImageBatch(opt, generate)
	if err != nil || len(failures) != 0 || len(images) != 1 || started.Load() != int32(maxConcurrentImageRequests) {
		t.Fatalf("cancellation lost a completed image or ran queued requests: images=%d started=%d err=%v", len(images), started.Load(), err)
	}
}
