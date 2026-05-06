package handlers

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	rand "math/rand/v2"
	"net/http"
	"sort"
	"sync"
	"time"

	"github.com/go-chi/chi/v5"
)

const (
	gatewayURL      = "http://api-gateway:8081"
	transactionsURL = gatewayURL + "/api/v1/transactions"
	maxWorkers      = 5000
)

type SimulateRequest struct {
	Mode         string `json:"mode"`
	Volume       int    `json:"volume"`
	Profile      string `json:"profile"`
	TargetUserID string `json:"target_user_id,omitempty"`
}

type SimulateResponse struct {
	TotalSuccess int    `json:"total_success"`
	TotalBlocked int    `json:"total_blocked"`
	P95Latency   string `json:"p95_latency"`
	P99Latency   string `json:"p99_latency"`
	TotalVolume  int    `json:"total_volume"`
}

type TransactionResult struct {
	Latency time.Duration
	Status  int
	Blocked bool
}

type SimWorker struct {
	id      int
	jobs    <-chan int
	results chan<- TransactionResult
	mode    string
	profile string
	userID  string
	client  *http.Client
}

func NewRouter() *chi.Mux {
	r := chi.NewRouter()
	r.Post("/api/v1/simulate", handleSimulate)
	return r
}

func handleSimulate(w http.ResponseWriter, r *http.Request) {
	var req SimulateRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, fmt.Sprintf("Invalid request body: %v", err), http.StatusBadRequest)
		return
	}

	if req.Volume <= 0 {
		http.Error(w, "Volume must be greater than 0", http.StatusBadRequest)
		return
	}

	if req.Profile == "" {
		req.Profile = "ieee" // Default fallback
	}

	if req.Mode == "targeted" && req.TargetUserID == "" {
		http.Error(w, "target_user_id is required for targeted mode", http.StatusBadRequest)
		return
	}

	userID := req.TargetUserID
	if req.Mode == "random" {
		userID = ""
	}

	response := runSimulation(req.Volume, req.Mode, req.Profile, userID)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(response)
}

func runSimulation(volume int, mode string, profile string, targetUserID string) *SimulateResponse {
	workerCount := maxWorkers
	if volume < workerCount {
		workerCount = volume
	}

	jobs := make(chan int, volume)
	results := make(chan TransactionResult, volume)

	var wg sync.WaitGroup

	for i := 0; i < workerCount; i++ {
		wg.Add(1)
		go func(workerID int) {
			defer wg.Done()
			worker := SimWorker{
				id:      workerID,
				jobs:    jobs,
				results: results,
				mode:    mode,
				profile: profile,
				userID:  targetUserID,
				client: &http.Client{
					Timeout: 30 * time.Second,
				},
			}
			worker.processJobs()
		}(i)
	}

	for i := 0; i < volume; i++ {
		jobs <- i
	}
	close(jobs)

	wg.Wait()
	close(results)

	latencies := make([]time.Duration, 0, volume)
	var success, blocked int

	for result := range results {
		latencies = append(latencies, result.Latency)
		if result.Status >= 200 && result.Status < 300 {
			success++
		}
		if result.Blocked {
			blocked++
		}
	}

	sort.Slice(latencies, func(i, j int) bool {
		return latencies[i] < latencies[j]
	})

	p95 := calculatePercentile(latencies, 95)
	p99 := calculatePercentile(latencies, 99)

	return &SimulateResponse{
		TotalSuccess: success,
		TotalBlocked: blocked,
		P95Latency:   p95.String(),
		P99Latency:   p99.String(),
		TotalVolume:  volume,
	}
}

func (w *SimWorker) processJobs() {
	for jobIdx := range w.jobs {
		result := w.sendTransaction(jobIdx)
		w.results <- result
	}
}

func (w *SimWorker) sendTransaction(jobIdx int) TransactionResult {
	start := time.Now()

	// Handle Mixed Traffic: dynamically pick a profile for this transaction
	activeProfile := w.profile
	if w.profile == "mixed" {
		profiles := []string{"ieee", "cc", "vigilant_ecommerce"}
		activeProfile = profiles[rand.IntN(len(profiles))]
	}

	// Use the central generator to build the flat JSON payload
	payload := GeneratePayload(activeProfile, w.mode, w.userID, jobIdx)

	body, _ := json.Marshal(payload)
	req, err := http.NewRequest("POST", transactionsURL, bytes.NewBuffer(body))
	if err != nil {
		return TransactionResult{Latency: time.Since(start), Status: 0, Blocked: false}
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer simulation-service")
	req.Header.Set("X-Tenant-Id", activeProfile) // Use the resolved profile (important for mixed mode)
	
	if uid, ok := payload["user_id"].(string); ok {
		req.Header.Set("X-User-Id", uid)
	}


	resp, err := w.client.Do(req)
	latency := time.Since(start)

	if err != nil {
		return TransactionResult{Latency: latency, Status: 0, Blocked: false}
	}
	defer resp.Body.Close()

	var respBody map[string]interface{}
	json.NewDecoder(resp.Body).Decode(&respBody)

	blocked := false
	if respBody != nil {
		if d, ok := respBody["decision"].(string); ok && d == "BLOCK" {
			blocked = true
		}
	}

	return TransactionResult{
		Latency: latency,
		Status:  resp.StatusCode,
		Blocked: blocked,
	}
}

func calculatePercentile(latencies []time.Duration, percentile int) time.Duration {
	if len(latencies) == 0 {
		return 0
	}
	percentileFloat := float64(percentile)
	lengthFloat := float64(len(latencies))
	idx := int(math.Floor(lengthFloat*percentileFloat/100.0)) - 1
	if idx < 0 {
		idx = 0
	}
	if idx >= len(latencies) {
		idx = len(latencies) - 1
	}
	return latencies[idx]
}
