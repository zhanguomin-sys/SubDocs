package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/xml"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
)

func agent(home string) (label, plist, domain string) {
	hash := sha256.Sum256([]byte(home))
	label = fmt.Sprintf("com.myautoapi.codex-models.%x", hash[:6])
	plist = filepath.Join(filepath.Dir(home), "Library", "LaunchAgents", label+".plist")
	domain = fmt.Sprintf("gui/%d", os.Getuid())
	return
}

func launch(ctx context.Context, args ...string) error {
	cmd := exec.CommandContext(ctx, "/bin/launchctl", args...)
	cmd.Env = []string{"PATH=/usr/bin:/bin:/usr/sbin:/sbin"}
	return cmd.Run()
}

func unschedule(ctx context.Context, home string) error {
	label, file, domain := agent(home)
	if err := launch(ctx, "bootout", domain+"/"+label); err != nil && launch(ctx, "print", domain+"/"+label) == nil {
		return err
	}
	if err := os.Remove(file); err != nil && !os.IsNotExist(err) {
		return err
	}
	return nil
}

func escaped(s string) string {
	var b bytes.Buffer
	xml.EscapeText(&b, []byte(s))
	return b.String()
}

func schedule(ctx context.Context, home, exe string) error {
	label, file, domain := agent(home)
	if err := os.MkdirAll(filepath.Dir(file), 0700); err != nil {
		return err
	}
	data := []byte(fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>%s</string>
<key>ProgramArguments</key><array><string>%s</string><string>--home</string><string>%s</string><string>--action</string><string>refresh</string></array>
<key>StartInterval</key><integer>900</integer>
<key>RunAtLoad</key><true/>
<key>ProcessType</key><string>Background</string>
</dict></plist>
`, label, escaped(exe), escaped(home)))
	old, err := readRegular(file)
	if err != nil {
		return err
	}
	if bytes.Equal(data, old) && launch(ctx, "print", domain+"/"+label) == nil {
		return nil
	}
	if err = replace(file, old, data, 0600); err != nil {
		return err
	}
	_ = launch(ctx, "bootout", domain+"/"+label)
	if err = launch(ctx, "bootstrap", domain, file); err != nil {
		_ = replace(file, data, old, 0600)
		if old != nil {
			_ = launch(ctx, "bootstrap", domain, file)
		}
		return err
	}
	return nil
}
