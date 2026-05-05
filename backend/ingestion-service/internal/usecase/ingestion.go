package usecase

import (
	"time"

	"github.com/google/uuid"
	"github.com/vigilant/ingestion-service/internal/domain"
)

// IngestionUsecase encapsulates the business logic for incoming transactions
type IngestionUsecase struct{}

func NewIngestionUsecase() *IngestionUsecase {
	return &IngestionUsecase{}
}

// SniffSchema inspects the raw payload map to determine the TenantID
func (u *IngestionUsecase) SniffSchema(payload map[string]interface{}) domain.TenantID {
	// If payload contains V1 and Amount but no email: tenant_id = cc
	_, hasV1 := payload["V1"]
	_, hasAmount := payload["Amount"]
	_, hasEmail := payload["email"]

	if hasV1 && hasAmount && !hasEmail {
		return domain.TenantCC
	}

	// If payload contains P_emaildomain and TransactionAmt: tenant_id = ieee
	_, hasPEmailDomain := payload["P_emaildomain"]
	_, hasTransactionAmt := payload["TransactionAmt"]

	if hasPEmailDomain && hasTransactionAmt {
		return domain.TenantIEEE
	}

	// Otherwise, default to: tenant_id = vigilant_ecommerce
	return domain.TenantVigilantEcommerce
}

// ProcessRawPayload takes a fast JSON unmarshaled map, sniffs the schema, generates an ID, and wraps it.
func (u *IngestionUsecase) ProcessRawPayload(payload map[string]interface{}) *domain.TransactionEvent {
	tenantID := u.SniffSchema(payload)

	// Ensure the payload has some internal transaction ID if not provided, though the wrapper has it.
	transactionID := uuid.New().String()

	return &domain.TransactionEvent{
		TransactionID: transactionID,
		TenantID:      tenantID,
		Timestamp:     time.Now().UTC(),
		Payload:       payload,
	}
}
