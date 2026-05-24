package main

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/prometheus/client_golang/prometheus/promhttp"
	"github.com/vigilant/graph-service/internal/config"
	"github.com/vigilant/graph-service/internal/consumer"
	"github.com/vigilant/graph-service/internal/graph"
)

func main() {
	slog.Info("Starting Graph Ingestion Service")

	cfg := config.Load()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	neo4jClient, err := graph.NewClient(ctx, graph.Config{
		URI:      cfg.Neo4j.URI,
		User:     cfg.Neo4j.User,
		Password: cfg.Neo4j.Password,
	})
	if err != nil {
		slog.Error("Failed to create Neo4j client", "error", err)
		os.Exit(1)
	}
	defer neo4jClient.Close()

	repo := graph.NewRepository(neo4jClient)

	// Start HTTP Server for Graph API
	mux := http.NewServeMux()
	mux.Handle("GET /metrics", promhttp.Handler())
	mux.HandleFunc("GET /api/v1/graph/user/{id}", func(w http.ResponseWriter, r *http.Request) {
		userID := r.PathValue("id")
		if userID == "" {
			http.Error(w, "Missing user ID", http.StatusBadRequest)
			return
		}

		graphData, err := repo.GetUserGraph(r.Context(), userID)
		if err != nil {
			slog.Error("Failed to fetch user graph", "error", err, "user_id", userID)
			http.Error(w, "Internal Server Error", http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(graphData)
	})

	// Add CORS middleware
	corsHandler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}

		mux.ServeHTTP(w, r)
	})

	srv := &http.Server{
		Addr:    ":" + cfg.Server.Port,
		Handler: corsHandler,
	}

	go func() {
		slog.Info("Graph REST API server starting", "port", cfg.Server.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("HTTP server failed", "error", err)
		}
	}()

	cons := consumer.NewConsumer(consumer.Config{
		Brokers:       cfg.Redpanda.Brokers,
		ConsumerGroup: cfg.Redpanda.ConsumerGroup,
		Topic:         cfg.Redpanda.Topic,
		Handler:       repo,
	})

	if err := cons.Start(ctx); err != nil {
		slog.Error("Consumer failed", "error", err)
		os.Exit(1)
	}

	slog.Info("Graph service started, waiting for events...")

	<-ctx.Done()
	slog.Info("Shutting down gracefully...")

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := cons.Stop(shutdownCtx); err != nil {
		slog.Error("Consumer shutdown error", "error", err)
	}

	if err := srv.Shutdown(shutdownCtx); err != nil {
		slog.Error("HTTP server shutdown error", "error", err)
	}

	slog.Info("Graph service stopped")
}
