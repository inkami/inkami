package scanner

import "testing"

func num(f float64) *float64 { return &f }

// Keep this table in sync with apps/server/test/bookNameParser.test.ts.
func TestParseBookFileName(t *testing.T) {
	cases := []struct {
		input string
		want  BookInfo
	}{
		{"SSS-Class Revival Hunter 133 (2025) (Digital) (1r0n).cbz", BookInfo{Kind: "chapter", ChapterStart: num(133), ChapterEnd: num(133)}},
		{"Series Vol.2 Ch.5.cbz", BookInfo{Kind: "chapter", VolumeNumber: num(2), ChapterStart: num(5), ChapterEnd: num(5)}},
		{"Some Series chapter 12.5.rar", BookInfo{Kind: "chapter", ChapterStart: num(12.5), ChapterEnd: num(12.5)}},
		{"Title Vol 10.cbz", BookInfo{Kind: "volume", VolumeNumber: num(10)}},
		{"My Series - 005.cbz", BookInfo{Kind: "chapter", ChapterStart: num(5), ChapterEnd: num(5)}},
		{"NoNumbersHere.cbz", BookInfo{Kind: "special"}},
		{"Chainsaw Man - Ch012 - Bloody Good Chainsaw.cbz", BookInfo{Kind: "chapter", ChapterStart: num(12), ChapterEnd: num(12)}},
		{"Solo Leveling - Vol03 Ch21.cbz", BookInfo{Kind: "chapter", VolumeNumber: num(3), ChapterStart: num(21), ChapterEnd: num(21)}},
		{"Attack on Titan v01 c003.cbz", BookInfo{Kind: "chapter", VolumeNumber: num(1), ChapterStart: num(3), ChapterEnd: num(3)}},
		{"Jujutsu Kaisen 0001.cbz", BookInfo{Kind: "chapter", ChapterStart: num(1), ChapterEnd: num(1)}},
		{"Fullmetal Alchemist (2001) - Vol05 - Ch22 - Created Human.cbz", BookInfo{Kind: "chapter", VolumeNumber: num(5), ChapterStart: num(22), ChapterEnd: num(22)}},
		{"Berserk v03 c010-018.cbz", BookInfo{Kind: "chapter", VolumeNumber: num(3), ChapterStart: num(10), ChapterEnd: num(18)}},
		{"Berserk Ch. 10 - 18.cbz", BookInfo{Kind: "chapter", ChapterStart: num(10), ChapterEnd: num(18)}},
		{"Berserk Ch. 18 - 10.cbz", BookInfo{Kind: "chapter", ChapterStart: num(18), ChapterEnd: num(18)}},
		{"2.5 Dimensional Seduction v01 (2022) (Digital) (1r0n).cbz", BookInfo{Kind: "volume", VolumeNumber: num(1)}},
		{"Oshi no Ko - Oneshot.cbz", BookInfo{Kind: "oneshot"}},
		{"Oshi no Ko - Special Omake.zip", BookInfo{Kind: "special"}},
		{"Spy x Family Vol 3 Extra.cbz", BookInfo{Kind: "special", VolumeNumber: num(3)}},
	}

	for _, tc := range cases {
		t.Run(tc.input, func(t *testing.T) {
			got := ParseBookFileName(tc.input)
			if got.Kind != tc.want.Kind {
				t.Errorf("Kind: want %q, got %q", tc.want.Kind, got.Kind)
			}
			checkNum(t, "VolumeNumber", tc.want.VolumeNumber, got.VolumeNumber)
			checkNum(t, "ChapterStart", tc.want.ChapterStart, got.ChapterStart)
			checkNum(t, "ChapterEnd", tc.want.ChapterEnd, got.ChapterEnd)
		})
	}
}

func checkNum(t *testing.T, field string, want, got *float64) {
	t.Helper()
	switch {
	case want == nil && got != nil:
		t.Errorf("%s: want nil, got %v", field, *got)
	case want != nil && got == nil:
		t.Errorf("%s: want %v, got nil", field, *want)
	case want != nil && *want != *got:
		t.Errorf("%s: want %v, got %v", field, *want, *got)
	}
}
