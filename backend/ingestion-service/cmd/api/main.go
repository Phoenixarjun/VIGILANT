package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/joho/godotenv"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	
	deliveryHttp "github.com/vigilant/ingestion-service/internal/delivery/http"
	"github.com/vigilant/ingestion-service/internal/infrastructure/kafka"
	"github.com/vigilant/ingestion-service/internal/usecase"
)

func main() {
	// Attempt to load .env file (ignore if it doesn't exist)
	_ = godotenv.Load()

	// Configuration
	port := os.Getenv("PORT")
	if port == "" {
		port = "8087"
	}

	kafkaBrokers := os.Getenv("KAFKA_BROKERS")
	if kafkaBrokers == "" {
		kafkaBrokers = "localhost:9092"
	}
	
	kafkaTopic := os.Getenv("KAFKA_TOPIC")
	if kafkaTopic == "" {
		kafkaTopic = "transactions.raw"
	}

	// Initialize Infrastructure
	log.Printf("Connecting to Kafka brokers: %s on topic: %s", kafkaBrokers, kafkaTopic)
	producer := kafka.NewProducer(kafkaBrokers, kafkaTopic)
	defer producer.Close()

	// Initialize Usecase
	uc := usecase.NewIngestionUsecase()

	// Initialize Delivery
	handler := deliveryHttp.NewHandler(producer, uc)

	// Configure Router
	r := chi.NewRouter()
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(30 * time.Second))

	// Register Routes
	handler.RegisterRoutes(r)
	r.Handle("/metrics", promhttp.Handler())

	// Health Check
	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		// Verify Kafka connectivity
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		
		if err := producer.Ping(ctx); err != nil {
			http.Error(w, `{"status":"unhealthy","reason":"kafka unreachable"}`, http.StatusServiceUnavailable)
			return
		}
		
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"status":"healthy"}`))
	})

	// Server Setup
	srv := &http.Server{
		Addr:    ":" + port,
		Handler: r,
	}

	// Graceful Shutdown Channel
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)

	// Start Server
	go func() {
		log.Printf("Ingestion Service starting on port %s", port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("Server error: %v", err)
		}
	}()

	<-stop
	log.Println("Shutting down gracefully...")

	// Give active connections 10 seconds to finish
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		log.Fatalf("Server forced to shutdown: %v", err)
	}

	log.Println("Server exited")
}
