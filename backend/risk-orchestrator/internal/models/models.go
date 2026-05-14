package models

import "time"

type RiskRequest struct {
	TransactionID string  `json:"transaction_id"`
	UserID        string  `json:"user_id"`
	Amount        float64 `json:"amount"`
	Currency      string  `json:"currency"`
	DeviceID      string  `json:"device_id"`
	IPAddress     string  `json:"ip_address"`
	Timestamp     int64   `json:"timestamp_ms"`
}

type FeatureRecord struct {
	UserID                   string  `json:"user_id"`
	TotalSpent30D            float64 `json:"total_spent_30d"`
	TransactionCount24H      int     `json:"transaction_count_24h"`
	AccountAgeDays           int     `json:"account_age_days"`
	HistoricalChargebackRate float64 `json:"historical_chargeback_rate"`
	IsNewProfile             bool    `json:"is_new_profile"`
}

type VelocityData struct {
	Allowed          bool    `json:"allowed"`
	TransactionCount int     `json:"transaction_count"`
	TotalSpend       float64 `json:"total_spend"`
	RemainingQuota   int     `json:"remaining_quota"`
}

type EnrichedPayload struct {
	TransactionID string        `json:"transaction_id"`
	UserID        string        `json:"user_id"`
	Amount        float64       `json:"amount"`
	Currency      string        `json:"currency"`
	DeviceID      string        `json:"device_id"`
	IPAddress     string        `json:"ip_address"`
	Features      FeatureRecord `json:"features"`
	Velocity      VelocityData  `json:"velocity"`
}

type RiskResponse struct {
	TransactionID  string              `json:"transaction_id"`
	Decision       string              `json:"decision"`
	RiskScore      int                 `json:"risk_score"`
	TriggeredRules []RuleTrigger       `json:"triggered_rules,omitempty"`
	EvaluatedAt    time.Time           `json:"evaluated_at"`
	Errors         []OrchestratorError `json:"errors,omitempty"`

	// Carry-forward context ("Fat Event" fields)
	UserID    string  `json:"user_id"`
	DeviceID  string  `json:"device_id"`
	IPAddress string  `json:"ip_address"`
	Amount    float64 `json:"amount"`
	Currency  string  `json:"currency"`
}

type OrchestratorError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

type RuleTrigger struct {
	RuleID   string `json:"rule_id"`
	RuleName string `json:"rule_name"`
	Severity string `json:"severity"`
	Reason   string `json:"reason"`
}

type ErrorResponse struct {
	Error   string `json:"error"`
	Code    string `json:"code,omitempty"`
	Details string `json:"details,omitempty"`
}

func SafeDefaultsFeature() FeatureRecord {
	return FeatureRecord{
		IsNewProfile:             true,
		TotalSpent30D:            0.0,
		TransactionCount24H:      0,
		AccountAgeDays:           0,
		HistoricalChargebackRate: 0.0,
	}
}

func SafeDefaultsVelocity() VelocityData {
	return VelocityData{
		Allowed:          true,
		TransactionCount: 0,
		TotalSpend:       0.0,
		RemainingQuota:   10,
	}
}
