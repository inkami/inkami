package scanner

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"scanner/internal/models"
	"strings"
	"sync"
)

func Scan(libraryPath string, concurrencyLimit int) ([]models.ScannedManga, error) {
	mangaDirs, err := os.ReadDir(libraryPath)
	if err != nil {
		return nil, fmt.Errorf("error reading library directory: %w", err)
	}

	var (
		mu            sync.Mutex
		wg            sync.WaitGroup
		scannedMangas []models.ScannedManga
		sem           = make(chan struct{}, concurrencyLimit)
	)

	for _, e := range mangaDirs {
		if !e.IsDir() || strings.HasPrefix(e.Name(), ".") {
			continue
		}

		wg.Add(1)
		go func(entry os.DirEntry) {
			defer wg.Done()

			sem <- struct{}{}        // acquire sem
			defer func() { <-sem }() // release sem

			mangaPath := filepath.Join(libraryPath, entry.Name())
			scannedManga := scanManga(mangaPath)
			if scannedManga != nil {
				mu.Lock()
				scannedMangas = append(scannedMangas, *scannedManga)
				mu.Unlock()
			}
		}(e)
	}

	wg.Wait()
	return scannedMangas, nil
}

func scanManga(mangaPath string) *models.ScannedManga {
	var scannedChapters []models.ScannedChapter

	chapters, err := os.ReadDir(mangaPath)
	if err != nil {
		fmt.Printf("Error reading manga directory %s: %v\n", mangaPath, err)
		return nil
	}

	for _, e := range chapters {
		if strings.HasPrefix(e.Name(), ".") {
			continue
		}

		chapterPath := filepath.Join(mangaPath, e.Name())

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

		chapterInfo := ParseNumbersFromChapterFileName(e.Name())

		scannedChapters = append(scannedChapters, models.ScannedChapter{
			Name:             e.Name(),
			Path:             chapterPath,
			ChapterType:      archive.Type(),
			ChapterNumber:    chapterInfo.ChapterNumber,
			VolumeNumber:     chapterInfo.VolumeNumber,
			StandaloneVolume: chapterInfo.StandaloneVolume,
			TotalPages:       pageCount,
		})
	}

	return &models.ScannedManga{
		Path:     mangaPath,
		Chapters: scannedChapters,
	}
}
