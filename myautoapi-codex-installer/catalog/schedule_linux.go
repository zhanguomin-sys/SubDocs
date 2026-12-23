package main

import "context"

// Linux retains the existing one-shot terminal installer.
func schedule(context.Context, string, string) error { return errCatalog }
func unschedule(context.Context, string) error       { return errCatalog }
