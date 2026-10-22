package handlers

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"log"
	"scanner/internal/models"
	"scanner/internal/scanner"
	"time"

	"github.com/gofiber/fiber/v3"
)

// heartbeatInterval is how often a comment is sent while no events happen
const heartbeatInterval = 15 * time.Second

type sseEvent struct {
	name string
	data any
}

// StartScan scans the library and streams the progress as server-sent events:
// "enumerated" and "progress" while scanning, then either "result" or "error".
// The scan is cancelled when the client disconnects.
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

	c.Set("Content-Type", "text/event-stream")
	c.Set("Cache-Control", "no-cache")

	// The stream writer runs after the handler returns, so it must not use c.
	return c.SendStreamWriter(func(w *bufio.Writer) {
		streamScan(w, startScanRequest)
	})
}

func streamScan(w *bufio.Writer, req models.StartScanRequest) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	events := make(chan sseEvent)
	send := func(name string, data any) {
		select {
		case events <- sseEvent{name: name, data: data}:
		case <-ctx.Done():
		}
	}

	go func() {
		defer close(events)

		scannedSeriesList, err := scanner.Scan(ctx, req.LibraryPath, req.CoversPath, req.ConcurrencyLimit, scanner.Reporter{
			OnEnumerated: func(totalSeries int) {
				send("enumerated", models.ScanEnumeratedEvent{TotalSeries: totalSeries})
			},
			OnSeriesScanned: func(scannedSeries, totalSeries, scannedBooks int) {
				send("progress", models.ScanProgressEvent{
					ScannedSeries: scannedSeries,
					TotalSeries:   totalSeries,
					ScannedBooks:  scannedBooks,
				})
			},
		})
		if err != nil {
			if ctx.Err() != nil {
				return
			}
			log.Println("Error scanning library:", err)
			send("error", models.APIError{Error: "Failed to scan library"})
			return
		}

		send("result", models.ScannedLibrary{Series: scannedSeriesList})
	}()

	heartbeat := time.NewTicker(heartbeatInterval)
	defer heartbeat.Stop()

	for {
		var err error
		select {
		case event, ok := <-events:
			if !ok {
				return
			}
			err = writeEvent(w, event)
		case <-heartbeat.C:
			err = writeComment(w, "ping")
		}

		if err != nil {
			log.Println("Scan client disconnected, cancelling scan:", err)
			return
		}
	}
}

func writeEvent(w *bufio.Writer, event sseEvent) error {
	data, err := json.Marshal(event.data)
	if err != nil {
		log.Printf("Error encoding %s event: %v", event.name, err)
		data, _ = json.Marshal(models.APIError{Error: "Failed to encode scan " + event.name})
		event.name = "error"
	}

	// Compact JSON contains no newlines, so it fits into a single data line.
	if _, err := fmt.Fprintf(w, "event: %s\ndata: %s\n\n", event.name, data); err != nil {
		return err
	}
	return w.Flush()
}

func writeComment(w *bufio.Writer, comment string) error {
	if _, err := fmt.Fprintf(w, ": %s\n\n", comment); err != nil {
		return err
	}
	return w.Flush()
}

func Health(c fiber.Ctx) error {
	return c.JSON(fiber.Map{"status": "ok"})
}
