package api

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"strings"

	"github.com/prometheus/client_golang/prometheus/promhttp"
	"github.com/segmentio/kafka-go"
	"github.com/vigilant/risk-orchestrator/internal/infrastructure"
)

type OpsServer struct {
	dlqRepo   *infrastructure.DLQRepository
	kafkaProd *kafka.Writer
}

func NewOpsServer(dlqRepo *infrastructure.DLQRepository, kafkaBrokers []string, rawTopic string) *OpsServer {
	writer := &kafka.Writer{
		Addr:     kafka.TCP(kafkaBrokers...),
		Topic:    rawTopic,
		Balancer: &kafka.LeastBytes{},
	}
	return &OpsServer{
		dlqRepo:   dlqRepo,
		kafkaProd: writer,
	}
}

func (s *OpsServer) Start(addr string) error {
	mux := http.NewServeMux()
	mux.HandleFunc("/ops/dlq", s.handleDLQ)
	mux.HandleFunc("/ops/dlq/replay/", s.handleReplay)
	mux.Handle("/metrics", promhttp.Handler())

	handler := s.corsMiddleware(mux)

	slog.Info("starting ops http server", "addr", addr)
	return http.ListenAndServe(addr, handler)
}

func (s *OpsServer) handleDLQ(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	events, err := s.dlqRepo.GetPendingDLQEvents(r.Context())
	if err != nil {
		slog.Error("failed to get pending dlq events", "error", err)
		http.Error(w, "Internal server error", http.StatusInternalServerError)
		return
	}

	if events == nil {
		events = []infrastructure.DLQEvent{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(events)
}

func sniffTenantID(payload map[string]interface{}) string {
	if tenant, ok := payload["tenant_id"].(string); ok && tenant != "" {
		return tenant
	}
	// Sniff schema based on unique fields
	_, hasV1 := payload["V1"]
	_, hasAmount := payload["amount"]
	_, hasEmail := payload["email"]

	if hasV1 && hasAmount && !hasEmail {
		return "cc"
	}

	_, hasPEmailDomain := payload["P_emaildomain"]
	_, hasTransactionAmt := payload["TransactionAmt"]

	if hasPEmailDomain && hasTransactionAmt {
		return "ieee"
	}

	return "vigilant_ecommerce"
}

func (s *OpsServer) handleReplay(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	parts := strings.Split(r.URL.Path, "/")
	if len(parts) < 5 || parts[4] == "" {
		http.Error(w, "Missing event ID", http.StatusBadRequest)
		return
	}
	eventID := parts[4]

	ctx := r.Context()
	event, err := s.dlqRepo.GetDLQEventByID(ctx, eventID)
	if err != nil {
		slog.Error("failed to fetch event for replay", "error", err, "event_id", eventID)
		http.Error(w, "Internal server error", http.StatusInternalServerError)
		return
	}
	if event == nil || event.Status != "PENDING" {
		http.Error(w, "Event not found or already replayed", http.StatusNotFound)
		return
	}

	var headers []kafka.Header
	var payload map[string]interface{}
	if err := json.Unmarshal([]byte(event.RawPayload), &payload); err == nil {
		tenantID := sniffTenantID(payload)
		headers = append(headers, kafka.Header{
			Key:   "tenant_id",
			Value: []byte(tenantID),
		})
		if txID, ok := payload["transaction_id"].(string); ok && txID != "" {
			headers = append(headers, kafka.Header{
				Key:   "transaction_id",
				Value: []byte(txID),
			})
		}
	} else {
		// Fallback for raw/invalid payloads to bypass the pre-filter and get processed properly
		headers = append(headers, kafka.Header{
			Key:   "tenant_id",
			Value: []byte("vigilant_ecommerce"),
		})
	}

	msg := kafka.Message{
		Value:   []byte(event.RawPayload),
		Headers: headers,
	}

	if err := s.kafkaProd.WriteMessages(ctx, msg); err != nil {
		slog.Error("failed to publish to kafka during replay", "error", err, "event_id", eventID)
		http.Error(w, "Failed to publish message", http.StatusInternalServerError)
		return
	}

	if err := s.dlqRepo.MarkDLQEventReplayed(ctx, eventID); err != nil {
		slog.Error("failed to mark event as replayed", "error", err, "event_id", eventID)
		// We already published it, so it's technically a duplicate risk if replayed again.
	}

	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"status":"success"}`))
}

func (s *OpsServer) corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		
		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}
		
		next.ServeHTTP(w, r)
	})
}
