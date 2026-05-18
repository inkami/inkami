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

	// Scale to fit within coverWidth × coverHeight, preserving aspect ratio.
	scaleX := float64(coverWidth) / float64(srcW)
	scaleY := float64(coverHeight) / float64(srcH)
	scale := scaleX
	if scaleY < scaleX {
		scale = scaleY
	}

	dstW := int(float64(srcW) * scale)
	dstH := int(float64(srcH) * scale)

	// Center on the canvas.
	offsetX := (coverWidth - dstW) / 2
	offsetY := (coverHeight - dstH) / 2

	canvas := image.NewRGBA(image.Rect(0, 0, coverWidth, coverHeight))

	dstRect := image.Rect(offsetX, offsetY, offsetX+dstW, offsetY+dstH)
	xdraw.BiLinear.Scale(canvas, dstRect, src, src.Bounds(), stdDraw.Over, nil)

	return canvas
}
