package clients

import (
	"encoding/json"
	"testing"
)

func TestWrapPayload(t *testing.T) {
	tenantID := "tenant_123"
	rawPayload := map[string]interface{}{
		"transaction_id": "TX-001",
		"user_id":        "U-001",
		"amount":         99.99,
		"currency":       "USD",
	}

	mlReq := MLRequest{
		TenantID: tenantID,
		Features: rawPayload,
	}

	jsonBytes, err := json.Marshal(mlReq)
	if err != nil {
		t.Fatalf("failed to marshal: %v", err)
	}

	var result map[string]interface{}
	if err := json.Unmarshal(jsonBytes, &result); err != nil {
		t.Fatalf("failed to unmarshal: %v", err)
	}

	if result["tenant_id"] != tenantID {
		t.Errorf("expected tenant_id=%s, got %v", tenantID, result["tenant_id"])
	}

	features, ok := result["features"].(map[string]interface{})
	if !ok {
		t.Fatalf("features is not a map")
	}

	if features["transaction_id"] != "TX-001" {
		t.Errorf("expected transaction_id=TX-001, got %v", features["transaction_id"])
	}

	if features["amount"] != 99.99 {
		t.Errorf("expected amount=99.99, got %v", features["amount"])
	}
}
