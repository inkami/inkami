package scanner

import (
	"math"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

var (
	reStripExt       = regexp.MustCompile(`(?i)\.(zip|rar|cbz|cbr|cbt|tar)$`)
	reCombined       = regexp.MustCompile(`(?i)(?:v|vol|volume)\.?\s*(\d+)\D{0,3}(?:c|ch|chapter)\.?\s*(\d+(?:\.\d+)?)`)
	reVol            = regexp.MustCompile(`(?i)(?:v|vol|volume)\.?\s*(\d+)`)
	reCh             = regexp.MustCompile(`(?i)(?:ch|chapter)\D*(\d+(?:\.\d+)?)`)
	reNumBeforeParen = regexp.MustCompile(`(\d+(?:\.\d+)?)\s*\(`)
	reTrailingNum    = regexp.MustCompile(`(\d+(?:\.\d+)?)$`)
)

type ChapterInfo struct {
	ChapterNumber    float64
	VolumeNumber     int // 0 means not present
	StandaloneVolume bool
}

func ParseNumbersFromChapterFileName(name string) ChapterInfo {
	baseName := reStripExt.ReplaceAllString(strings.TrimSuffix(name, filepath.Ext(name)), "")
	baseName = strings.TrimSpace(reStripExt.ReplaceAllString(name, ""))

	var info ChapterInfo
	info.ChapterNumber = math.NaN()

	// "Vol.2 Ch.5" — combined match wins immediately.
	if m := reCombined.FindStringSubmatch(baseName); m != nil {
		info.VolumeNumber, _ = strconv.Atoi(m[1])
		info.ChapterNumber, _ = strconv.ParseFloat(m[2], 64)
		return info
	}

	// Optional volume number.
	if m := reVol.FindStringSubmatch(baseName); m != nil {
		info.VolumeNumber, _ = strconv.Atoi(m[1])
	}

	// Explicit chapter number.
	if m := reCh.FindStringSubmatch(baseName); m != nil {
		info.ChapterNumber, _ = strconv.ParseFloat(m[1], 64)
		return info
	}

	// Volume-only file treated as a standalone volume.
	if info.VolumeNumber != 0 {
		info.ChapterNumber = float64(info.VolumeNumber)
		info.StandaloneVolume = true
		return info
	}

	// Fall back: number before a parenthesis, then trailing number.
	if m := reNumBeforeParen.FindStringSubmatch(baseName); m != nil {
		info.ChapterNumber, _ = strconv.ParseFloat(m[1], 64)
		return info
	}
	if m := reTrailingNum.FindStringSubmatch(baseName); m != nil {
		info.ChapterNumber, _ = strconv.ParseFloat(m[1], 64)
	}

	return info
}
