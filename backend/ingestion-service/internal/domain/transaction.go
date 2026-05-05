package domain

import (
	"time"
)

// TenantID represents the identified tenant of the incoming transaction
type TenantID string

const (
	TenantIEEE              TenantID = "ieee"
	TenantCC                TenantID = "cc"
	TenantVigilantEcommerce TenantID = "vigilant_ecommerce"
)

// TransactionEvent is the standard envelope for an ingested transaction
type TransactionEvent struct {
	TransactionID string                 `json:"transaction_id"`
	TenantID      TenantID               `json:"tenant_id"`
	Timestamp     time.Time              `json:"timestamp"`
	Payload       map[string]interface{} `json:"payload"`
}
