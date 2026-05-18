package main

import (
	"log"
	"os"
	"scanner/internal/handlers"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/logger"
)

func getPort() string {
	port := os.Getenv("PORT")
	if port == "" {
		port = "4321"
	}
	return ":" + port
}

func main() {
	app := fiber.New()

	app.Use(func(c fiber.Ctx) error {
		c.Set("Content-Type", "application/json")
		return c.Next()
	})
	app.Use(logger.New(logger.Config{
		Format:     "[${time}] ${status} - ${method} ${path} (${latency}) - ${ip}\n",
		TimeFormat: "2006-01-02 15:04:05",
	}))

	api := app.Group("/api")

	api.Post("/scans", handlers.StartScan)

	log.Println("Server starting on " + getPort())
	log.Fatal(app.Listen(getPort()))
}
