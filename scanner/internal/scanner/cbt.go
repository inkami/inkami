package scanner

import (
	"archive/tar"
	"cmp"
	"fmt"
	"image"
	"image/jpeg"
	_ "image/png" // register PNG decoder
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

type CbtArchive struct {
	path string
}

func NewCbtArchive(path string) *CbtArchive {
	return &CbtArchive{path: path}
}

func (a *CbtArchive) Type() string {
	return "cbt"
}

func (a *CbtArchive) IsValid() (bool, error) {
	ext := strings.ToLower(filepath.Ext(a.path))
	if ext != ".cbt" && ext != ".tar" {
		return false, nil
	}

	f, err := os.Open(a.path)
	if err != nil {
		return false, fmt.Errorf("open file: %w", err)
	}
	defer f.Close()

	tr := tar.NewReader(f)
	_, err = tr.Next()
	if err != nil && err != io.EOF {
		return false, nil
	}

	return true, nil
}

func (a *CbtArchive) PageCount() (int, error) {
	headers, err := a.collectImageHeaders()
	if err != nil {
		return 0, err
	}

	seen := make(map[string]struct{}, len(headers))
	for _, hdr := range headers {
		seen[cleanTarPath(hdr.Name)] = struct{}{}
	}

	return len(seen), nil
}

func (a *CbtArchive) ExtractCover(destPath string) error {
	pages, err := a.collectImageHeaders()
	if err != nil {
		return err
	}
	if len(pages) == 0 {
		return fmt.Errorf("no images found in archive")
	}

	slices.SortFunc(pages, func(a, b *tar.Header) int {
		return cmp.Compare(naturalKey(a.Name), naturalKey(b.Name))
	})

	coverName := pages[0].Name
	slog.Debug("cbt: selected cover", "archive", a.path, "cover", coverName)

	img, err := a.decodeEntry(coverName)
	if err != nil {
		return err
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

func cleanTarPath(name string) string {
	return filepath.ToSlash(filepath.Clean(name))
}

func (a *CbtArchive) collectImageHeaders() ([]*tar.Header, error) {
	f, err := os.Open(a.path)
	if err != nil {
		return nil, fmt.Errorf("open file: %w", err)
	}
	defer f.Close()

	seen := make(map[string]struct{})
	var headers []*tar.Header
	tr := tar.NewReader(f)
	for {
		hdr, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return nil, fmt.Errorf("read tar: %w", err)
		}
		if hdr.Typeflag != tar.TypeReg || !isImage(hdr.Name) || isDotFile(hdr.Name) {
			slog.Debug("cbt: skipping entry", "archive", a.path, "name", hdr.Name, "typeflag", hdr.Typeflag)
			continue
		}
		key := cleanTarPath(hdr.Name)
		if _, dup := seen[key]; dup {
			slog.Debug("cbt: skipping duplicate entry", "archive", a.path, "name", hdr.Name, "key", key)
			continue
		}
		seen[key] = struct{}{}
		slog.Debug("cbt: found image", "archive", a.path, "name", hdr.Name, "size", hdr.Size)
		// Copy the header so it outlives the reader.
		h := *hdr
		headers = append(headers, &h)
	}

	slog.Debug("cbt: scan complete", "archive", a.path, "image_count", len(headers))
	return headers, nil
}

// decodeEntry re-opens the archive and streams the named entry through the image decoder, returning the decoded image.
func (a *CbtArchive) decodeEntry(name string) (image.Image, error) {
	f, err := os.Open(a.path)
	if err != nil {
		return nil, fmt.Errorf("open file: %w", err)
	}
	defer f.Close()

	tr := tar.NewReader(f)
	for {
		hdr, err := tr.Next()
		if err == io.EOF {
			return nil, fmt.Errorf("entry %q not found in archive", name)
		}
		if err != nil {
			return nil, fmt.Errorf("read tar: %w", err)
		}
		if hdr.Name != name {
			continue
		}

		img, _, err := image.Decode(tr)
		if err != nil {
			return nil, fmt.Errorf("decode image %q: %w", name, err)
		}
		return img, nil
	}
}
