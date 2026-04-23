package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"sort"
	"sync"
	"time"
)

type Transaction struct {
	TransactionID string  `json:"transaction_id"`
	UserID        string  `json:"user_id"`
	Amount        float64 `json:"amount"`
	Currency      string  `json:"currency"`
	DeviceID      string  `json:"device_id"`
	Timestamp     int64   `json:"timestamp_ms"`
}

type Result struct {
	Latency  time.Duration
	Status   int
	Decision string
}

func main() {
	const (
		gatewayURL = "http://localhost:8081"
		endpoint   = "/api/v1/transactions"
		goroutines = 100
	)

	url := gatewayURL + endpoint

	client := &http.Client{}

	results := make([]Result, goroutines)
	var wg sync.WaitGroup

	wg.Add(goroutines)
	for i := 0; i < goroutines; i++ {
		go func(idx int) {
			defer wg.Done()
			start := time.Now()

			req, _ := http.NewRequest("POST", url, jsonPayload(idx))
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Authorization", "Bearer test-token-1234")
			req.Header.Set("X-User-Id", fmt.Sprintf("user-%03d", idx%10))

			resp, err := client.Do(req)
			latency := time.Since(start)

			if err != nil {
				results[idx] = Result{Latency: latency, Status: 0, Decision: "ERROR"}
				return
			}
			defer resp.Body.Close()

			var body map[string]interface{}
			json.NewDecoder(resp.Body).Decode(&body)

			decision := "UNKNOWN"
			if d, ok := body["decision"].(string); ok {
				decision = d
			}

			results[idx] = Result{Latency: latency, Status: resp.StatusCode, Decision: decision}
		}(i)
	}
	wg.Wait()

	printSummary(results)
}

func jsonPayload(idx int) *bytes.Buffer {
	tx := Transaction{
		TransactionID: fmt.Sprintf("txn-%04d", idx),
		UserID:        fmt.Sprintf("user-%03d", idx%10),
		Amount:        100.00 + float64(idx),
		Currency:      "USD",
		DeviceID:      fmt.Sprintf("device-%03d", idx%5),
		Timestamp:     time.Now().UnixMilli(),
	}
	data, _ := json.Marshal(tx)
	return bytes.NewBuffer(data)
}

func printSummary(results []Result) {
	latencies := make([]time.Duration, len(results))
	var success, blocked int

	for i, r := range results {
		latencies[i] = r.Latency
		if r.Status >= 200 && r.Status < 300 {
			success++
		}
		if r.Decision == "BLOCK" {
			blocked++
		}
	}
	sort.Slice(latencies, func(i, j int) bool {
		return latencies[i] < latencies[j]
	})

	p95 := latencies[int(math.Floor(float64(len(latencies)*95/100)))-1]
	p99 := latencies[int(math.Floor(float64(len(latencies)*99/100)))-1]

	fmt.Println("\n=== VIGILANT Load Test Results ===")
	fmt.Printf("Total Requests:     %d\n", len(results))
	fmt.Printf("Success (2xx):      %d (%.1f%%)\n", success, float64(success)/float64(len(results))*100)
	fmt.Printf("Blocked:           %d\n", blocked)
	fmt.Printf("P95 Latency:       %s\n", p95)
	fmt.Printf("P99 Latency:       %s\n", p99)
	fmt.Println("==============================\n")
}
