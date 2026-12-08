package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestImageBatchRejectsUnwritableOutputBeforeRequest(t *testing.T) {
	root := prepareNativeAuth(t)
	target := filepath.Join(root, "occupied")
	if err := os.WriteFile(target, []byte("existing"), 0o600); err != nil {
		t.Fatal(err)
	}
	client := release082Doer(func(*http.Request) (*http.Response, error) {
		t.Fatal("invalid output path sent a request")
		return nil, nil
	})
	for _, run := range []func(generationOptions, io.Writer, httpDoer, string) error{runGeneration, runEdit} {
		err := run(testGenerationOptions(target), &bytes.Buffer{}, client, "https://synthetic.invalid")
		if err == nil || !strings.Contains(err.Error(), "输出目录无法写入") {
			t.Fatalf("unexpected output error: %v", err)
		}
	}
}

func TestImageBatchPublishesCompletedImageBeforeSlowRequestEnds(t *testing.T) {
	root := t.TempDir()
	options := testGenerationOptions(root)
	options.n = 2
	options.outputName = strings.Repeat("图", 60)
	releaseSlow := make(chan struct{})
	defer func() {
		if releaseSlow != nil {
			close(releaseSlow)
		}
	}()
	slow := releaseSlow
	var requestCount atomic.Int32
	done := make(chan []string, 1)
	go func() {
		paths, _, _ := saveImageBatch(options, func(generationOptions) ([][]byte, error) {
			if requestCount.Add(1) == 2 {
				<-slow
			}
			return [][]byte{tinyPNG}, nil
		})
		done <- paths
	}()
	deadline := time.After(3 * time.Second)
	ticker := time.NewTicker(5 * time.Millisecond)
	defer ticker.Stop()
	for {
		entries, err := os.ReadDir(root)
		if err != nil {
			t.Fatal(err)
		}
		final := slices.IndexFunc(entries, func(entry os.DirEntry) bool {
			return filepath.Ext(entry.Name()) == ".png"
		})
		if final >= 0 {
			content, err := os.ReadFile(filepath.Join(root, entries[final].Name()))
			if err != nil || !bytes.Equal(content, tinyPNG) {
				t.Fatalf("published file was incomplete: %v", err)
			}
			break
		}
		select {
		case <-deadline:
			t.Fatal("no image published while the slow request was pending")
		case <-ticker.C:
		}
	}
	close(releaseSlow)
	releaseSlow = nil
	var paths []string
	select {
	case paths = <-done:
	case <-deadline:
		t.Fatal("batch did not finish")
	}
	if len(paths) != 2 || filepath.Base(paths[0]) != options.outputName+"-1.png" ||
		filepath.Base(paths[1]) != options.outputName+"-2.png" {
		t.Fatalf("unexpected path order or numbering: %v", paths)
	}
}

func TestRecoverRejectsTruncatedImages(t *testing.T) {
	dir := t.TempDir()
	for name, content := range map[string][]byte{
		"test-1.png": tinyPNG[:24], "test-2.jpg": tinyJPEG[:len(tinyJPEG)-2], "test-3.png": tinyPNG,
	} {
		if err := os.WriteFile(filepath.Join(dir, name), content, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	var output bytes.Buffer
	if err := recoverOutputs([]string{"--output-dir", dir, "--output-name", "test", "--since", "1", "--n", "3"}, &output); err != nil {
		t.Fatal(err)
	}
	var summary struct {
		Count int    `json:"output_count"`
		Path  string `json:"output_file"`
	}
	if err := json.Unmarshal(output.Bytes(), &summary); err != nil || summary.Count != 1 || filepath.Base(summary.Path) != "test-3.png" {
		t.Fatalf("unexpected recovery: %s (%v)", &output, err)
	}
}
