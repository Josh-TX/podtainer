package favorites

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// Path is a favorited directory on the files page. Alias is optional.
type Path struct {
	Path  string `json:"path"`
	Alias string `json:"alias"`
}

// LoadPaths reads the ordered path favorites; a missing file means none.
func LoadPaths(file string) ([]Path, error) {
	b, err := os.ReadFile(file)
	if errors.Is(err, fs.ErrNotExist) {
		return []Path{}, nil
	}
	if err != nil {
		return nil, err
	}
	list := []Path{}
	if err := json.Unmarshal(b, &list); err != nil {
		return nil, fmt.Errorf("parse %s: %w", file, err)
	}
	return list, nil
}

// NormalizePaths cleans a list in place, rejecting relative and duplicate paths.
func NormalizePaths(list []Path) error {
	seen := map[string]bool{}
	for i := range list {
		p := list[i].Path
		if !filepath.IsAbs(p) {
			return fmt.Errorf("path must be absolute: %q", p)
		}
		p = filepath.Clean(p)
		if seen[p] {
			return fmt.Errorf("duplicate path: %s", p)
		}
		seen[p] = true
		list[i] = Path{Path: p, Alias: strings.TrimSpace(list[i].Alias)}
	}
	return nil
}

// SavePaths replaces the stored list.
func SavePaths(file string, list []Path) error {
	b, err := json.MarshalIndent(list, "", "  ")
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
		return err
	}
	tmp := file + ".tmp"
	if err := os.WriteFile(tmp, b, 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, file)
}
