package main

import (
	"context"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func TestWindowsBackendOrder(t *testing.T) {
	base := t.TempDir()
	fixture := func(path string) string {
		exe := filepath.Join(base, path)
		if err := os.MkdirAll(filepath.Dir(exe), 0700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(exe, nil, 0600); err != nil {
			t.Fatal(err)
		}
		return exe
	}
	gui := fixture("desktop/Codex.exe")
	backend := fixture("desktop/resources/codex.exe")
	cli := fixture("other/bin/codex.exe")
	npm := fixture("npm/node_modules/@openai/codex/node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/codex/codex.exe")
	cwd := filepath.Dir(fixture("working/codex.exe"))
	t.Chdir(cwd)
	got := findBackends([]string{filepath.Dir(gui)}, []string{"", ".", cwd, filepath.Dir(gui),
		filepath.Dir(cli), filepath.Dir(backend), filepath.Join(base, "npm")})
	if !reflect.DeepEqual(got, []string{backend, cli, npm}) {
		t.Fatalf("invalid backend order or GUI selected: %q", got)
	}
}

func TestWindowsProbeIsolation(t *testing.T) {
	dir := t.TempDir()
	tempHome := filepath.Join(dir, ".codex")
	t.Setenv("MYAUTOAPI_TEST_SENTINEL", "test")
	got := map[string]string{}
	for _, pair := range probeEnv(dir, tempHome, filepath.Join(dir, "codex.exe")) {
		k, v, _ := strings.Cut(pair, "=")
		got[k] = v
	}
	if got["MYAUTOAPI_TEST_SENTINEL"] != "" || got["CODEX_HOME"] != tempHome || got["SystemRoot"] == "" {
		t.Fatal("invalid probe environment")
	}
	for _, key := range []string{"HOME", "USERPROFILE", "TEMP", "TMP", "APPDATA", "LOCALAPPDATA"} {
		rel, err := filepath.Rel(dir, got[key])
		if err != nil || !filepath.IsLocal(rel) {
			t.Fatalf("%s escaped temporary profile", key)
		}
	}
}

func TestWindowsStoreDiscovery(t *testing.T) {
	apps := storeApps(context.Background())
	if len(apps) == 0 {
		t.Skip("no registered OpenAI desktop app available")
	}
	backends := findBackends(apps, nil)
	if len(backends) == 0 {
		for _, app := range apps {
			if st, err := os.Stat(filepath.Join(app, "resources", "codex.exe")); err == nil && st.Mode().IsRegular() {
				t.Fatal("installed Store backend was not discovered")
			}
		}
		t.Skip("registered OpenAI app does not include a backend")
	}
	for _, path := range backends {
		if !strings.Contains(strings.ToLower(path), `\resources\`) {
			t.Fatal("Store candidate is not a bundled backend")
		}
	}
}
