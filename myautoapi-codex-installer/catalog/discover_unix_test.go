//go:build darwin || linux

package main

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func makeExe(t *testing.T, path, body string) string {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte("#!/bin/sh\nset -eu\n"+body+"\n"), 0700); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestAppBackendOnly(t *testing.T) {
	apps := t.TempDir()
	resources := filepath.Join(apps, "ChatGPT.app", "Contents", "Resources")
	const sub = "codex-cli/CodexCLI.app/Contents/MacOS/codex"
	backend := makeExe(t, filepath.Join(resources, sub), "exit 0")
	plist := makeExe(t, filepath.Join(apps, "plist"), "echo com.openai.codex")
	discover := func() string { return macBackend(t.Context(), []string{apps}, plist) }
	if discover() != backend {
		t.Fatal("nested backend not found")
	}
	makeExe(t, plist, "echo another.app")
	if discover() != "" {
		t.Fatal("wrong application accepted")
	}
	makeExe(t, plist, "echo com.openai.codex")
	if err := os.Remove(backend); err != nil {
		t.Fatal(err)
	}
	gui := makeExe(t, filepath.Join(apps, "GUI"), "exit 0")
	if err := os.Symlink(gui, backend); err != nil {
		t.Fatal(err)
	}
	if discover() != "" {
		t.Fatal("outside symlink accepted")
	}
}

func TestIsolatedBackend(t *testing.T) {
	d := t.TempDir()
	t.Setenv("SENTINEL_TEST", "not for probe")
	backend := makeExe(t, filepath.Join(d, "codex"), `
test -z "${SENTINEL_TEST-}"
test "$CODEX_HOME" = "$HOME/.codex"
test "$TMPDIR" = "$HOME"
case "$*" in
 "debug models --bundled")
   test ! -e "$CODEX_HOME/config.toml"
   printf '{"models":[{"slug":"future"}]}'
   ;;
 "debug models")
   grep -q '127.0.0.1:1' "$CODEX_HOME/config.toml"
   cat "$CODEX_HOME/probe.json"
   ;;
 *) exit 7;;
esac`)
	out, mode, err := export(t.Context(), []string{backend})
	if err != nil || mode != "merged" || !mustParse(t, out).hasPersistent() {
		t.Fatalf("isolation/probe failed: %v %s", err, mode)
	}
	invalid := makeExe(t, filepath.Join(d, "invalid"), "echo broken")
	if _, _, err := export(t.Context(), []string{invalid, backend}); err == nil {
		t.Fatal("silently used another client")
	}
	hang := makeExe(t, filepath.Join(d, "stall"), "exec sleep 4")
	ctx, cancel := context.WithTimeout(t.Context(), 100*time.Millisecond)
	defer cancel()
	if _, _, err := export(ctx, []string{hang}); err == nil {
		t.Fatal("missed timeout")
	}
}
