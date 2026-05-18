package domain

import (
	"encoding/json"
	"time"
)

const (
	AggregateTypeRiskDecision = "RiskDecision"
	DefaultUserID             = "CUST-DEFAULT"
)

type RiskDecisionEvent struct {
	TransactionID string    `json:"transaction_id"`
	UserID        string    `json:"user_id"`
	DeviceID      string    `json:"device_id"`
	IPAddress     string    `json:"ip_address"`
	Decision      string    `json:"decision"`
	RiskScore     int       `json:"risk_score"`
	Timestamp     int64     `json:"timestamp"`
	ProcessedAt   time.Time
}

type GraphNode struct {
	ID    string `json:"id"`
	Label string `json:"label"`
	Group string `json:"group"`
}

type GraphLink struct {
	Source string `json:"source"`
	Target string `json:"target"`
	Label  string `json:"label"`
}

type GraphResponse struct {
	Nodes []GraphNode `json:"nodes"`
	Links []GraphLink `json:"links"`
}

type DebeziumEnvelope struct {
	After DebeziumAfter `json:"after"`
}

type DebeziumAfter struct {
	AggregateType string `json:"aggregate_type"`
	AggregateID   string `json:"aggregate_id"`
	Payload       string `json:"payload"`
}

type Payload struct {
	TransactionID string `json:"transaction_id"`
	UserID        string `json:"user_id"`
	Decision      string `json:"decision"`
	RiskScore     int    `json:"risk_score"`
	Timestamp     int64  `json:"timestamp"`
	DeviceID      string `json:"device_id,omitempty"`
	IPAddress     string `json:"ip_address,omitempty"`
}

func ParseRiskDecisionEvent(rawJSON []byte) (*RiskDecisionEvent, error) {
	var envelope DebeziumEnvelope
	if err := json.Unmarshal(rawJSON, &envelope); err != nil {
		return nil, err
	}

	if envelope.After.AggregateType != AggregateTypeRiskDecision {
		return nil, nil
	}

	var payload Payload
	if err := json.Unmarshal([]byte(envelope.After.Payload), &payload); err != nil {
		return nil, err
	}

	userID := payload.UserID
	if userID == "" {
		userID = DefaultUserID
	}

	return &RiskDecisionEvent{
		TransactionID: envelope.After.AggregateID,
		UserID:        userID,
		DeviceID:      payload.DeviceID,
		IPAddress:     payload.IPAddress,
		Decision:      payload.Decision,
		RiskScore:     payload.RiskScore,
		Timestamp:     payload.Timestamp,
		ProcessedAt:   time.Now().UTC(),
	}, nil
}
