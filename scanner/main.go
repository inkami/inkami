package main

import (
	"fmt"
	"log/slog"
	"os"
	"scanner/internal/models"
	"scanner/internal/scanner"
	"time"
)

func isDebugEnabled() bool {
	return os.Getenv("DEBUG") == "1"
}

func printScannedMangas(scannedMangas []models.ScannedManga) {
	for _, m := range scannedMangas {
		fmt.Println("Scanning manga:", m.Path)

		for _, c := range m.Chapters {
			var chapterInfoString string
			if c.StandaloneVolume {
				chapterInfoString = fmt.Sprintf("Vol. %d (Standalone)", c.VolumeNumber)
			} else {
				chapterInfoString = fmt.Sprintf("Vol. %d Ch. %.1f", c.VolumeNumber, c.ChapterNumber)
			}

			fmt.Println("  Found chapter:", c.Path)
			fmt.Println("   Archive type: ", c.ChapterType)
			fmt.Println("   Page count: ", c.TotalPages)
			fmt.Println("   Chapter info: ", chapterInfoString)
		}
	}
}

func main() {
	isDebug := isDebugEnabled()

	if isDebug {
		slog.SetDefault(slog.New(slog.NewTextHandler(os.Stderr, &slog.HandlerOptions{
			Level: slog.LevelDebug,
		})))
	}

	start := time.Now()
	scannedMangas, err := scanner.Scan(
		"/Users/jan/Documents/GitHub/inkami/library",
		"/Users/jan/Documents/GitHub/inkami/config/chapter_covers",
		12,
	)
	elapsed := time.Since(start)

	if err != nil {
		fmt.Println("Error scanning library:", err)
		os.Exit(1)
	}

	if isDebug {
		printScannedMangas(scannedMangas)
		fmt.Printf("Scan completed in %s\n", elapsed)
	}
}
