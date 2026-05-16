package api

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"strings"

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

	msg := kafka.Message{
		Value: []byte(event.RawPayload),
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
