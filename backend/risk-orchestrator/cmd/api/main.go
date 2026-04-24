package main

import (
	"context"
	"database/sql"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	_ "github.com/lib/pq"
	"github.com/vigilant/risk-orchestrator/internal/clients"
	"github.com/vigilant/risk-orchestrator/internal/handlers"
	"github.com/vigilant/risk-orchestrator/internal/orchestrator"
	"github.com/vigilant/risk-orchestrator/internal/repository"
)

func main() {
	slog.Info("starting risk-orchestrator service")

	featureURL := getEnv("FEATURE_SERVICE_URL", "http://feature-service:8102")
	velocityAddr := getEnv("VELOCITY_SERVICE_ADDR", "velocity-service:50052")
	rulesAddr := getEnv("RULES_SERVICE_ADDR", "rules-service:50051")
	serverPort := getEnv("PORT", "8080")
	dbURL := getEnv("DB_URL", "")

	var db *sql.DB
	var outboxRepo *repository.OutboxRepository
	var err error

	if dbURL != "" {
		db, err = sql.Open("postgres", dbURL)
		if err != nil {
			slog.Error("failed to open database connection", "error", err)
			os.Exit(1)
		}
		if err = db.Ping(); err != nil {
			slog.Error("failed to ping database", "error", err)
			os.Exit(1)
		}
		if err = repository.InitOutboxSchema(context.Background(), db); err != nil {
			slog.Error("failed to initialize outbox schema", "error", err)
			os.Exit(1)
		}
		outboxRepo = repository.NewOutboxRepository(db)
		slog.Info("connected to postgres-orchestrator database")
	}

	featureClient := clients.NewFeatureClient(featureURL)
	defer featureClient.Close()

	velocityClient, err := clients.NewVelocityClient(velocityAddr)
	if err != nil {
		slog.Error("failed to create velocity client", "error", err)
		os.Exit(1)
	}
	defer velocityClient.Close()

	rulesClient, err := clients.NewRulesClient(rulesAddr)
	if err != nil {
		slog.Error("failed to create rules client", "error", err)
		os.Exit(1)
	}
	defer rulesClient.Close()

	orch := orchestrator.NewOrchestrator(featureClient, velocityClient, rulesClient, outboxRepo)

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)

	handler := handlers.NewHttpHandler(orch)
	handler.RegisterRoutes(r)

	server := &http.Server{
		Addr:         ":" + serverPort,
		Handler:      r,
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
		IdleTimeout:  120 * time.Second,
	}

	go func() {
		slog.Info("server listening", "port", serverPort)
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("server failed", "error", err)
			os.Exit(1)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	slog.Info("shutting down server")

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	if err := server.Shutdown(ctx); err != nil {
		slog.Error("server forced to shutdown", "error", err)
	}

	if db != nil {
		if err := db.Close(); err != nil {
			slog.Error("failed to close database connection", "error", err)
		}
	}

	slog.Info("server exited")
}

func getEnv(key, fallback string) string {
	if value, ok := os.LookupEnv(key); ok && value != "" {
		return value
	}
	return fallback
}
