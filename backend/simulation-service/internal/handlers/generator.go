package handlers

// generator.go — VIGILANT Simulation Service Payload Generator
//
// Architecture:
//   1. Base Orchestration Contract   — mandatory fields for the Risk Orchestrator Fan-Out.
//   2. Dynamic ML Profiles (cc/ieee) — feature list read once at startup from *_features.json.
//   3. Cold-Start Profile            — 24-field vigilant_ecommerce with correlated fraud scenarios.
//   4. Targeted Attack Mode          — pins identity, loops amount/timestamp for velocity pressure.

import (
	"encoding/json"
	"fmt"
	"log"
	"math"
	randv2 "math/rand/v2"
	"os"
	"path/filepath"
	"time"

	"github.com/google/uuid"
)

// ── Startup-loaded feature contracts ─────────────────────────────────────────

var (
	ieeeFeatures []string
	ccFeatures   []string
)

// Static identity pools — pre-allocated at startup, never mutated after init.
// Each index ties user → device → IP for consistent identity simulation.
const poolSize = 100

var (
	userPool   [poolSize]string
	devicePool [poolSize]string
	ipPool     [poolSize]string
)

// FeaturesConfig is the schema for the *_features.json contract files.
type FeaturesConfig struct {
	ExpectedFeatures []string `json:"expected_features"`
}

func init() {
	// Build stable, correlated identity pools.
	// user[i] always maps to device[i] and ip[i].
	for i := 0; i < poolSize; i++ {
		userPool[i] = fmt.Sprintf("sim-user-%s", uuid.New().String()[:8])
		devicePool[i] = fmt.Sprintf("device-%04d", i)
		ipPool[i] = fmt.Sprintf("10.%d.%d.%d", i/64, (i/8)%8, i%8)
	}
	loadFeatures()
}

func loadFeatures() {
	modelsDir := os.Getenv("MODELS_DIR")
	if modelsDir == "" {
		modelsDir = "../../mock_s3_bucket/models"
		if _, err := os.Stat(modelsDir); os.IsNotExist(err) {
			modelsDir = "../../../mock_s3_bucket/models"
			if _, err := os.Stat(modelsDir); os.IsNotExist(err) {
				modelsDir = "../../../../mock_s3_bucket/models"
			}
		}
	}

	loadContract := func(path string, target *[]string, label string) {
		data, err := os.ReadFile(path)
		if err != nil {
			log.Printf("Warning: failed to load %s features from %s: %v", label, path, err)
			return
		}
		var cfg FeaturesConfig
		if err := json.Unmarshal(data, &cfg); err != nil {
			log.Printf("Warning: failed to parse %s features: %v", label, err)
			return
		}
		*target = cfg.ExpectedFeatures
		log.Printf("Loaded %d %s features from contract", len(*target), label)
	}

	loadContract(filepath.Join(modelsDir, "ieee", "vigilantIEEE_features.json"), &ieeeFeatures, "IEEE")
	loadContract(filepath.Join(modelsDir, "cc", "vigilantCC_features.json"), &ccFeatures, "CC")
}

// ── RNG helpers (math/rand/v2 — automatically seeded, no global state) ────────

func rngFloat(min, max float64) float64 {
	return min + randv2.Float64()*(max-min)
}

func rngInt(min, max int) int {
	return min + randv2.IntN(max-min+1)
}

func rngBool(truePct float64) bool {
	return randv2.Float64() < truePct
}

func rngPick[T any](slice []T) T {
	return slice[randv2.IntN(len(slice))]
}

// ── Base Orchestration Contract ───────────────────────────────────────────────

// applyBaseContract populates the mandatory fields every downstream service
// (Risk Orchestrator fan-out, Kafka header router) requires.
// Returns the transaction amount so profile generators can reuse it.
func applyBaseContract(
	payload map[string]interface{},
	mode, targetUserID string,
	idx int,
) (amount float64) {
	var userID, deviceID, ipAddress string

	if mode == "targeted" && targetUserID != "" {
		// Targeted: pin identity, only vary amount and timestamp to maximise
		// Velocity Service sliding-window pressure.
		userID = targetUserID
		deviceID = "device-target-001"
		ipAddress = "192.168.1.100"
		amount = rngFloat(500.0, 5000.0) // aggressive amounts to trigger velocity block
	} else {
		// Random: correlated pool ensures natural velocity collisions across workers.
		poolIdx := idx % poolSize
		userID = userPool[poolIdx]
		deviceID = devicePool[poolIdx]
		ipAddress = ipPool[poolIdx]
		amount = rngFloat(10.0, 1000.0)
	}

	payload["transaction_id"] = "txn-" + uuid.New().String()
	payload["user_id"] = userID
	payload["device_id"] = deviceID
	payload["ip_address"] = ipAddress
	payload["timestamp_ms"] = time.Now().UnixMilli()
	payload["amount"] = amount
	payload["currency"] = "USD"

	return amount
}

