package main

import (
	"errors"
	"os"
	"syscall"
)

func publishImageFile(source, target string) error {
	from, err := syscall.UTF16PtrFromString(source)
	if err != nil {
		return err
	}
	to, err := syscall.UTF16PtrFromString(target)
	if err != nil {
		return err
	}
	// MoveFile publishes on the same volume and fails if the target exists.
	err = syscall.MoveFile(from, to)
	if errors.Is(err, syscall.ERROR_ALREADY_EXISTS) || errors.Is(err, syscall.ERROR_FILE_EXISTS) {
		return os.ErrExist
	}
	return err
}
