package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"strings"
	"time"

	"github.com/BurntSushi/toml"
)

const catalogName = "myautoapi-native-models.json"
const toolDir = "myautoapi-model-refresh"

// Never read the sign-in file or pass the installer's environment to Codex.
// Only touch the root catalog for a direct MyAutoAPI configuration.
func managedConfig(home string, data []byte) (map[string]any, bool) {
	var cfg map[string]any
	if _, err := toml.Decode(strings.TrimPrefix(string(data), "\ufeff"), &cfg); err != nil {
		return nil, false
	}
	id, _ := cfg["model_provider"].(string)
	providers, _ := cfg["model_providers"].(map[string]any)
	provider, _ := providers[id].(map[string]any)
	url, _ := provider["base_url"].(string)
	if (id != "OpenAI" && id != "myautoapi") || (cfg["profile"] != nil && cfg["profile"] != "") ||
		(url != "https://api.myautoapi.com" && url != "https://api.myautoapi.com/v1") ||
		(cfg["model_catalog_json"] != nil && cfg["model_catalog_json"] != filepath.Join(home, catalogName)) {
		return nil, false
	}
	return cfg, true
}

// Add or remove just one key. Refuse any edit that changes other TOML values,
// including keys inside multiline text and tables.
func switchCatalog(old []byte, cfg map[string]any, path string, useFile bool) ([]byte, error) {
	present := cfg["model_catalog_json"] != nil
	if present == useFile {
		return old, nil
	}
	body := strings.TrimPrefix(string(old), "\ufeff")
	bom := string(old[:len(old)-len(body)])
	if useFile {
		eol := "\n"
		if strings.Contains(body, "\r\n") {
			eol = "\r\n"
		}
		quoted, _ := json.Marshal(path)
		body = "model_catalog_json = " + string(quoted) + eol + body
		cfg["model_catalog_json"] = path
	} else {
		rows := strings.SplitAfter(body, "\n")
		for i, row := range rows {
			if !strings.Contains(row, "model_catalog_json") {
				continue
			}
			var item map[string]any
			if _, err := toml.Decode(row, &item); err == nil && len(item) == 1 && item["model_catalog_json"] == path {
				rows[i] = ""
				break
			}
		}
		body = strings.Join(rows, "")
		delete(cfg, "model_catalog_json")
	}
	var check map[string]any
	if _, err := toml.Decode(body, &check); err != nil || !reflect.DeepEqual(check, cfg) {
		return nil, errCatalog
	}
	return []byte(bom + body), nil
}

// A nil byte slice is reserved for a missing file.
func readRegular(path string) ([]byte, error) {
	info, err := os.Lstat(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil || !info.Mode().IsRegular() || info.Size() > maxCatalog {
		return nil, errCatalog
	}
	return os.ReadFile(path)
}

func replace(path string, old, data []byte, mode os.FileMode) error {
	if bytes.Equal(old, data) && (old == nil) == (data == nil) {
		return nil
	}
	f, err := os.CreateTemp(filepath.Dir(path), ".myautoapi-models-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	if _, err = f.Write(data); err == nil {
		err = f.Chmod(mode)
	}
	if closeErr := f.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	now, err := readRegular(path)
	if err != nil || !bytes.Equal(now, old) || (old == nil) != (now == nil) {
		return errCatalog
	}
	if data == nil {
		return os.Remove(path)
	}
	return os.Rename(f.Name(), path)
}

func refresh(ctx context.Context, home string, paths []string, force bool) (string, error) {
	config := filepath.Join(home, "config.toml")
	catalog := filepath.Join(home, catalogName)
	old, err := readRegular(config)
	if err != nil {
		return "", err
	}
	cfg, ok := managedConfig(home, old)
	if !ok {
		return "skipped", nil
	}
	before, err := readRegular(catalog)
	if err != nil {
		return "", err
	}
	// Track the actual installed backend, not a hardcoded release string.
	// Failed probes are retried next interval. A changed catalog also invalidates the stamp.
	stamp := filepath.Join(home, toolDir, "checked")
	previous, err := readRegular(stamp)
	if err != nil {
		return "", err
	}
	identity := ""
	for _, path := range paths {
		if st, e := os.Stat(path); e == nil && st.Mode().IsRegular() && filepath.IsAbs(path) {
			identity = fmt.Sprintf("%s/%d/%d", path, st.Size(), st.ModTime().UnixNano())
			break
		}
	}
	if identity == "" {
		return "", errCatalog
	}
	signature := func(active bool, b []byte) []byte {
		return []byte(fmt.Sprintf("%x %t %x\n", sha256.Sum256([]byte(identity)), active, sha256.Sum256(b)))
	}
	if !force && bytes.Equal(previous, signature(cfg["model_catalog_json"] != nil, before)) {
		return "unchanged", nil
	}
	data, mode, err := export(ctx, paths)
	if err != nil {
		return "", err
	}
	next, err := switchCatalog(old, cfg, catalog, mode != "native")
	if err != nil {
		return "", err
	}
	current, err := readRegular(config)
	if err != nil || !bytes.Equal(current, old) {
		return "", errCatalog
	}
	changed := mode != "native" && !bytes.Equal(before, data)
	if changed {
		if err = replace(catalog, before, data, 0600); err != nil {
			return "", err
		}
	}
	if err = replace(config, old, next, 0600); err != nil {
		if changed {
			_ = replace(catalog, data, before, 0600)
		}
		return "", err
	}
	if mode == "native" {
		data = before
	}
	return mode, replace(stamp, previous, signature(mode != "native", data), 0600)
}

func manage(ctx context.Context, home, action string) (string, error) {
	if !filepath.IsAbs(home) || filepath.Base(home) != ".codex" || runtime.GOOS == "linux" {
		return "", errCatalog
	}
	dir := filepath.Join(home, toolDir)
	if action == "enable" {
		if err := os.Mkdir(dir, 0700); err != nil && !os.IsExist(err) {
			return "", err
		}
	}
	info, err := os.Lstat(dir)
	if action == "disable" && os.IsNotExist(err) {
		return "disabled", nil
	}
	if err != nil || !info.IsDir() || info.Mode()&os.ModeSymlink != 0 {
		return "", errCatalog
	}
	name := "catalog-v2"
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	dest := filepath.Join(dir, name)
	if action == "disable" {
		if err = unschedule(ctx, home); err != nil {
			return "", err
		}
		for _, path := range []string{dest, filepath.Join(dir, "checked")} {
			if e := os.Remove(path); e != nil && !os.IsNotExist(e) {
				return "", e
			}
		}
		return "disabled", nil
	}
	if action == "enable" {
		exe, e := os.Executable()
		if e != nil {
			return "", e
		}
		b, e := readRegular(exe)
		if e != nil || len(b) == 0 {
			return "", errCatalog
		}
		existing, e := readRegular(dest)
		if e != nil {
			return "", e
		}
		if e = replace(dest, existing, b, 0700); e != nil {
			return "", e
		}
	}
	probeCtx, cancel := context.WithTimeout(ctx, 19*time.Second)
	mode, probeErr := refresh(probeCtx, home, candidates(probeCtx, home), action == "enable")
	cancel()
	if action == "enable" {
		if mode == "skipped" {
			return "", errCatalog
		}
		if err = schedule(ctx, home, dest); err != nil {
			return "", err
		}
		if probeErr != nil {
			return "pending", nil
		}
	}
	return mode, probeErr
}
