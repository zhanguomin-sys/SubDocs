package main

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

// The Store app has both app\Codex.exe (GUI) and app\resources\codex.exe
// (backend). Ask the OS for installed package locations instead of guessing
// versioned folders under WindowsApps, which may include stale installations.
func storeApps(ctx context.Context) []string {
	ps := filepath.Join(os.Getenv("SystemRoot"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
	if !filepath.IsAbs(ps) {
		return nil
	}
	dir, err := os.MkdirTemp("", "myautoapi-appx-")
	if err != nil {
		return nil
	}
	defer os.RemoveAll(dir)
	ctx, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()
	const query = `[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
'OpenAI.Codex','OpenAI.ChatGPT-Desktop','OpenAI.ChatGPT' | ForEach-Object {
  Get-AppxPackage -Name $_ | Where-Object { $_.PublisherId -eq '2p2nqsd0c76g0' } |
    Sort-Object Version -Descending | ForEach-Object { $_.InstallLocation }
}`
	cmd := exec.CommandContext(ctx, ps, "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", query)
	quiet(cmd)
	cmd.Dir = dir
	cmd.Env = append(probeEnv(dir, dir, ps),
		"PSModulePath="+filepath.Join(filepath.Dir(ps), "Modules"),
		"PSModuleAnalysisCachePath="+filepath.Join(dir, "modules.cache"))
	cmd.WaitDelay = time.Second
	out, err := cmd.Output()
	if err != nil {
		return nil
	}
	var apps []string
	for _, root := range strings.Split(string(out), "\n") {
		if root = strings.TrimSpace(root); filepath.IsAbs(root) {
			apps = append(apps, filepath.Join(root, "app"), root)
		}
	}
	return apps
}

func candidates(ctx context.Context, home string) []string {
	apps := storeApps(ctx)
	local := os.Getenv("LOCALAPPDATA")
	for _, root := range []string{filepath.Join(local, "Programs"), os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)")} {
		for _, name := range []string{"Codex", "ChatGPT"} {
			apps = append(apps, filepath.Join(root, name))
		}
	}
	bins := []string{filepath.Join(filepath.Dir(home), ".local", "bin"), filepath.Join(local, "OpenAI", "Codex", "bin")}
	bins = append(bins, filepath.SplitList(os.Getenv("PATH"))...)
	return findBackends(apps, bins)
}

func findBackends(apps, bins []string) []string {
	var found []string
	seen := make(map[string]bool)
	cwd, _ := os.Getwd()
	add := func(path string) {
		if !filepath.IsAbs(path) || strings.HasPrefix(path, `\\`) || strings.EqualFold(filepath.Dir(path), cwd) {
			return
		}
		// WindowsApps permits access to the package file but often denies
		// walking its ancestors. Resolve only an actual CLI symlink.
		st, err := os.Lstat(path)
		if err != nil {
			return
		}
		if st.Mode()&os.ModeSymlink != 0 {
			path, err = filepath.EvalSymlinks(path)
			if err != nil || strings.HasPrefix(path, `\\`) ||
				!strings.EqualFold(filepath.Base(path), "codex.exe") || strings.EqualFold(filepath.Dir(path), cwd) {
				return
			}
			st, err = os.Stat(path)
		}
		if err != nil || !st.Mode().IsRegular() {
			return
		}
		id := strings.ToLower(path)
		if seen[id] {
			return
		}
		// A PATH entry may be a desktop app directory, not a CLI installation.
		if st, err := os.Stat(filepath.Join(filepath.Dir(path), "resources")); err == nil && st.IsDir() {
			return
		}
		found = append(found, path)
		seen[id] = true
	}
	for _, app := range apps {
		add(filepath.Join(app, "resources", "codex.exe"))
		add(filepath.Join(app, "resources", "codex-cli", "bin", "codex.exe"))
	}
	for _, bin := range bins {
		if !filepath.IsAbs(bin) || strings.HasPrefix(bin, `\\`) || strings.EqualFold(filepath.Clean(bin), cwd) {
			continue
		}
		add(filepath.Join(bin, "codex.exe"))
		// Use npm's native executable directly, never run a .cmd wrapper.
		npm := filepath.Join(bin, "node_modules", "@openai", "codex")
		if st, err := os.Stat(npm); err != nil || !st.IsDir() {
			continue
		}
		for _, arch := range []struct{ pkg, target string }{{"x64", "x86_64"}, {"arm64", "aarch64"}} {
			suffix := filepath.Join("vendor", arch.target+"-pc-windows-msvc", "codex", "codex.exe")
			add(filepath.Join(npm, "node_modules", "@openai", "codex-win32-"+arch.pkg, suffix))
			add(filepath.Join(npm, suffix))
		}
	}
	return found
}

func probeEnv(dir, tempHome, exe string) []string {
	root := os.Getenv("SystemRoot")
	return []string{
		"SystemRoot=" + root, "WINDIR=" + root, "SystemDrive=" + filepath.VolumeName(root),
		"PATH=" + strings.Join([]string{filepath.Join(root, "System32"), root, filepath.Dir(exe)}, ";"),
		"USERPROFILE=" + dir, "HOME=" + dir, "TEMP=" + dir, "TMP=" + dir, "CODEX_HOME=" + tempHome,
		"APPDATA=" + filepath.Join(dir, "Roaming"), "LOCALAPPDATA=" + filepath.Join(dir, "Local"),
	}
}
