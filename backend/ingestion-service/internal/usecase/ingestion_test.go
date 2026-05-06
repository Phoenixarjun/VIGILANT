package usecase

import (
	"testing"

	"github.com/vigilant/ingestion-service/internal/domain"
)

func TestSniffSchema(t *testing.T) {
	uc := NewIngestionUsecase()

	tests := []struct {
		name     string
		payload  map[string]interface{}
		expected domain.TenantID
	}{
		{
			name: "Detect CC Profile",
			payload: map[string]interface{}{
				"V1":     0.5,
				"amount": 100.0, // lowercase — matches base contract from generator.go
				"V2":     1.2,
			},
			expected: domain.TenantCC,
		},
		{
			name: "Detect CC Profile explicitly missing email but has V1/amount",
			payload: map[string]interface{}{
				"V1":        0.5,
				"amount":    100.0, // lowercase — matches base contract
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
				"amount":             100.0, // lowercase base contract
				// Has email, so it's NOT CC. Doesn't have P_emaildomain, so NOT IEEE.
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
			if actual != tt.expected {
				t.Errorf("SniffSchema() = %v, expected %v", actual, tt.expected)
			}
		})
	}
}
