package main

import (
	"bytes"
	"encoding/json"
	"testing"

	"myautoapi-codex-installer/install"
)

func mustParse(t *testing.T, data []byte) *catalog {
	t.Helper()
	c, err := parseCatalog(data)
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func TestRefuseBrokenCatalog(t *testing.T) {
	for _, s := range []string{"", "{}", "null", `{"models":[]}`, `{"models":[{}]}`,
		`{"models":[{"slug":" " }]}`, `{"models":[{"slug":"a"},{"slug":"a"}]}`,
		`{"models":[{"slug":"a","priority":1.5}]}`, `{"models":[{"slug":1}]}`} {
		if _, err := parseCatalog([]byte(s)); err == nil {
			t.Errorf("accepted %q", s)
		}
	}
	if _, err := parseCatalog(bytes.Repeat([]byte(" "), maxCatalog+1)); err == nil {
		t.Fatal("oversize")
	}
}

func TestCompleteUsesNativeWithoutProbe(t *testing.T) {
	c := mustParse(t, install.Supplement)
	data, mode, err := merge(c, func([]byte) bool { t.Fatal("unexpected compatibility check"); return false })
	if err != nil || data != nil || mode != "native" {
		t.Fatalf("%v %q %v", err, mode, len(data))
	}
}

func TestExistingAstraAndFutureMetadataUntouched(t *testing.T) {
	c := mustParse(t, []byte(`{"extra":{"id":9007199254740993},"models":[{"slug":"future","extensions":[1,{"x":true}],"priority":12},{"slug":"gpt-6.3-astra","priority":35,"visibility":"hide","supported_in_api":false,"supported_reasoning_levels":[{"effort":"ultra"}]}]}`))
	data, mode, err := merge(c, func([]byte) bool { t.Fatal("tried to modify native Astra"); return true })
	if err != nil || mode != "merged" {
		t.Fatalf("%s %v", mode, err)
	}
	result := mustParse(t, data)
	if len(result.rows) != 6 || result.priority != 39 || result.hasPersistent() ||
		!bytes.Equal(result.doc["extra"], c.doc["extra"]) {
		t.Fatal("metadata lost")
	}
	for i, raw := range c.rows {
		if !bytes.Equal(result.rows[i], raw) {
			t.Errorf("changed native row %d", i)
		}
	}
}

func TestAstraFirstOnlyWhenMissing(t *testing.T) {
	for _, supported := range []bool{false, true} {
		c := mustParse(t, []byte(`{"models":[{"slug":"gpt-6.2-sol","priority":0},{"slug":"future","priority":18}]}`))
		data, mode, err := merge(c, func(probe []byte) bool {
			trial := mustParse(t, probe)
			if len(trial.rows) != 1 || !trial.hasPersistent() {
				t.Fatal("invalid compatibility trial")
			}
			return supported
		})
		if err != nil || (mode == "merged") != supported {
			t.Fatalf("mode %q %v", mode, err)
		}
		result := mustParse(t, data)
		if len(result.rows) != 6 || result.index[astra] != 0 || result.index["future"] != 2 || result.hasPersistent() != supported {
			t.Fatal("invalid merge")
		}
		var a struct {
			Priority int
			Levels   []struct{ Effort string } `json:"supported_reasoning_levels"`
		}
		if json.Unmarshal(result.rows[0], &a) != nil || a.Priority != 0 {
			t.Fatal("invalid Astra priority")
		}
		pos := len(a.Levels) - 1
		if supported {
			pos--
		}
		if pos < 0 || a.Levels[pos].Effort != "ultra" {
			t.Fatal("expected Ultra, optionally followed by Persistent")
		}
		repeated, _, err := merge(c, func([]byte) bool { return supported })
		if err != nil || !bytes.Equal(repeated, data) {
			t.Fatal("unstable output")
		}
	}
}

func TestOutputBounds(t *testing.T) {
	b := &boundedOutput{limit: 3}
	if _, err := b.Write([]byte("abc")); err != nil {
		t.Fatal(err)
	}
	if _, err := b.Write([]byte("d")); err == nil || b.b.Len() != 3 {
		t.Fatal("output limit ignored")
	}
}
