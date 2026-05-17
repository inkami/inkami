package models

type ScannedChapter struct {
	Name             string
	Path             string
	ChapterType      string
	ChapterNumber    float64
	VolumeNumber     int
	StandaloneVolume bool
	TotalPages       int
}

type ScannedManga struct {
	Path     string
	Chapters []ScannedChapter
}
