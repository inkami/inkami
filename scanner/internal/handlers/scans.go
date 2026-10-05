package handlers

import (
	"log"
	"scanner/internal/models"
	"scanner/internal/scanner"

	"github.com/gofiber/fiber/v3"
)

func StartScan(c fiber.Ctx) error {
	var startScanRequest models.StartScanRequest

	if err := c.Bind().Body(&startScanRequest); err != nil {
		log.Println("Error decoding scan request:", err)
		return c.Status(fiber.StatusBadRequest).JSON(models.APIError{Error: "Failed to decode scan request"})
	}

	if err := startScanRequest.Validate(); err != nil {
		log.Println("Scan request validation error:", err)
		return c.Status(fiber.StatusBadRequest).JSON(models.APIError{Error: "Invalid scan request: " + err.Error()})
	}

	scannedMangas, err := scanner.Scan(
		startScanRequest.LibraryPath,
		startScanRequest.CoversPath,
		startScanRequest.ConcurrencyLimit,
	)
	if err != nil {
		log.Println("Error scanning library:", err)
		return c.Status(fiber.StatusInternalServerError).JSON(models.APIError{Error: "Failed to scan library"})
	}

	return c.JSON(models.ScannedLibrary{Mangas: scannedMangas})
}

func Health(c fiber.Ctx) error {
	return c.JSON(fiber.Map{"status": "ok"})
}
