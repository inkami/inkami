package scanner

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"scanner/internal/models"
	"strings"
	"sync"
)

// Reporter receives progress updates during a scan. Callbacks are never called concurrently, and nil callbacks are skipped.
type Reporter struct {
	OnEnumerated   func(totalManga int)
	OnMangaScanned func(scannedManga, totalManga, scannedBooks int)
}

// Scan scans all manga directories in the library. It stops early and returns ctx.Err() if ctx is cancelled.
func Scan(ctx context.Context, libraryPath, coversPath string, concurrencyLimit int, reporter Reporter) ([]models.ScannedManga, error) {
	entries, err := os.ReadDir(libraryPath)
	if err != nil {
		return nil, fmt.Errorf("error reading library directory: %w", err)
	}

	var mangaDirs []os.DirEntry
	for _, e := range entries {
		if e.IsDir() && !strings.HasPrefix(e.Name(), ".") {
			mangaDirs = append(mangaDirs, e)
		}
	}

	totalManga := len(mangaDirs)
	if reporter.OnEnumerated != nil {
		reporter.OnEnumerated(totalManga)
	}

	var (
		mu            sync.Mutex
		wg            sync.WaitGroup
		scannedMangas = []models.ScannedManga{}
		scannedCount  int
		scannedBooks  int
		sem           = make(chan struct{}, concurrencyLimit)
	)

	for _, e := range mangaDirs {
		wg.Add(1)
		go func(entry os.DirEntry) {
			defer wg.Done()

			select {
			case sem <- struct{}{}: // acquire sem
			case <-ctx.Done():
				return
			}
			defer func() { <-sem }() // release sem

			mangaPath := filepath.Join(libraryPath, entry.Name())
			var scannedManga *models.ScannedManga

			mangaCoversPath := ""
			if coversPath != "" {
				mangaCoversPath = filepath.Join(coversPath, entry.Name())
				if err := os.MkdirAll(mangaCoversPath, 0755); err != nil {
					fmt.Printf("Error creating covers directory for %s: %v\n", mangaPath, err)
					mangaCoversPath = ""
				}
			}
			if ctx.Err() == nil {
				scannedManga = scanManga(ctx, mangaPath, mangaCoversPath)
			}

			// Reporting under the lock keeps the counters ordered and the callbacks serialized.
			mu.Lock()
			defer mu.Unlock()
			scannedCount++
			if scannedManga != nil {
				scannedMangas = append(scannedMangas, *scannedManga)
				scannedBooks += len(scannedManga.Books)
			}
			if reporter.OnMangaScanned != nil {
				reporter.OnMangaScanned(scannedCount, totalManga, scannedBooks)
			}
		}(e)
	}

	wg.Wait()
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	return scannedMangas, nil
}

func fileExists(path string) bool {
	_, err := os.Stat(path)
	return !os.IsNotExist(err)
}

// isRarLike reports whether name is a RAR based book. These can't be read by the scanner,
// but are still reported so the backend can convert them.
func isRarLike(name string) bool {
	ext := strings.ToLower(filepath.Ext(name))
	return ext == ".cbr" || ext == ".rar"
}

// scanManga scans a single manga directory. Paths in the result are relative to the library,
// matching what the backend stores in the database. Covers are only created if mangaCoversPath is set.
func scanManga(ctx context.Context, mangaPath, mangaCoversPath string) *models.ScannedManga {
	var (
		scannedBooks   []models.ScannedBook
		mangaCoverPath *string
	)
	mangaName := filepath.Base(mangaPath)

	entries, err := os.ReadDir(mangaPath)
	if err != nil {
		fmt.Printf("Error reading manga directory %s: %v\n", mangaPath, err)
		return nil
	}

	for _, e := range entries {
		if ctx.Err() != nil {
			return nil
		}
		if strings.HasPrefix(e.Name(), ".") {
			continue
		}

		bookPath := filepath.Join(mangaPath, e.Name())
		relBookPath := "/" + filepath.ToSlash(filepath.Join(mangaName, e.Name()))

		if !e.IsDir() && isImage(e.Name()) {
			if mangaCoverPath == nil {
				coverPath := filepath.ToSlash(filepath.Join(mangaName, e.Name()))
				mangaCoverPath = &coverPath
			}
			continue
		}

		bookInfo := ParseBookFileName(e.Name())

		if !e.IsDir() && isRarLike(e.Name()) {
			scannedBooks = append(scannedBooks, models.ScannedBook{
				Name:         e.Name(),
				Path:         relBookPath,
				Format:       "cbr",
				Kind:         bookInfo.Kind,
				VolumeNumber: bookInfo.VolumeNumber,
				ChapterStart: bookInfo.ChapterStart,
				ChapterEnd:   bookInfo.ChapterEnd,
			})
			continue
		}

		archive, err := DetectArchive(bookPath)
		if err != nil {
			if !errors.Is(err, ErrUnknownFormat) {
				fmt.Printf("Error detecting archive for %s: %v\n", bookPath, err)
			}
			continue
		}

		pageCount, err := archive.PageCount()
		if err != nil {
			fmt.Printf("Error getting page count for %s: %v\n", bookPath, err)
			continue
		}

		bookCoverPath := ""
		if mangaCoversPath != "" {
			bookCoverPath = filepath.Join(mangaCoversPath, fmt.Sprintf("%s.webp", e.Name()))
			if !fileExists(bookCoverPath) {
				if err := archive.ExtractCover(bookCoverPath); err != nil {
					// A missing cover shouldn't drop the book, the backend can still create one.
					fmt.Printf("Error extracting cover for %s: %v\n", bookPath, err)
					bookCoverPath = ""
				}
			}
		}

		scannedBooks = append(scannedBooks, models.ScannedBook{
			Name:         e.Name(),
			Path:         relBookPath,
			Format:       archive.Type(),
			Kind:         bookInfo.Kind,
			VolumeNumber: bookInfo.VolumeNumber,
			ChapterStart: bookInfo.ChapterStart,
			ChapterEnd:   bookInfo.ChapterEnd,
			TotalPages:   pageCount,
			CoverPath:    bookCoverPath,
		})
	}

	if len(scannedBooks) == 0 {
		return nil
	}

	return &models.ScannedManga{
		Path:      "/" + mangaName,
		Name:      mangaName,
		CoverPath: mangaCoverPath,
		Books:     scannedBooks,
	}
}
