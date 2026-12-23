// Read the bundled catalog in isolation. Periodic refresh updates only
// the managed catalog and its single selector in the root config.
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"time"
)

type boundedOutput struct {
	b     bytes.Buffer
	limit int
}

func (w *boundedOutput) Write(p []byte) (int, error) {
	if len(p) > w.limit-w.b.Len() {
		return 0, errCatalog
	}
	return w.b.Write(p)
}

func run(ctx context.Context, dir, home, exe string, limit int, args ...string) ([]byte, error) {
	cmd := exec.CommandContext(ctx, exe, args...)
	quiet(cmd)
	cmd.Dir = dir
	cmd.Env = probeEnv(dir, home, exe)
	cmd.WaitDelay = time.Second
	out := &boundedOutput{limit: limit}
	cmd.Stdout = out
	if err := cmd.Run(); err != nil {
		return nil, err
	}
	return bytes.TrimSpace(out.b.Bytes()), ctx.Err()
}

func probePersistent(ctx context.Context, dir, home, exe string, data []byte) bool {
	path := filepath.Join(home, "probe.json")
	quoted, _ := json.Marshal(path)
	cfg := "model_catalog_json = " + string(quoted) + `
model_provider = "local-probe"
check_for_update_on_startup = false
[model_providers.local-probe]
name = "Local catalog probe"
base_url = "http://127.0.0.1:1/v1"
wire_api = "responses"
requires_openai_auth = false
`
	if os.WriteFile(path, data, 0600) != nil || os.WriteFile(filepath.Join(home, "config.toml"), []byte(cfg), 0600) != nil {
		return false
	}
	ctx, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()
	out, err := run(ctx, dir, home, exe, maxCatalog, "debug", "models")
	if err != nil {
		return false
	}
	cat, err := parseCatalog(out)
	return err == nil && cat.hasPersistent()
}

func export(ctx context.Context, paths []string) ([]byte, string, error) {
	dir, err := os.MkdirTemp("", "myautoapi-probe-")
	if err != nil {
		return nil, "", err
	}
	defer os.RemoveAll(dir)
	home := filepath.Join(dir, ".codex")
	if err := os.Mkdir(home, 0700); err != nil {
		return nil, "", err
	}
	for _, exe := range paths {
		if !filepath.IsAbs(exe) {
			continue
		}
		st, err := os.Stat(exe)
		if err != nil || !st.Mode().IsRegular() {
			continue
		}
		// The first installed backend owns this catalog. Do not silently
		// substitute an unrelated CLI version if the client's export fails.
		out, err := run(ctx, dir, home, exe, maxCatalog, "debug", "models", "--bundled")
		if err != nil {
			return nil, "", err
		}
		native, err := parseCatalog(out)
		if err != nil {
			return nil, "", err
		}
		return merge(native, func(data []byte) bool {
			return probePersistent(ctx, dir, home, exe, data)
		})
	}
	return nil, "", errCatalog
}

func prepare(ctx context.Context, home, output string) (string, error) {
	if !filepath.IsAbs(home) || !filepath.IsAbs(output) {
		return "", errCatalog
	}
	data, mode, err := export(ctx, candidates(ctx, home))
	if err != nil {
		return "", err
	}
	if ctx.Err() != nil {
		return "", ctx.Err()
	}
	if mode == "native" {
		return mode, nil
	}
	f, err := os.OpenFile(output, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return "", err
	}
	_, err = f.Write(data)
	closeErr := f.Close()
	if err != nil || closeErr != nil {
		os.Remove(output)
		return "", errCatalog
	}
	return mode, nil
}

func main() {
	home := flag.String("home", "", "Codex home (for locating installed clients only)")
	output := flag.String("output", "", "new staging file")
	action := flag.String("action", "probe", "probe, enable, refresh or disable")
	flag.Parse()
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	var mode string
	var err error
	switch *action {
	case "probe":
		mode, err = prepare(ctx, *home, *output)
	case "enable", "refresh", "disable":
		mode, err = manage(ctx, *home, *action)
	default:
		err = errCatalog
	}
	cancel()
	if err != nil {
		os.Exit(1)
	}
	fmt.Println(mode)
}
