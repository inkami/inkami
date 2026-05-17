package scanner

import (
	"cmp"
	"fmt"
	"image"
	"image/jpeg"
	_ "image/png" // register PNG decoder
	"os"
	"path/filepath"
	"slices"
)

type FolderArchive struct {
	path string
}

func NewFolderArchive(path string) *FolderArchive {
	return &FolderArchive{path: path}
}

func (a *FolderArchive) Type() string {
	return "folder"
}

func (a *FolderArchive) IsValid() (bool, error) {
	info, err := os.Stat(a.path)
	if err != nil {
		if os.IsNotExist(err) {
			return false, nil
		}
		return false, fmt.Errorf("stat folder: %w", err)
	}
	if !info.IsDir() {
		return false, nil
	}

	pages, err := a.collectImages()
	if err != nil {
		return false, err
	}
	return len(pages) > 0, nil
}

func (a *FolderArchive) PageCount() (int, error) {
	pages, err := a.collectImages()
	if err != nil {
		return 0, err
	}
	return len(pages), nil
}

func (a *FolderArchive) ExtractCover(destPath string) error {
	pages, err := a.collectImages()
	if err != nil {
		return err
	}
	if len(pages) == 0 {
		return fmt.Errorf("no images found in folder")
	}

	slices.SortFunc(pages, func(a, b string) int {
		return cmp.Compare(naturalKey(filepath.Base(a)), naturalKey(filepath.Base(b)))
	})

	f, err := os.Open(pages[0])
	if err != nil {
		return fmt.Errorf("open cover image: %w", err)
	}
	defer f.Close()

	img, _, err := image.Decode(f)
	if err != nil {
		return fmt.Errorf("decode cover image: %w", err)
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

func (a *FolderArchive) collectImages() ([]string, error) {
	entries, err := os.ReadDir(a.path)
	if err != nil {
		return nil, fmt.Errorf("read folder: %w", err)
	}

	var pages []string
	for _, e := range entries {
		if e.IsDir() || !isImage(e.Name()) {
			continue
		}
		pages = append(pages, filepath.Join(a.path, e.Name()))
	}

	return pages, nil
}
