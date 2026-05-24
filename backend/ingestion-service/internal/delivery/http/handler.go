package http

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/vigilant/ingestion-service/internal/domain"
	"github.com/vigilant/ingestion-service/internal/usecase"
)

type EventProducer interface {
	ProduceEvent(ctx context.Context, event *domain.TransactionEvent) error
}

// Handler handles HTTP requests for ingestion
type Handler struct {
	producer EventProducer
	usecase  *usecase.IngestionUsecase
}

// NewHandler initializes a new HTTP handler
func NewHandler(producer EventProducer, uc *usecase.IngestionUsecase) *Handler {
	return &Handler{
		producer: producer,
		usecase:  uc,
	}
}

// RegisterRoutes attaches the routes to the router
func (h *Handler) RegisterRoutes(r chi.Router) {
	r.Post("/api/v1/ingest", h.HandleIngest)
}

// HandleIngest receives the raw JSON payload, identifies the tenant, and produces to Kafka
func (h *Handler) HandleIngest(w http.ResponseWriter, r *http.Request) {
	// Parse raw JSON into a map for fast sniffing without heavy reflection
	var payload map[string]interface{}
	decoder := json.NewDecoder(r.Body)
	// Optionally use decoder.UseNumber() if exact float precision matters, but standard is fine
	if err := decoder.Decode(&payload); err != nil {
		http.Error(w, `{"error":"invalid json format"}`, http.StatusBadRequest)
		return
	}

	// Extract explicit Tenant ID from header if provided (Trust the contract)
	explicitTenantID := domain.TenantID(r.Header.Get("X-Tenant-Id"))
	
	// Sniff schema (as fallback if header missing) and wrap into event envelope
	event := h.usecase.ProcessRawPayload(payload, explicitTenantID)

	// Produce to Kafka
	// Since WriteMessages is blocking under the hood but batches concurrently,
	// this guarantees delivery before returning 202, ensuring zero data loss.
	if err := h.producer.ProduceEvent(r.Context(), event); err != nil {
		http.Error(w, `{"error":"failed to ingest transaction"}`, http.StatusServiceUnavailable)
		return
	}

	// Return 202 Accepted with the generated transaction ID
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusAccepted)
	
	response := map[string]string{
		"transaction_id": event.TransactionID,
		"status":         "accepted",
	}
	json.NewEncoder(w).Encode(response)
}
