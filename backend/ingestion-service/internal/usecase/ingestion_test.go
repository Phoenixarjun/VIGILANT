package usecase_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/vigilant/ingestion-service/internal/domain"
	"github.com/vigilant/ingestion-service/internal/usecase"
)

func TestSniffSchema(t *testing.T) {
	uc := usecase.NewIngestionUsecase()

	tests := []struct {
		name     string
		payload  map[string]interface{}
		expected domain.TenantID
	}{
		{
			name: "Detect CC Profile",
			payload: map[string]interface{}{
				"V1":     0.5,
				"amount": 100.0,
				"V2":     1.2,
			},
			expected: domain.TenantCC,
		},
		{
			name: "Detect CC Profile explicitly missing email but has V1/amount",
			payload: map[string]interface{}{
				"V1":        0.5,
				"amount":    100.0,
				"other_key": "val",
			},
			expected: domain.TenantCC,
		},
		{
			name: "Detect IEEE Profile",
			payload: map[string]interface{}{
				"P_emaildomain":  "gmail.com",
				"TransactionAmt": 25.5,
				"card1":          1234,
			},
			expected: domain.TenantIEEE,
		},
		{
			name: "Detect Vigilant Ecommerce Default (mixed)",
			payload: map[string]interface{}{
				"user_id":            "user-123",
				"transaction_amount": 500.0,
				"email":              "test@example.com",
				"V1":                 0.5,
				"amount":             100.0,
			},
			expected: domain.TenantVigilantEcommerce,
		},
		{
			name: "Detect Vigilant Ecommerce Default (empty)",
			payload: map[string]interface{}{},
			expected: domain.TenantVigilantEcommerce,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			actual := uc.SniffSchema(tt.payload)
			assert.Equal(t, tt.expected, actual)
		})
	}
}

func TestIngestionUsecase_ProcessRawPayload(t *testing.T) {
	uc := usecase.NewIngestionUsecase()
	
	// Test with explicit tenant ID
	event := uc.ProcessRawPayload(map[string]interface{}{"foo": "bar"}, domain.TenantIEEE)
	assert.NotEmpty(t, event.TransactionID)
	assert.Equal(t, domain.TenantIEEE, event.TenantID)
	assert.Equal(t, "bar", event.Payload["foo"])

	// Test without explicit tenant ID (sniffs CC)
	event2 := uc.ProcessRawPayload(map[string]interface{}{
		"V1":     0.5,
		"amount": 100.0,
	}, "")
	assert.Equal(t, domain.TenantCC, event2.TenantID)
}
