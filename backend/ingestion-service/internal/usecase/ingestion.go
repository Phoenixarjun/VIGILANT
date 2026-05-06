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

// SniffSchema inspects the raw payload map to determine the TenantID.
// It matches against the Strict Payload Union keys emitted by generator.go.
// Priority: CC → IEEE → vigilant_ecommerce (default).
func (u *IngestionUsecase) SniffSchema(payload map[string]interface{}) domain.TenantID {
	// CC: payload contains "V1" (PCA-component, unique to the CC dataset) AND
	// the base-contract "amount" (lowercase). The generator emits the base
	// contract field as lowercase "amount" for all profiles.
	// NOTE: The old key "Amount" (capital-A) was the raw Kaggle column name and
	// is NOT present in the merged Strict Payload Union — it would always be false.
	_, hasV1 := payload["V1"]
	_, hasAmount := payload["amount"] // base contract — always lowercase
	_, hasEmail := payload["email"]

	if hasV1 && hasAmount && !hasEmail {
		return domain.TenantCC
	}

	// IEEE: payload contains "P_emaildomain" (graph-derived feature) and
	// "TransactionAmt" (IEEE feature-contract key, preserved by generator).
	_, hasPEmailDomain := payload["P_emaildomain"]
	_, hasTransactionAmt := payload["TransactionAmt"]

	if hasPEmailDomain && hasTransactionAmt {
		return domain.TenantIEEE
	}

	// Default: vigilant_ecommerce (cold-start tenant).
	return domain.TenantVigilantEcommerce
}

// ProcessRawPayload takes a fast JSON unmarshaled map, identifies the tenant (preferring explicit ID), and wraps it.
func (u *IngestionUsecase) ProcessRawPayload(payload map[string]interface{}, explicitTenantID domain.TenantID) *domain.TransactionEvent {
	tenantID := explicitTenantID
	if tenantID == "" {
		tenantID = u.SniffSchema(payload)
	}

	// Ensure the payload has some internal transaction ID if not provided
	transactionID := uuid.New().String()

	return &domain.TransactionEvent{
		TransactionID: transactionID,
		TenantID:      tenantID,
		Timestamp:     time.Now().UTC(),
		Payload:       payload,
	}
}
