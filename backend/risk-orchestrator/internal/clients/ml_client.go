package clients

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"math"
	"net/http"
	"time"
)

type MLClient struct {
	client *http.Client
	url    string
}

type MLRequest struct {
	TenantID string                 `json:"tenant_id"`
	Features map[string]interface{} `json:"features"`
}

type MLResponse struct {
	Score     float64 `json:"score"`
	IsFraud   bool    `json:"is_fraud"`
	LatencyMs float64 `json:"latency_ms"`
}

func NewMLClient(url string) *MLClient {
	return &MLClient{
		client: &http.Client{},
		url:    url,
	}
}

func (c *MLClient) Score(ctx context.Context, tenantID string, rawPayload map[string]interface{}) (int, error) {
	// Pass the entire raw payload as the feature map.
	//
	// The payload is the Strict Payload Union: Base Contract fields merged with
	// profile-specific ML features. The downstream Python FastAPI service uses
	// .get() with typed defaults and will safely ignore any extra base-contract
	// fields it does not recognise.
	//
	// A previous version filtered out all string values here. That silently
	// dropped critical categorical features for vigilant_ecommerce payloads
	// (billing_country, device_type, browser_language, email_domain,
	// payment_method_type, merchant_category_code), corrupting the feature
	// vector sent to the inference service.
	mlReq := MLRequest{
		TenantID: tenantID,
		Features: rawPayload,
	}


	body, err := json.Marshal(mlReq)
	if err != nil {
		return 0, fmt.Errorf("failed to marshal ML request: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(ctx, "POST", c.url+"/v1/score", bytes.NewReader(body))
	if err != nil {
		return 0, fmt.Errorf("failed to create ML request: %w", err)
	}
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := c.client.Do(httpReq)
	if err != nil {
		return 0, fmt.Errorf("ML service request failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("ML service returned status %d", resp.StatusCode)
	}

	var mlResp MLResponse
	if err := json.NewDecoder(resp.Body).Decode(&mlResp); err != nil {
		return 0, fmt.Errorf("failed to decode ML response: %w", err)
	}

	return int(math.Round(mlResp.Score * 100)), nil
}

func (c *MLClient) ScoreWithFallback(ctx context.Context, tenantID string, rawPayload map[string]interface{}) int {
	mlCtx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
	defer cancel()

	score, err := c.Score(mlCtx, tenantID, rawPayload)
	if err != nil {
		slog.Error("ML inference failed, falling back to RiskScore=0", "error", err)
		return 0
	}
	return score
}