// ── ML Profile: IEEE ──────────────────────────────────────────────────────────

func applyIEEEProfile(payload map[string]interface{}, amount float64, fraudInjection bool) {
	if fraudInjection {
		amount = rngFloat(10001.0, 20000.0)
		payload["P_emaildomain"] = "tempmail.org"
	}
	for _, f := range ieeeFeatures {
		switch f {
		case "TransactionAmt", "amount":
			payload[f] = amount
		default:
			// IEEE features are PCA-transformed; NormFloat64 with small scale is realistic.
			payload[f] = randv2.NormFloat64() * 2.0
		}
	}
}

// ── ML Profile: Credit Card ───────────────────────────────────────────────────

func applyCCProfile(payload map[string]interface{}, amount float64, fraudInjection bool) {
	if fraudInjection {
		amount = rngFloat(5001.0, 10000.0)
	}
	nowSec := float64(time.Now().Unix())
	timeVal := math.Mod(nowSec, 86400.0) // seconds since midnight
	sinT := math.Sin(2 * math.Pi * timeVal / 86400.0)
	cosT := math.Cos(2 * math.Pi * timeVal / 86400.0)
	amountLog := math.Log1p(amount)

	// Pre-compute latent vars used by interaction features.
	v14 := randv2.NormFloat64()
	v12 := randv2.NormFloat64()
	v10 := randv2.NormFloat64()
	v4 := randv2.NormFloat64()

	if fraudInjection {
		// Force extreme outliers (±25.0)
		outliers := []float64{-25.0, 25.0}
		v14 = outliers[randv2.IntN(2)]
		v12 = outliers[randv2.IntN(2)]
		v10 = outliers[randv2.IntN(2)]
	}

	for _, f := range ccFeatures {
		switch f {
		case "Amount":
			payload[f] = amount
		case "Time":
			payload[f] = nowSec
		case "Time_Sin":
			payload[f] = sinT
		case "Time_Cos":
			payload[f] = cosT
		case "Amount_Log1p":
			payload[f] = amountLog
		case "Amount_Cents":
			payload[f] = math.Round(amount*100) / 100
		case "Is_Psychological_Price":
			cents := amount - math.Floor(amount)
			if cents >= 0.95 || cents == 0.0 {
				payload[f] = 1
			} else {
				payload[f] = 0
			}
		case "V14":
			payload[f] = v14
		case "V12":
			payload[f] = v12
		case "V10":
			payload[f] = v10
		case "V4":
			payload[f] = v4
		case "V14_x_V12":
			payload[f] = v14 * v12
		case "V14_x_V10":
			payload[f] = v14 * v10
		case "V12_x_V10":
			payload[f] = v12 * v10
		case "V14_sq_plus_V12_sq":
			payload[f] = v14*v14 + v12*v12
		case "V4_x_V14":
			payload[f] = v4 * v14
		case "Proxy_Velocity_5m":
			payload[f] = rngFloat(0, 5)
		case "Mahalanobis_Distance":
			payload[f] = rngFloat(0, 10)
		case "iForest_Anomaly_Score":
			payload[f] = rngFloat(-0.5, 0.5)
		case "AE_Reconstruction_Error":
			payload[f] = rngFloat(0, 1)
		default:
			payload[f] = randv2.NormFloat64()
		}
	}
}

// ── Cold-Start Profile: vigilant_ecommerce ────────────────────────────────────

// Scenario weights: 80% Safe, 15% Suspicious, 5% Fraud.
const (
	scenarioSafe       = 0
	scenarioSuspicious = 1
	scenarioFraud      = 2
)

func pickScenario() int {
	r := randv2.Float64()
	switch {
	case r < 0.80:
		return scenarioSafe
	case r < 0.95:
		return scenarioSuspicious
	default:
		return scenarioFraud
	}
}

var (
	mcCodes        = []string{"5411", "5912", "5732", "5045", "5999", "4814", "7372", "5944", "5661", "5621"}
	emailDomains   = []string{"gmail.com", "yahoo.com", "outlook.com", "protonmail.com", "icloud.com"}
	deviceTypes    = []string{"desktop", "mobile", "tablet"}
	browserLangs   = []string{"en-US", "en-GB", "fr-FR", "de-DE", "zh-CN", "ru-RU", "es-ES"}
	paymentMethods = []string{"CREDIT_CARD", "DEBIT_CARD", "PAYPAL", "APPLE_PAY", "GOOGLE_PAY"}
	fraudCountries = []string{"RU", "CN", "NG", "UA", "BR", "PK"}
)

