// The model_catalog_json setting replaces the entire client catalog. Never
// use a cached, previously merged or provider-supplied list as our baseline.
package main

import (
	"encoding/json"
	"errors"
	"strings"
	"unicode/utf8"

	"myautoapi-codex-installer/install"
)

const astra = "gpt-6.3-astra"
const maxCatalog = 16 << 20

var errCatalog = errors.New("invalid model catalog")

type object = map[string]json.RawMessage

type catalog struct {
	doc      object
	rows     []json.RawMessage
	index    map[string]int
	priority int
}

func parseCatalog(data []byte) (*catalog, error) {
	c := &catalog{index: make(map[string]int), priority: -1}
	if len(data) > maxCatalog || !utf8.Valid(data) || json.Unmarshal(data, &c.doc) != nil ||
		json.Unmarshal(c.doc["models"], &c.rows) != nil || len(c.rows) == 0 {
		return nil, errCatalog
	}
	for i, row := range c.rows {
		var m struct {
			Slug     string
			Priority int
		}
		if json.Unmarshal(row, &m) != nil || strings.TrimSpace(m.Slug) == "" || m.Slug != strings.TrimSpace(m.Slug) {
			return nil, errCatalog
		}
		if _, dup := c.index[m.Slug]; dup {
			return nil, errCatalog
		}
		c.index[m.Slug] = i
		c.priority = max(c.priority, m.Priority)
	}
	return c, nil
}

// Keep all native metadata as raw JSON, including hidden rows, reasoning
// levels, plugin fields and numbers that cannot be represented as floats.
func supplement(row json.RawMessage, priority int, persistent bool) (json.RawMessage, error) {
	var fields object
	if json.Unmarshal(row, &fields) != nil || fields == nil {
		return nil, errCatalog
	}
	fields["priority"], _ = json.Marshal(priority)
	if persistent {
		var levels []json.RawMessage
		if json.Unmarshal(fields["supported_reasoning_levels"], &levels) != nil {
			return nil, errCatalog
		}
		levels = append(levels, json.RawMessage(`{"effort":"persistent","description":"Keep working on long-running tasks"}`))
		b, err := json.Marshal(levels)
		if err != nil {
			return nil, err
		}
		fields["supported_reasoning_levels"] = b
	}
	return json.Marshal(fields)
}

func (c *catalog) hasPersistent() bool {
	idx, ok := c.index[astra]
	if !ok {
		return false
	}
	var m struct {
		Levels []struct{ Effort string } `json:"supported_reasoning_levels"`
	}
	if json.Unmarshal(c.rows[idx], &m) != nil {
		return false
	}
	for _, l := range m.Levels {
		if l.Effort == "persistent" {
			return true
		}
	}
	return false
}

// Probe Persistent only for a supplemental Astra, never extend a native row.
func merge(c *catalog, supports func([]byte) bool) ([]byte, string, error) {
	extras, err := parseCatalog(install.Supplement)
	if err != nil {
		return nil, "", err
	}
	rows := append([]json.RawMessage(nil), c.rows...)
	mode := "merged"
	last := c.priority
	for _, row := range extras.rows {
		var m struct{ Slug string }
		if err := json.Unmarshal(row, &m); err != nil {
			return nil, "", err
		}
		if _, ok := c.index[m.Slug]; ok {
			continue
		}
		if m.Slug == astra {
			entry, err := supplement(row, 0, true)
			if err != nil {
				return nil, "", err
			}
			trial, err := json.Marshal(map[string][]json.RawMessage{"models": {entry}})
			if err != nil {
				return nil, "", err
			}
			if !supports(trial) {
				mode = "merged-no-persistent"
				entry, err = supplement(row, 0, false)
				if err != nil {
					return nil, "", err
				}
			}
			rows = append([]json.RawMessage{entry}, rows...)
		} else {
			last++
			if last < 0 {
				return nil, "", errCatalog
			}
			entry, err := supplement(row, last, false)
			if err != nil {
				return nil, "", err
			}
			rows = append(rows, entry)
		}
	}
	if len(rows) == len(c.rows) {
		return nil, "native", nil
	}
	models, err := json.Marshal(rows)
	if err != nil {
		return nil, "", err
	}
	c.doc["models"] = models
	data, err := json.Marshal(c.doc)
	return data, mode, err
}
