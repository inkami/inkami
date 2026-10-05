package main

import (
	"log"
	"net"
	"os"
	"scanner/internal/handlers"

	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/logger"
)

func getAddr() string {
	host := os.Getenv("HOST")
	if host == "" {
		host = "127.0.0.1"
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "4321"
	}
	return net.JoinHostPort(host, port)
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

	api.Get("/health", handlers.Health)
	api.Post("/scans", handlers.StartScan)

	log.Println("Server starting on " + getAddr())
	log.Fatal(app.Listen(getAddr(), fiber.ListenConfig{DisableStartupMessage: true}))
}
