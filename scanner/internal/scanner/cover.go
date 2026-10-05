package scanner

import (
	"fmt"
	"image"
	stdDraw "image/draw"
	"os"
	"path/filepath"

	"github.com/chai2010/webp"
	xdraw "golang.org/x/image/draw"
)

const (
	coverWidth   = 400
	coverHeight  = 600
	coverQuality = 80
)

func saveCover(img image.Image, destPath string) error {
	resized := resizeCover(img)

	if err := os.MkdirAll(filepath.Dir(destPath), 0755); err != nil {
		return fmt.Errorf("create cover dir: %w", err)
	}

	out, err := os.Create(destPath)
	if err != nil {
		return fmt.Errorf("create cover file: %w", err)
	}
	defer out.Close()

	if err := webp.Encode(out, resized, &webp.Options{Lossless: false, Quality: coverQuality}); err != nil {
		return fmt.Errorf("encode cover webp: %w", err)
	}

	return nil
}

func resizeCover(src image.Image) *image.RGBA {
	bounds := src.Bounds()
	srcW, srcH := bounds.Dx(), bounds.Dy()

	// Scale to fill coverWidth × coverHeight and crop the overflow from the centre,
	// matching sharp's fit: 'cover' used by the backend.
	scaleX := float64(coverWidth) / float64(srcW)
	scaleY := float64(coverHeight) / float64(srcH)
	scale := max(scaleX, scaleY)

	cropW := int(float64(coverWidth) / scale)
	cropH := int(float64(coverHeight) / scale)
	cropX := bounds.Min.X + (srcW-cropW)/2
	cropY := bounds.Min.Y + (srcH-cropH)/2
	srcRect := image.Rect(cropX, cropY, cropX+cropW, cropY+cropH)

	canvas := image.NewRGBA(image.Rect(0, 0, coverWidth, coverHeight))
	xdraw.BiLinear.Scale(canvas, canvas.Bounds(), src, srcRect, stdDraw.Src, nil)

	return canvas
}
