package main

import (
	"log"
	"net/http"
	"os"

	"github.com/vigilant/simulation-service/internal/handlers"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8082"
	}

	router := handlers.NewRouter()

	log.Printf("Simulation Service starting on port %s", port)
	if err := http.ListenAndServe(":"+port, router); err != nil {
		log.Fatalf("Server failed: %v", err)
	}
}
