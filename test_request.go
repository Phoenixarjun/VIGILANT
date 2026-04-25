package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
)

func main() {
	payload := map[string]interface{}{
		"transaction_id": "txn-test-001",
		"user_id":        "user-123",
		"amount":         100.00,
		"currency":       "USD",
		"device_id":      "device-001",
	}

	body, _ := json.Marshal(payload)
	resp, err := http.Post("http://localhost:8087/api/v1/transactions", "application/json", bytes.NewBuffer(body))
	if err != nil {
		fmt.Println("Error:", err)
		return
	}
	defer resp.Body.Close()

	fmt.Printf("Status: %d\n", resp.StatusCode)

	var result map[string]interface{}
	json.NewDecoder(resp.Body).Decode(&result)
	fmt.Printf("Response: %+v\n", result)
}
