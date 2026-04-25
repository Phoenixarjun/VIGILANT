package clients

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"time"
)

type FeatureClient struct {
	client *http.Client
	url    string
}

type FeatureRequest struct {
	UserID   string `json:"user_id"`
	DeviceID string `json:"device_id,omitempty"`
}

type FeatureResponse struct {
	UserID                   string  `json:"user_id"`
	TotalSpent30D            float64 `json:"total_spent_30d"`
	TransactionCount24H      int     `json:"transaction_count_24h"`
	AccountAgeDays           int     `json:"account_age_days"`
	HistoricalChargebackRate float64 `json:"historical_chargeback_rate"`
	IsNewProfile             bool    `json:"is_new_profile"`
}

func NewFeatureClient(url string) *FeatureClient {
	return &FeatureClient{
		client: &http.Client{
			Transport: &http.Transport{
				DialContext: (&net.Dialer{
					Timeout: 500 * time.Millisecond,
				}).DialContext,
			},
		},
		url: url,
	}
}

func (c *FeatureClient) EnrichFeatures(ctx context.Context, userID, deviceID string) (*FeatureResponse, error) {
	reqBody := FeatureRequest{
		UserID:   userID,
		DeviceID: deviceID,
	}

	body, err := json.Marshal(reqBody)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal request: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(ctx, "POST", c.url+"/api/v1/features/enrich", bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("failed to create request: %w", err)
	}

	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := c.client.Do(httpReq)
	if err != nil {
		return nil, fmt.Errorf("feature service request failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("feature service returned status %d", resp.StatusCode)
	}

	var featureResp FeatureResponse
	if err := json.NewDecoder(resp.Body).Decode(&featureResp); err != nil {
		return nil, fmt.Errorf("failed to decode response: %w", err)
	}

	return &featureResp, nil
}

func (c *FeatureClient) Close() error {
	return nil
}
