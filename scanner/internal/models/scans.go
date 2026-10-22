package models

import "fmt"

type ScannedBook struct {
	Name         string   `json:"name"`
	Path         string   `json:"path"`
	Format       string   `json:"format"`
	Kind         string   `json:"kind"`
	VolumeNumber *float64 `json:"volumeNumber,omitempty"`
	ChapterStart *float64 `json:"chapterStart,omitempty"`
	ChapterEnd   *float64 `json:"chapterEnd,omitempty"`
	TotalPages   int      `json:"totalPages"`
	CoverPath    string   `json:"coverPath,omitempty"`
}

type ScannedSeries struct {
	Path      string        `json:"path"`
	Name      string        `json:"name"`
	CoverPath *string       `json:"coverPath"`
	Books     []ScannedBook `json:"books"`
}

type ScannedLibrary struct {
	Series []ScannedSeries `json:"series"`
}

type ScanEnumeratedEvent struct {
	TotalSeries int `json:"totalSeries"`
}

type ScanProgressEvent struct {
	ScannedSeries int `json:"scannedSeries"`
	TotalSeries   int `json:"totalSeries"`
	ScannedBooks  int `json:"scannedBooks"`
}

type StartScanRequest struct {
	LibraryPath      string `json:"libraryPath"`
	CoversPath       string `json:"coversPath"`
	ConcurrencyLimit int    `json:"concurrencyLimit"`
}

func (t *StartScanRequest) Validate() error {
	if t.LibraryPath == "" {
		return fmt.Errorf("libraryPath is required")
	}
	if t.ConcurrencyLimit <= 0 {
		return fmt.Errorf("concurrencyLimit must be greater than 0")
	}
	return nil
}
