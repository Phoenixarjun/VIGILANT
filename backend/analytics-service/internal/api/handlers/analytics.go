package handlers

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"time"
)

type AnalyticsHandler struct {
	db *sql.DB
}

func NewAnalyticsHandler(db *sql.DB) *AnalyticsHandler {
	return &AnalyticsHandler{db: db}
}

type PlatformOverview struct {
	TotalTransactions       int64   `json:"total_transactions"`
	TotalBlockedTransactions int64   `json:"total_blocked_transactions"`
	TotalFraudValueShielded  float64 `json:"total_fraud_value_shielded"`
}

type RiskTrend struct {
	Hour        string  `json:"hour"`
	Decision    string  `json:"decision"`
	Count       int64   `json:"count"`
	TotalAmount float64 `json:"total_amount"`
}

// GetPlatformOverview fetches aggregated platform metrics from ClickHouse
func (h *AnalyticsHandler) GetPlatformOverview(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if h.db == nil {
		log.Println("ClickHouse database connection is uninitialized")
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(map[string]string{"error": "Analytics database connection is currently unavailable"})
		return
	}

	query := `
		SELECT 
			count() AS total_transactions,
			sum(decision = 'BLOCK') AS total_blocked_transactions,
			coalesce(sumIf(amount, decision = 'BLOCK'), 0.0) AS total_fraud_shielded
		FROM analytics_transactions
	`

	var overview PlatformOverview
	err := h.db.QueryRow(query).Scan(
		&overview.TotalTransactions,
		&overview.TotalBlockedTransactions,
		&overview.TotalFraudValueShielded,
	)
	if err != nil {
		log.Printf("Error querying platform overview from ClickHouse: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to fetch platform metrics"})
		return
	}

	w.WriteHeader(http.StatusOK)
	if err := json.NewEncoder(w).Encode(overview); err != nil {
		log.Printf("Error encoding platform overview response: %v", err)
	}
}

// GetRiskTrends fetches time-series transaction aggregations from ClickHouse
func (h *AnalyticsHandler) GetRiskTrends(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if h.db == nil {
		log.Println("ClickHouse database connection is uninitialized")
		w.WriteHeader(http.StatusServiceUnavailable)
		json.NewEncoder(w).Encode(map[string]string{"error": "Analytics database connection is currently unavailable"})
		return
	}

	query := `
		SELECT 
			toStartOfHour(timestamp) AS hour,
			decision,
			count() AS count,
			coalesce(sum(amount), 0.0) AS total_amount
		FROM analytics_transactions
		GROUP BY hour, decision
		ORDER BY hour ASC, decision ASC
	`

	rows, err := h.db.Query(query)
	if err != nil {
		log.Printf("Error querying risk trends from ClickHouse: %v", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(map[string]string{"error": "Failed to fetch risk trends"})
		return
	}
	defer rows.Close()

	trends := make([]RiskTrend, 0)
	for rows.Next() {
		var trend RiskTrend
		var hourTime time.Time
		if err := rows.Scan(&hourTime, &trend.Decision, &trend.Count, &trend.TotalAmount); err != nil {
			log.Printf("Error scanning risk trend row: %v", err)
			continue
		}
		trend.Hour = hourTime.Format(time.RFC3339)
		trends = append(trends, trend)
	}

	if err := rows.Err(); err != nil {
		log.Printf("Error during risk trends rows iteration: %v", err)
	}

	w.WriteHeader(http.StatusOK)
	if err := json.NewEncoder(w).Encode(trends); err != nil {
		log.Printf("Error encoding risk trends response: %v", err)
	}
}
