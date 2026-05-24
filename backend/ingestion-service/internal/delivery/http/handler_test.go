package http_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/go-chi/chi/v5"
	"github.com/stretchr/testify/assert"
	"github.com/vigilant/ingestion-service/internal/domain"
	deliveryHttp "github.com/vigilant/ingestion-service/internal/delivery/http"
	"github.com/vigilant/ingestion-service/internal/usecase"
)

type mockProducer struct {
	produceFunc func(ctx context.Context, event *domain.TransactionEvent) error
}

func (m *mockProducer) ProduceEvent(ctx context.Context, event *domain.TransactionEvent) error {
	return m.produceFunc(ctx, event)
}

func TestIngestionHandler_Comprehensive(t *testing.T) {
	uc := usecase.NewIngestionUsecase()

	tests := []struct {
		name           string
		reqBody        string
		tenantHeader   string
		setupMock      func() *mockProducer
		expectedStatus int
		verifyResponse func(t *testing.T, body string)
	}{
		{
			name:    "Invalid JSON",
			reqBody: "{invalid-json",
			setupMock: func() *mockProducer {
				return &mockProducer{}
			},
			expectedStatus: http.StatusBadRequest,
			verifyResponse: func(t *testing.T, body string) {
				assert.Contains(t, body, "invalid json format")
			},
		},
		{
			name:    "Kafka publish error",
			reqBody: `{"user_id":"user1"}`,
			setupMock: func() *mockProducer {
				return &mockProducer{
					produceFunc: func(ctx context.Context, event *domain.TransactionEvent) error {
						return errors.New("kafka down")
					},
				}
			},
			expectedStatus: http.StatusServiceUnavailable,
			verifyResponse: func(t *testing.T, body string) {
				assert.Contains(t, body, "failed to ingest transaction")
			},
		},
		{
			name:         "Success pathway - explicit tenant header",
			reqBody:      `{"user_id":"user1"}`,
			tenantHeader: "vigilant_ecommerce",
			setupMock: func() *mockProducer {
				return &mockProducer{
					produceFunc: func(ctx context.Context, event *domain.TransactionEvent) error {
						assert.Equal(t, domain.TenantVigilantEcommerce, event.TenantID)
						return nil
					},
				}
			},
			expectedStatus: http.StatusAccepted,
			verifyResponse: func(t *testing.T, body string) {
				var resp map[string]string
				err := json.Unmarshal([]byte(body), &resp)
				assert.NoError(t, err)
				assert.NotEmpty(t, resp["transaction_id"])
				assert.Equal(t, "accepted", resp["status"])
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			prod := tt.setupMock()
			handler := deliveryHttp.NewHandler(prod, uc)

			router := chi.NewRouter()
			handler.RegisterRoutes(router)

			req := httptest.NewRequest("POST", "/api/v1/ingest", bytes.NewBufferString(tt.reqBody))
			if tt.tenantHeader != "" {
				req.Header.Set("X-Tenant-Id", tt.tenantHeader)
			}
			rr := httptest.NewRecorder()

			router.ServeHTTP(rr, req)

			assert.Equal(t, tt.expectedStatus, rr.Code)
			tt.verifyResponse(t, rr.Body.String())
		})
	}
}
