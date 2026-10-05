package models

import "fmt"

type ScannedChapter struct {
	Name             string  `json:"name"`
	Path             string  `json:"path"`
	ChapterType      string  `json:"type"`
	ChapterNumber    float64 `json:"chapterNumber"`
	VolumeNumber     int     `json:"volumeNumber,omitempty"`
	StandaloneVolume bool    `json:"standaloneVolume"`
	TotalPages       int     `json:"totalPages"`
	CoverPath        string  `json:"coverPath,omitempty"`
}

type ScannedManga struct {
	Path      string           `json:"path"`
	Name      string           `json:"name"`
	CoverPath *string          `json:"coverPath"`
	Chapters  []ScannedChapter `json:"chapters"`
}

type ScannedLibrary struct {
	Mangas []ScannedManga `json:"mangas"`
}

type ScanEnumeratedEvent struct {
	TotalManga int `json:"totalManga"`
}

type ScanProgressEvent struct {
	ScannedManga    int `json:"scannedManga"`
	TotalManga      int `json:"totalManga"`
	ScannedChapters int `json:"scannedChapters"`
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
