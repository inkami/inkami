package scanner

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

type Archive interface {
	Type() string
	IsValid() (bool, error)
	PageCount() (int, error)
	ExtractCover(destPath string) error
}

var ErrUnknownFormat = errors.New("unknown or unsupported archive format")

func DetectArchive(path string) (Archive, error) {
	preferred, rest := rankCandidates(path)

	// Try the preferred candidate first.
	if preferred != nil {
		ok, err := preferred.IsValid()
		if err != nil {
			return nil, fmt.Errorf("checking format for %q: %w", path, err)
		}
		if ok {
			return preferred, nil
		}
	}

	// Fall back to the remaining candidates in order.
	for _, c := range rest {
		ok, err := c.IsValid()
		if err != nil {
			return nil, fmt.Errorf("checking format for %q: %w", path, err)
		}
		if ok {
			return c, nil
		}
	}

	return nil, fmt.Errorf("%w: %q", ErrUnknownFormat, path)
}

// rankCandidates returns the best-guess Archive for path as the first return
// value (nil if no hint is available), and all other candidates as the second.
func rankCandidates(path string) (preferred Archive, rest []Archive) {
	all := []Archive{
		NewCbzArchive(path),
		NewCbtArchive(path),
		NewFolderArchive(path),
	}

	idx := hintIndex(path)
	if idx < 0 {
		return nil, all
	}

	preferred = all[idx]
	rest = make([]Archive, 0, len(all)-1)
	for i, c := range all {
		if i != idx {
			rest = append(rest, c)
		}
	}
	return preferred, rest
}

// hintIndex returns the index into the candidate slice that best matches the path, or -1 if no hint can be derived.
func hintIndex(path string) int {
	// A directory can only be a FolderArchive (index 2).
	info, err := os.Stat(path)
	if err == nil && info.IsDir() {
		return 2
	}

	switch strings.ToLower(filepath.Ext(path)) {
	case ".cbz", ".zip":
		return 0
	case ".cbt", ".tar":
		return 1
	}

	return -1
}
