package scanner

import (
	"context"
	"errors"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"scanner/internal/models"
	"strings"
	"sync"
)

// Reporter receives progress updates during a scan. Callbacks are never called concurrently, and nil callbacks are skipped.
type Reporter struct {
	OnEnumerated   func(totalManga int)
	OnMangaScanned func(scannedManga, totalManga, scannedChapters int)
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
		mu              sync.Mutex
		wg              sync.WaitGroup
		scannedMangas   = []models.ScannedManga{}
		scannedCount    int
		scannedChapters int
		sem             = make(chan struct{}, concurrencyLimit)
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
				scannedChapters += len(scannedManga.Chapters)
			}
			if reporter.OnMangaScanned != nil {
				reporter.OnMangaScanned(scannedCount, totalManga, scannedChapters)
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

// isRarLike reports whether name is a RAR based chapter. These can't be read by the scanner,
// but are still reported so the backend can convert them.
func isRarLike(name string) bool {
	ext := strings.ToLower(filepath.Ext(name))
	return ext == ".cbr" || ext == ".rar"
}

// scanManga scans a single manga directory. Paths in the result are relative to the library,
// matching what the backend stores in the database. Covers are only created if mangaCoversPath is set.
func scanManga(ctx context.Context, mangaPath, mangaCoversPath string) *models.ScannedManga {
	var (
		scannedChapters []models.ScannedChapter
		mangaCoverPath  *string
	)
	mangaName := filepath.Base(mangaPath)

	chapters, err := os.ReadDir(mangaPath)
	if err != nil {
		fmt.Printf("Error reading manga directory %s: %v\n", mangaPath, err)
		return nil
	}

	for _, e := range chapters {
		if ctx.Err() != nil {
			return nil
		}
		if strings.HasPrefix(e.Name(), ".") {
			continue
		}

		chapterPath := filepath.Join(mangaPath, e.Name())
		relChapterPath := "/" + filepath.ToSlash(filepath.Join(mangaName, e.Name()))

		if !e.IsDir() && isImage(e.Name()) {
			if mangaCoverPath == nil {
				coverPath := filepath.ToSlash(filepath.Join(mangaName, e.Name()))
				mangaCoverPath = &coverPath
			}
			continue
		}

		chapterInfo := ParseNumbersFromChapterFileName(e.Name())
		if math.IsNaN(chapterInfo.ChapterNumber) {
			// NaN can't be encoded as JSON, and the backend skips these chapters anyway.
			fmt.Printf("Skipping chapter with non-numeric chapter number: %s\n", chapterPath)
			continue
		}

		if !e.IsDir() && isRarLike(e.Name()) {
			scannedChapters = append(scannedChapters, models.ScannedChapter{
				Name:             e.Name(),
				Path:             relChapterPath,
				ChapterType:      "cbr",
				ChapterNumber:    chapterInfo.ChapterNumber,
				VolumeNumber:     chapterInfo.VolumeNumber,
				StandaloneVolume: chapterInfo.StandaloneVolume,
			})
			continue
		}

		archive, err := DetectArchive(chapterPath)
		if err != nil {
			if !errors.Is(err, ErrUnknownFormat) {
				fmt.Printf("Error detecting archive for %s: %v\n", chapterPath, err)
			}
			continue
		}

		pageCount, err := archive.PageCount()
		if err != nil {
			fmt.Printf("Error getting page count for %s: %v\n", chapterPath, err)
			continue
		}

		chapterCoverPath := ""
		if mangaCoversPath != "" {
			chapterCoverPath = filepath.Join(mangaCoversPath, fmt.Sprintf("%s.webp", e.Name()))
			if !fileExists(chapterCoverPath) {
				if err := archive.ExtractCover(chapterCoverPath); err != nil {
					// A missing cover shouldn't drop the chapter, the backend can still create one.
					fmt.Printf("Error extracting cover for %s: %v\n", chapterPath, err)
					chapterCoverPath = ""
				}
			}
		}

		scannedChapters = append(scannedChapters, models.ScannedChapter{
			Name:             e.Name(),
			Path:             relChapterPath,
			ChapterType:      archive.Type(),
			ChapterNumber:    chapterInfo.ChapterNumber,
			VolumeNumber:     chapterInfo.VolumeNumber,
			StandaloneVolume: chapterInfo.StandaloneVolume,
			TotalPages:       pageCount,
			CoverPath:        chapterCoverPath,
		})
	}

	if len(scannedChapters) == 0 {
		return nil
	}

	return &models.ScannedManga{
		Path:      "/" + mangaName,
		Name:      mangaName,
		CoverPath: mangaCoverPath,
		Chapters:  scannedChapters,
	}
}
