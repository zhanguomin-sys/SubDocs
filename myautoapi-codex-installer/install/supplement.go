// Package install provides the reviewed definitions used only for absent models.
package install

import _ "embed"

//go:embed models.json
var Supplement []byte
