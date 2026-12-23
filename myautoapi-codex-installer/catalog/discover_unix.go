//go:build darwin || linux

package main

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

func quiet(*exec.Cmd) {}

func probeEnv(dir, home, exe string) []string {
	return []string{"HOME=" + dir, "CODEX_HOME=" + home, "TMPDIR=" + dir, "LANG=en_US.UTF-8",
		"PATH=/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/usr/local/bin:" + filepath.Dir(exe)}
}

func executable(path string) bool {
	st, err := os.Stat(path)
	return err == nil && st.Mode().IsRegular() && st.Mode().Perm()&0111 != 0
}

// Only use app bundles carrying the Codex ID, and only their bundled CLI,
// never the GUI executable. Resolve symlinks before checking containment.
func macBackend(ctx context.Context, apps []string, plistBuddy string) string {
	for _, root := range apps {
		for _, name := range []string{"ChatGPT.app", "Codex.app"} {
			contents, err := filepath.EvalSymlinks(filepath.Join(root, name, "Contents"))
			if err != nil {
				continue
			}
			plist := filepath.Join(contents, "Info.plist")
			check, cancel := context.WithTimeout(ctx, 2*time.Second)
			id, err := run(check, "/tmp", "/tmp", plistBuddy, 256, "-c", "Print :CFBundleIdentifier", plist)
			cancel()
			if err != nil || string(id) != "com.openai.codex" {
				continue
			}
			resources := filepath.Join(contents, "Resources")
			for _, rel := range []string{"codex-cli/CodexCLI.app/Contents/MacOS/codex", "codex-cli/bin/codex", "codex", "bin/codex"} {
				path, err := filepath.EvalSymlinks(filepath.Join(resources, rel))
				if err == nil && strings.HasPrefix(path, resources+"/") && executable(path) {
					return path
				}
			}
		}
	}
	return ""
}

func candidates(ctx context.Context, home string) []string {
	user := filepath.Dir(home)
	if runtime.GOOS == "darwin" {
		if path := macBackend(ctx, []string{filepath.Join(user, "Applications"), "/Applications"}, "/usr/libexec/PlistBuddy"); path != "" {
			return []string{path}
		}
	}
	dirs := append(filepath.SplitList(os.Getenv("PATH")), filepath.Join(user, ".local/bin"),
		filepath.Join(user, ".npm-global/bin"), filepath.Join(user, ".volta/bin"), "/opt/homebrew/bin", "/usr/local/bin")
	cwd, _ := os.Getwd()
	for _, dir := range dirs {
		if !filepath.IsAbs(dir) || filepath.Clean(dir) == cwd {
			continue
		}
		exe := filepath.Join(dir, "codex")
		if executable(exe) {
			return []string{exe}
		}
	}
	return nil
}
