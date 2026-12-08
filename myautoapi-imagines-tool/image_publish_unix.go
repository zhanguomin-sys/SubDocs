//go:build !windows

package main

import "os"

func publishImageFile(source, target string) error {
	// Linking exposes the fully written file and rejects existing targets.
	return os.Link(source, target)
}
