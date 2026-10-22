package scanner

import (
	"regexp"
	"strconv"
	"strings"
)

// Keep these rules in sync with apps/server/src/services/scans/bookNameParser.ts.
const (
	numPattern      = `(\d+(?:\.\d+)?)`
	rangeEndPattern = `(?:\s*[-–~]\s*` + numPattern + `)?`
)

var (
	reStripExt       = regexp.MustCompile(`(?i)\.(zip|rar|cbz|cbr|cbt|tar)$`)
	reCombined       = regexp.MustCompile(`(?i)(?:v|vol|volume)\.?\s*(\d+)\D{0,3}(?:c|ch|chapter)\.?\s*` + numPattern + rangeEndPattern)
	reVol            = regexp.MustCompile(`(?i)(?:v|vol|volume)\.?\s*(\d+)`)
	reCh             = regexp.MustCompile(`(?i)(?:ch|chapter)\D*` + numPattern + rangeEndPattern)
	reNumBeforeParen = regexp.MustCompile(numPattern + `\s*\(`)
	reTrailingNum    = regexp.MustCompile(numPattern + `$`)
	reOneshot        = regexp.MustCompile(`(?i)\bone[\s_-]?shot\b`)
	reSpecial        = regexp.MustCompile(`(?i)\b(?:special|extras?|omake|bonus)\b`)
)

// BookInfo describes what a book file or folder contains. Nil numbers are unknown.
type BookInfo struct {
	Kind         string
	VolumeNumber *float64
	ChapterStart *float64
	ChapterEnd   *float64
}

// ParseBookFileName works out what a book file or folder contains from its name.
func ParseBookFileName(name string) BookInfo {
	baseName := strings.TrimSpace(reStripExt.ReplaceAllString(name, ""))

	if m := reCombined.FindStringSubmatch(baseName); m != nil {
		return chapterInfo(parseVolume(m[1]), m[2], m[3])
	}

	var volume *float64
	if m := reVol.FindStringSubmatch(baseName); m != nil {
		volume = parseVolume(m[1])
	}

	if m := reCh.FindStringSubmatch(baseName); m != nil {
		return chapterInfo(volume, m[1], m[2])
	}

	if volume != nil {
		kind := "volume"
		if reSpecial.MatchString(baseName) {
			kind = "special"
		}
		return BookInfo{Kind: kind, VolumeNumber: volume}
	}

	if reOneshot.MatchString(baseName) {
		return BookInfo{Kind: "oneshot"}
	}
	if reSpecial.MatchString(baseName) {
		return BookInfo{Kind: "special"}
	}

	if m := reNumBeforeParen.FindStringSubmatch(baseName); m != nil {
		return chapterInfo(nil, m[1], "")
	}
	if m := reTrailingNum.FindStringSubmatch(baseName); m != nil {
		return chapterInfo(nil, m[1], "")
	}

	return BookInfo{Kind: "special"}
}

func parseVolume(s string) *float64 {
	v, err := strconv.Atoi(s)
	if err != nil {
		return nil
	}
	f := float64(v)
	return &f
}

func chapterInfo(volume *float64, start, end string) BookInfo {
	chapterStart, _ := strconv.ParseFloat(start, 64)
	chapterEnd := chapterStart
	if parsedEnd, err := strconv.ParseFloat(end, 64); err == nil && parsedEnd > chapterStart {
		chapterEnd = parsedEnd
	}
	return BookInfo{Kind: "chapter", VolumeNumber: volume, ChapterStart: &chapterStart, ChapterEnd: &chapterEnd}
}