func applyEcommerceProfile(payload map[string]interface{}, baseAmount float64, mode string, fraudInjection bool) {
	scenario := pickScenario()

	var txAmount float64
	var accountAgeDays, failedLogins, cartItems, sessionMs int
	var shippingMatch, vpnDetected, isGuest bool
	var distanceKm float64

	if fraudInjection {
		scenario = scenarioFraud
	}

	switch scenario {
	case scenarioFraud:
		txAmount = rngFloat(500.0, 5000.0)
		if fraudInjection {
			txAmount = rngFloat(50001.0, 100000.0)
		}
		accountAgeDays = rngInt(0, 2)
		shippingMatch = false
		vpnDetected = true
		failedLogins = rngInt(4, 10)
		isGuest = true
		distanceKm = rngFloat(1000.0, 15000.0)
		cartItems = rngInt(1, 3)
		sessionMs = rngInt(500, 5000) // bot-like: very short
	case scenarioSuspicious:
		txAmount = rngFloat(150.0, 500.0)
		accountAgeDays = rngInt(3, 60)
		shippingMatch = rngBool(0.4)
		vpnDetected = rngBool(0.5)
		failedLogins = rngInt(1, 3)
		isGuest = rngBool(0.5)
		distanceKm = rngFloat(200.0, 1000.0)
		cartItems = rngInt(2, 8)
		sessionMs = rngInt(10000, 60000)
	default: // scenarioSafe
		txAmount = rngFloat(10.0, 150.0)
		accountAgeDays = rngInt(300, 3000)
		shippingMatch = true
		vpnDetected = false
		failedLogins = 0
		isGuest = rngBool(0.1)
		distanceKm = rngFloat(0.0, 50.0)
		cartItems = rngInt(1, 15)
		sessionMs = rngInt(60000, 900000)
	}

	// Targeted attack mode always forces fraud-pattern features
	// to aggressively pressure the Velocity Service.
	if mode == "targeted" {
		txAmount = rngFloat(500.0, 5000.0)
		accountAgeDays = rngInt(0, 1)
		shippingMatch = false
		vpnDetected = true
		failedLogins = rngInt(5, 10)
		isGuest = true
		distanceKm = rngFloat(2000.0, 15000.0)
		scenario = scenarioFraud
	}

	// Shipping country correlation: mismatch → random high-risk country.
	billingCountry := "US"
	shippingCountry := "US"
	if !shippingMatch {
		shippingCountry = rngPick(fraudCountries)
	}

	// Override base contract amount with scenario-correlated value.
	payload["amount"] = txAmount
	payload["transaction_amount"] = txAmount

	// Merchant
	payload["merchant_category_code"] = rngPick(mcCodes)

	// Geography
	payload["billing_country"] = billingCountry
	payload["shipping_country"] = shippingCountry
	payload["shipping_address_match"] = shippingMatch
	payload["distance_from_home_km"] = math.Round(distanceKm*10) / 10

	// Account signals
	payload["account_age_days"] = accountAgeDays
	payload["failed_logins_24h"] = failedLogins
	payload["is_guest_checkout"] = isGuest
	payload["is_new_account"] = accountAgeDays < 7

	// Network / device
	payload["vpn_or_proxy_detected"] = vpnDetected
	payload["device_type"] = rngPick(deviceTypes)
	payload["browser_language"] = rngPick(browserLangs)

	// Session / cart
	payload["session_time_ms"] = sessionMs
	payload["cart_item_count"] = cartItems
	payload["cart_total_items_value"] = math.Round(txAmount*rngFloat(0.9, 1.5)*100) / 100

	// Payment
	payload["payment_method_type"] = rngPick(paymentMethods)
	payload["card_bin"] = fmt.Sprintf("%06d", rngInt(400000, 499999))

	// Identity
	payload["email_domain"] = rngPick(emailDomains)

	// Scenario label for future ML training (not consumed by inference).
	labels := []string{"safe", "suspicious", "fraud"}
	payload["_sim_scenario"] = labels[scenario]
}

// ── Public entrypoint ─────────────────────────────────────────────────────────

// GeneratePayload builds a Strict Payload Union that satisfies both the
// Risk Orchestrator base contract AND the per-tenant ML feature contract.
// It is safe to call concurrently from many goroutines (no shared state is mutated).
func GeneratePayload(profile, mode, targetUserID string, idx int) map[string]interface{} {
	payload := make(map[string]interface{}, 64)

	// 1. Apply base orchestration contract (mandatory for ALL profiles).
	amount := applyBaseContract(payload, mode, targetUserID, idx)

	// 2. Roll for Probabilistic Fraud Injection (5% chance)
	fraudInjection := rngBool(0.05)
	if fraudInjection {
		payload["_sim_injected_fraud"] = true
	}

	// 3. Merge profile-specific ML features on top.
	switch profile {
	case "ieee":
		applyIEEEProfile(payload, amount, fraudInjection)
	case "cc":
		applyCCProfile(payload, amount, fraudInjection)
	case "vigilant_ecommerce":
		applyEcommerceProfile(payload, amount, mode, fraudInjection)
	default:
		payload["unknown_profile"] = true
	}

	return payload
}
