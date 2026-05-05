package handlers

import (
	"encoding/json"
	"fmt"
	"log"
	"math/rand"
	"os"
	"path/filepath"
	"time"

	"github.com/google/uuid"
)

var (
	ieeeFeatures []string
	ccFeatures   []string
	ipPool       []string
	userPool     []string
)

type FeaturesConfig struct {
	ExpectedFeatures []string `json:"expected_features"`
}

func init() {
	rand.Seed(time.Now().UnixNano())

	// Initialize pools for natural collisions
	for i := 0; i < 100; i++ {
		ipPool = append(ipPool, fmt.Sprintf("%d.%d.%d.%d", rand.Intn(256), rand.Intn(256), rand.Intn(256), rand.Intn(256)))
		userPool = append(userPool, fmt.Sprintf("sim-user-%s", uuid.New().String()[:8]))
	}

	loadFeatures()
}

func loadFeatures() {
	modelsDir := os.Getenv("MODELS_DIR")
	if modelsDir == "" {
		// Fallback for local development (assuming running from backend/simulation-service)
		modelsDir = "../../mock_s3_bucket/models"
		if _, err := os.Stat(modelsDir); os.IsNotExist(err) {
			modelsDir = "../../../mock_s3_bucket/models"
		}
	}

	// Load IEEE features
	ieeePath := filepath.Join(modelsDir, "ieee", "vigilantIEEE_features.json")
	if data, err := os.ReadFile(ieeePath); err == nil {
		var config FeaturesConfig
		if err := json.Unmarshal(data, &config); err == nil {
			ieeeFeatures = config.ExpectedFeatures
			log.Printf("Successfully loaded %d IEEE features", len(ieeeFeatures))
		}
	} else {
		log.Printf("Warning: Failed to load IEEE features from %s: %v", ieeePath, err)
	}

	// Load CC features
	ccPath := filepath.Join(modelsDir, "cc", "vigilantCC_features.json")
	if data, err := os.ReadFile(ccPath); err == nil {
		var config FeaturesConfig
		if err := json.Unmarshal(data, &config); err == nil {
			ccFeatures = config.ExpectedFeatures
			log.Printf("Successfully loaded %d CC features", len(ccFeatures))
		}
	} else {
		log.Printf("Warning: Failed to load CC features from %s: %v", ccPath, err)
	}
}

func GeneratePayload(profile string, mode string, targetUserID string, jobIdx int) map[string]interface{} {
	payload := make(map[string]interface{})

	// Shared identifying attributes
	var userID, ipAddress, deviceID string

	if mode == "targeted" && targetUserID != "" {
		userID = targetUserID
		// Hardcode IP and Device ID based on targetUserID to simulate sliding window attacks from the same source
		ipAddress = "192.168.1.100"
		deviceID = "device-target-001"
	} else {
		// Random mode: pull from pool to guarantee occasional collisions (velocity hits)
		userID = userPool[rand.Intn(len(userPool))]
		ipAddress = ipPool[rand.Intn(len(ipPool))]
		deviceID = fmt.Sprintf("device-%d", rand.Intn(500))
	}

	// Base transaction fields
	payload["transaction_id"] = fmt.Sprintf("txn-%s", uuid.New().String())
	payload["user_id"] = userID
	payload["ip_address"] = ipAddress
	payload["device_id"] = deviceID
	payload["timestamp_ms"] = time.Now().UnixMilli()

	// Vary amount to simulate sliding window accumulation
	baseAmount := 10.0 + rand.Float64()*990.0
	payload["amount"] = baseAmount

	// Append profile-specific fields
	switch profile {
	case "ieee":
		for _, f := range ieeeFeatures {
			if f == "TransactionAmt" || f == "amount" {
				payload[f] = baseAmount
			} else {
				// Generate random floats. For a truly robust generator, categorical vs numerical
				// would be parsed, but floats satisfy the ML generic input safely.
				payload[f] = rand.Float64() * 100.0
			}
		}
	case "cc":
		for _, f := range ccFeatures {
			if f == "Amount" || f == "amount" {
				payload[f] = baseAmount
			} else if f == "Time" {
				payload[f] = float64(time.Now().Unix())
			} else {
				// Standard scaler normalized features (V1-V28) usually revolve around 0
				payload[f] = rand.NormFloat64()
			}
		}
	case "vigilant_ecommerce":
		// Cold Start Tenant
		payload["transaction_amount"] = baseAmount
		payload["currency"] = "USD"
		payload["merchant_category_code"] = fmt.Sprintf("%d", 5000+rand.Intn(1000))
		payload["billing_country"] = "US"
		payload["shipping_country"] = "US"
		payload["email_domain"] = "example.com"
		payload["account_age_days"] = rand.Intn(365)
		payload["is_guest_checkout"] = rand.Intn(2) == 1
		payload["payment_method"] = "CREDIT_CARD"
		payload["card_bin"] = "411111"
		payload["browser_fingerprint"] = fmt.Sprintf("bfp-%s", uuid.New().String()[:8])
	default:
		// Default random noise
		payload["unknown_profile"] = true
	}

	return payload
}
