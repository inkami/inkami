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
	OnEnumerated    func(totalSeries int)
	OnSeriesScanned func(scannedSeries, totalSeries, scannedBooks int)
}

// Scan scans all series directories in the library. It stops early and returns ctx.Err() if ctx is cancelled.
func Scan(ctx context.Context, libraryPath, coversPath string, concurrencyLimit int, reporter Reporter) ([]models.ScannedSeries, error) {
	entries, err := os.ReadDir(libraryPath)
	if err != nil {
		return nil, fmt.Errorf("error reading library directory: %w", err)
	}

	var seriesDirs []os.DirEntry
	for _, e := range entries {
		if e.IsDir() && !strings.HasPrefix(e.Name(), ".") {
			seriesDirs = append(seriesDirs, e)
		}
	}

	totalSeries := len(seriesDirs)
	if reporter.OnEnumerated != nil {
		reporter.OnEnumerated(totalSeries)
	}

	var (
		mu                sync.Mutex
		wg                sync.WaitGroup
		scannedSeriesList = []models.ScannedSeries{}
		scannedCount      int
		scannedBooks      int
		sem               = make(chan struct{}, concurrencyLimit)
	)

	for _, e := range seriesDirs {
		wg.Add(1)
		go func(entry os.DirEntry) {
			defer wg.Done()

			select {
			case sem <- struct{}{}: // acquire sem
			case <-ctx.Done():
				return
			}
			defer func() { <-sem }() // release sem

			seriesPath := filepath.Join(libraryPath, entry.Name())
			var scannedSeries *models.ScannedSeries

			seriesCoversPath := ""
			if coversPath != "" {
				seriesCoversPath = filepath.Join(coversPath, entry.Name())
				if err := os.MkdirAll(seriesCoversPath, 0755); err != nil {
					fmt.Printf("Error creating covers directory for %s: %v\n", seriesPath, err)
					seriesCoversPath = ""
				}
			}
			if ctx.Err() == nil {
				scannedSeries = scanSeries(ctx, seriesPath, seriesCoversPath)
			}

			// Reporting under the lock keeps the counters ordered and the callbacks serialized.
			mu.Lock()
			defer mu.Unlock()
			scannedCount++
			if scannedSeries != nil {
				scannedSeriesList = append(scannedSeriesList, *scannedSeries)
				scannedBooks += len(scannedSeries.Books)
			}
			if reporter.OnSeriesScanned != nil {
				reporter.OnSeriesScanned(scannedCount, totalSeries, scannedBooks)
			}
		}(e)
	}

	wg.Wait()
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	return scannedSeriesList, nil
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

// scanSeries scans a single series directory. Paths in the result are relative to the library,
// matching what the backend stores in the database. Covers are only created if seriesCoversPath is set.
func scanSeries(ctx context.Context, seriesPath, seriesCoversPath string) *models.ScannedSeries {
	var (
		scannedBooks    []models.ScannedBook
		seriesCoverPath *string
	)
	seriesName := filepath.Base(seriesPath)

	entries, err := os.ReadDir(seriesPath)
	if err != nil {
		fmt.Printf("Error reading series directory %s: %v\n", seriesPath, err)
		return nil
	}

	for _, e := range entries {
		if ctx.Err() != nil {
			return nil
		}
		if strings.HasPrefix(e.Name(), ".") {
			continue
		}

		bookPath := filepath.Join(seriesPath, e.Name())
		relBookPath := "/" + filepath.ToSlash(filepath.Join(seriesName, e.Name()))

		if !e.IsDir() && isImage(e.Name()) {
			if seriesCoverPath == nil {
				coverPath := filepath.ToSlash(filepath.Join(seriesName, e.Name()))
				seriesCoverPath = &coverPath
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
		if seriesCoversPath != "" {
			bookCoverPath = filepath.Join(seriesCoversPath, fmt.Sprintf("%s.webp", e.Name()))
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

	return &models.ScannedSeries{
		Path:      "/" + seriesName,
		Name:      seriesName,
		CoverPath: seriesCoverPath,
		Books:     scannedBooks,
	}
}
