package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	_ "github.com/ClickHouse/clickhouse-go/v2"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"github.com/vigilant/analytics-service/internal/api/handlers"
	"github.com/vigilant/analytics-service/internal/infrastructure/clickhouse"
)

func healthHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	response := map[string]string{"status": "ok"}
	if err := json.NewEncoder(w).Encode(response); err != nil {
		log.Printf("Error writing health response: %v", err)
	}
}

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8108"
	}

	dsn := os.Getenv("CLICKHOUSE_URL")
	if dsn == "" {
		dsn = "clickhouse://default:clickhouse_pass@clickhouse:9000/default?debug=true"
	}
	if strings.HasPrefix(dsn, "tcp://") {
		dsn = "clickhouse://" + strings.TrimPrefix(dsn, "tcp://")
	}
	// Ensure database name path is defined
	if !strings.Contains(strings.Split(dsn, "?")[0], "/default") {
		parts := strings.Split(dsn, "?")
		hostPart := parts[0]
		paramPart := ""
		if len(parts) > 1 {
			paramPart = "?" + parts[1]
		}
		dsn = hostPart + "/default" + paramPart
	}

	var db *sql.DB
	var dbConnected bool

	db, err := sql.Open("clickhouse", dsn)
	if err != nil {
		log.Printf("⚠️ Warning: Failed to open ClickHouse connection pool: %v", err)
	} else {
		db.SetMaxOpenConns(20)
		db.SetMaxIdleConns(10)
		db.SetConnMaxLifetime(time.Hour)

		// Try pinging to verify if ClickHouse is alive
		pingCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		if err := db.PingContext(pingCtx); err != nil {
			log.Printf("⚠️ Warning: Failed to ping ClickHouse: %v. Database might be offline.", err)
			cancel()
		} else {
			cancel()
			log.Println("🔌 Connected to ClickHouse successfully.")
			dbConnected = true

			// Run database logical schema migrations and establish the CDC materialized view
			if err := clickhouse.InitSchema(db); err != nil {
				log.Printf("❌ Error executing ClickHouse database schema setup: %v", err)
			}
		}
	}

	// Instantiate our HTTP handler
	var analyticsHandler *handlers.AnalyticsHandler
	if dbConnected {
		analyticsHandler = handlers.NewAnalyticsHandler(db)
	} else {
		// Provide graceful offline fallback handler
		analyticsHandler = handlers.NewAnalyticsHandler(nil)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("/health", healthHandler)
	mux.Handle("/metrics", promhttp.Handler())

	// Register business analytics endpoints
	mux.HandleFunc("/api/v1/analytics/overview", analyticsHandler.GetPlatformOverview)
	mux.HandleFunc("/api/v1/analytics/trends", analyticsHandler.GetRiskTrends)

	log.Printf("Starting analytics-service on port %s...", port)
	if err := http.ListenAndServe(":"+port, mux); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}
