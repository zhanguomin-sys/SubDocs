package main

import (
	"bytes"
	"context"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"myautoapi-codex-installer/install"
)

const managed = "model_provider = \"OpenAI\"\r\nmodel = \"user-choice\"\r\n# keep\r\n[model_providers.OpenAI]\r\nbase_url = \"https://api.myautoapi.com\"\r\n"

func TestConfigScope(t *testing.T) {
	home := t.TempDir()
	for _, cfg := range []string{
		"profile='mine'\n" + managed, "model_catalog_json='custom.json'\n" + managed,
		strings.Replace(managed, "api.myautoapi.com", "other.test", 1),
		strings.Replace(managed, "OpenAI", "other", 1),
		managed + "malformed=\"", "",
	} {
		if _, ok := managedConfig(home, []byte(cfg)); ok {
			t.Fatal("unexpected managed configuration")
		}
	}
	windows := strings.ReplaceAll(strings.Replace(managed, ".com\"", ".com/v1\"", 1), "OpenAI", "myautoapi")
	for _, cfg := range []string{managed, windows, "\ufeff" + managed, "msg='''\nmodel_catalog_json = \"example.json\"\n'''\n" + managed} {
		initial := []byte(cfg)
		obj, ok := managedConfig(home, initial)
		if !ok {
			t.Fatal("not managed")
		}
		path := filepath.Join(home, catalogName)
		next, e := switchCatalog(initial, obj, path, true)
		if e != nil || !bytes.Contains(next, []byte("\r\n")) {
			t.Fatal(e)
		}
		obj, ok = managedConfig(home, next)
		if !ok {
			t.Fatal("lost provider")
		}
		back, e := switchCatalog(next, obj, path, false)
		if e != nil || !bytes.Equal(initial, back) {
			t.Fatal("changed other settings")
		}
	}
}

func TestUpdateReplacesStaleDataAndReturnsToNative(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("fixture uses POSIX sh")
	}
	home := t.TempDir()
	if e := os.Mkdir(filepath.Join(home, toolDir), 0700); e != nil {
		t.Fatal(e)
	}
	exe := filepath.Join(home, "codex")
	cfg := filepath.Join(home, "config.toml")
	path := filepath.Join(home, catalogName)
	write := func(file, data string) {
		if e := os.WriteFile(file, []byte(data), 0700); e != nil {
			t.Fatal(e)
		}
	}
	read := func(file string) string {
		v, e := os.ReadFile(file)
		if e != nil {
			t.Fatal(e)
		}
		return string(v)
	}
	simulate := func(doc string) {
		write(exe, "#!/bin/sh\n[ \"$3\" = '--bundled' ] || exit 1\ncat <<'END'\n"+doc+"\nEND\n")
	}
	check := func(want string) {
		t.Helper()
		mode, err := refresh(context.Background(), home, []string{exe}, false)
		if mode != want || (err != nil) != (want == "") {
			t.Fatalf("want %q got %q err=%v", want, mode, err)
		}
	}
	write(cfg, managed)
	simulate("{\"models\":[{\"slug\":\"old-model\"}]}")
	check("merged-no-persistent")
	check("unchanged")
	simulate("{\"revision\":12345678901234567891,\"models\":[{\"slug\":\"future-native-model\",\"metadata\":\"verbatim\"}]}")
	check("merged-no-persistent")
	data := read(path)
	for _, v := range []string{"future-native-model", "verbatim", "12345678901234567891", astra} {
		if !strings.Contains(data, v) {
			t.Fatalf("lost %s", v)
		}
	}
	if strings.Contains(data, "old-model") {
		t.Fatal("retained a removed model")
	}
	stored := read(cfg)
	simulate("bad export")
	check("")
	if data != read(path) || stored != read(cfg) {
		t.Fatal("damaged previous config on failure")
	}
	simulate(string(install.Supplement))
	check("native")
	if read(cfg) != managed {
		t.Fatal("did not restore native list")
	}
	check("unchanged")
	simulate("{\"models\":[{\"slug\":\"after-native\"}]}")
	check("merged-no-persistent")
	write(cfg, "model_catalog_json='custom.json'\n"+managed)
	check("skipped")
}
