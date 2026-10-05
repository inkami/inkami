package scanner

import (
	"path/filepath"
	"strings"
)

var imageExtensions = map[string]bool{
	".jpg": true, ".jpeg": true, ".png": true, ".webp": true,
}

func isDotFile(name string) bool {
	return strings.HasPrefix(filepath.Base(name), ".")
}

func isImage(name string) bool {
	return !isDotFile(name) && imageExtensions[strings.ToLower(filepath.Ext(name))]
}
