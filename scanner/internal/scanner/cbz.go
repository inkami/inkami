package scanner

import (
	"archive/zip"
	"cmp"
	"fmt"
	"image"
	"image/jpeg"
	_ "image/png" // register PNG decoder
	"io"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

var cbzMagicBytes = []byte{'P', 'K', 0x03, 0x04}

type CbzArchive struct {
	path string
}

func NewCbzArchive(path string) *CbzArchive {
	return &CbzArchive{path: path}
}

func (a *CbzArchive) Type() string {
	return "cbz"
}

func (a *CbzArchive) IsValid() (bool, error) {
	ext := strings.ToLower(filepath.Ext(a.path))
	if ext != ".cbz" && ext != ".zip" {
		return false, nil
	}

	f, err := os.Open(a.path)
	if err != nil {
		return false, fmt.Errorf("open file: %w", err)
	}
	defer f.Close()

	buf := make([]byte, 4)
	if _, err := io.ReadFull(f, buf); err != nil {
		return false, fmt.Errorf("read magic bytes: %w", err)
	}

	for i, b := range cbzMagicBytes {
		if buf[i] != b {
			return false, nil
		}
	}

	return true, nil
}

func (a *CbzArchive) PageCount() (int, error) {
	r, err := zip.OpenReader(a.path)
	if err != nil {
		return 0, fmt.Errorf("open zip: %w", err)
	}
	defer r.Close()

	count := 0
	for _, f := range r.File {
		if isImage(f.Name) {
			count++
		}
	}

	return count, nil
}

func (a *CbzArchive) ExtractCover(destPath string) error {
	r, err := zip.OpenReader(a.path)
	if err != nil {
		return fmt.Errorf("open zip: %w", err)
	}
	defer r.Close()

	pages := imageFiles(r.File)
	if len(pages) == 0 {
		return fmt.Errorf("no images found in archive")
	}

	slices.SortFunc(pages, func(a, b *zip.File) int {
		return cmp.Compare(naturalKey(a.Name), naturalKey(b.Name))
	})

	rc, err := pages[0].Open()
	if err != nil {
		return fmt.Errorf("open first page: %w", err)
	}
	defer rc.Close()

	img, _, err := image.Decode(rc)
	if err != nil {
		return fmt.Errorf("decode image: %w", err)
	}

	if err := os.MkdirAll(filepath.Dir(destPath), 0755); err != nil {
		return fmt.Errorf("create cover dir: %w", err)
	}

	out, err := os.Create(destPath)
	if err != nil {
		return fmt.Errorf("create cover file: %w", err)
	}
	defer out.Close()

	if err := jpeg.Encode(out, img, &jpeg.Options{Quality: 85}); err != nil {
		return fmt.Errorf("encode cover jpeg: %w", err)
	}

	return nil
}

func imageFiles(files []*zip.File) []*zip.File {
	var out []*zip.File
	for _, f := range files {
		if !f.FileInfo().IsDir() && isImage(f.Name) {
			out = append(out, f)
		}
	}
	return out
}

// naturalKey pads numeric runs so lexicographic sort == natural sort.
// e.g. "page9" -> "page000009", "page10" -> "page000010"
func naturalKey(s string) string {
	var b strings.Builder
	i := 0
	for i < len(s) {
		if s[i] >= '0' && s[i] <= '9' {
			j := i
			for j < len(s) && s[j] >= '0' && s[j] <= '9' {
				j++
			}
			fmt.Fprintf(&b, "%010s", s[i:j])
			i = j
		} else {
			b.WriteByte(s[i])
			i++
		}
	}
	return b.String()
}
