package handlers

import (
	"encoding/json"
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/vigilant/risk-orchestrator/internal/models"
	"github.com/vigilant/risk-orchestrator/internal/orchestrator"
)

type HttpHandler struct {
	orchestrator *orchestrator.Orchestrator
}

func NewHttpHandler(orch *orchestrator.Orchestrator) *HttpHandler {
	return &HttpHandler{orchestrator: orch}
}

func (h *HttpHandler) RegisterRoutes(r *chi.Mux) {
	r.Post("/api/v1/risk/evaluate", h.HandleEvaluate)
	r.Post("/api/v1/transactions", h.HandleEvaluate)
	r.Get("/health", h.HandleHealth)
}

func (h *HttpHandler) HandleEvaluate(w http.ResponseWriter, r *http.Request) {
	var req models.RiskRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		slog.Error("failed to decode request body", "error", err)
		w.WriteHeader(http.StatusBadRequest)
		json.NewEncoder(w).Encode(models.ErrorResponse{
			Error: "invalid request body",
			Code:  "INVALID_REQUEST",
		})
		return
	}

	if req.TransactionID == "" {
		req.TransactionID = generateTransactionID()
	}

	resp, err := h.orchestrator.Execute(r.Context(), &req)
	if err != nil {
		slog.Error("orchestrator execution failed", "error", err)
		w.WriteHeader(http.StatusInternalServerError)
		json.NewEncoder(w).Encode(models.ErrorResponse{
			Error:   "internal error",
			Code:    "INTERNAL_ERROR",
			Details: err.Error(),
		})
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	json.NewEncoder(w).Encode(resp)
}

func (h *HttpHandler) HandleHealth(w http.ResponseWriter, r *http.Request) {
	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"status":"healthy"}`))
}

func generateTransactionID() string {
	return ""
}
