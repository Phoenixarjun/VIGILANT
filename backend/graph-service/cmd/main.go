package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"time"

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
		slog.Error("Error during shutdown", "error", err)
	}

	slog.Info("Graph service stopped")
}
