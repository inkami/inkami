package scanner

import (
	"math"
	"testing"
)

func TestParseNumbersFromChapterFileName(t *testing.T) {
	nan := math.NaN()

	cases := []struct {
		name           string
		input          string
		wantChapter    float64
		wantVolume     int
		wantStandalone bool
	}{
		{
			name:        "chapter before parentheses",
			input:       "SSS-Class Revival Hunter 133 (2025) (Digital) (1r0n).cbz",
			wantChapter: 133,
		},
		{
			name:        "combined volume and chapter",
			input:       "Series Vol.2 Ch.5.cbz",
			wantChapter: 5,
			wantVolume:  2,
		},
		{
			name:        "decimal chapter number",
			input:       "Some Manga chapter 12.5.rar",
			wantChapter: 12.5,
		},
		{
			name:           "standalone volume, no chapter",
			input:          "Title Vol 10.cbz",
			wantChapter:    10,
			wantVolume:     10,
			wantStandalone: true,
		},
		{
			name:        "trailing numeric token",
			input:       "My Manga - 005.cbz",
			wantChapter: 5,
		},
		{
			name:        "no numbers present",
			input:       "NoNumbersHere.cbz",
			wantChapter: nan,
		},
		{
			name:        "leading zeros in chapter (Chainsaw Man)",
			input:       "Chainsaw Man - Ch012 - Bloody Good Chainsaw.cbz",
			wantChapter: 12,
		},
		{
			name:        "volume and chapter (Solo Leveling)",
			input:       "Solo Leveling - Vol03 Ch21.cbz",
			wantChapter: 21,
			wantVolume:  3,
		},
		{
			name:        "v01 c003 format (Attack on Titan)",
			input:       "Attack on Titan v01 c003.cbz",
			wantChapter: 3,
			wantVolume:  1,
		},
		{
			name:        "padded trailing number (Jujutsu Kaisen)",
			input:       "Jujutsu Kaisen 0001.cbz",
			wantChapter: 1,
		},
		{
			name:        "year in parens with volume and chapter (Fullmetal Alchemist)",
			input:       "Fullmetal Alchemist (2001) - Vol05 - Ch22 - Created Human.cbz",
			wantChapter: 22,
			wantVolume:  5,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := ParseNumbersFromChapterFileName(tc.input)

			// Chapter number: handle NaN separately since NaN != NaN.
			if math.IsNaN(tc.wantChapter) {
				if !math.IsNaN(got.ChapterNumber) {
					t.Errorf("ChapterNumber: want NaN, got %v", got.ChapterNumber)
				}
			} else if got.ChapterNumber != tc.wantChapter {
				t.Errorf("ChapterNumber: want %v, got %v", tc.wantChapter, got.ChapterNumber)
			}

			if got.VolumeNumber != tc.wantVolume {
				t.Errorf("VolumeNumber: want %v, got %v", tc.wantVolume, got.VolumeNumber)
			}

			if got.StandaloneVolume != tc.wantStandalone {
				t.Errorf("StandaloneVolume: want %v, got %v", tc.wantStandalone, got.StandaloneVolume)
			}
		})
	}
}
