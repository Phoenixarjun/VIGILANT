package handlers

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

type mockRoundTripper struct {
	roundTrip func(req *http.Request) (*http.Response, error)
}

func (m *mockRoundTripper) RoundTrip(req *http.Request) (*http.Response, error) {
	return m.roundTrip(req)
}

func TestSimulationHandlers_Comprehensive(t *testing.T) {
	// A. Override http.DefaultTransport
	oldTransport := http.DefaultTransport
	defer func() { http.DefaultTransport = oldTransport }()

	var mockError error
	var mockDecision string = "ALLOW"
	var mockStatus int = 200

	http.DefaultTransport = &mockRoundTripper{
		roundTrip: func(req *http.Request) (*http.Response, error) {
			if mockError != nil {
				return nil, mockError
			}
			respBody, _ := json.Marshal(map[string]interface{}{
				"decision": mockDecision,
			})
			return &http.Response{
				StatusCode: mockStatus,
				Body:       io.NopCloser(bytes.NewReader(respBody)),
				Header:     make(http.Header),
			}, nil
		},
	}

	router := NewRouter()

	// B. Test Cases Matrix
	tests := []struct {
		name           string
		reqBody        interface{}
		setupMock      func()
		expectedStatus int
		verifyResponse func(t *testing.T, w *httptest.ResponseRecorder)
	}{
		{
			name:           "Invalid request body",
			reqBody:        "{invalid-json",
			expectedStatus: http.StatusBadRequest,
			verifyResponse: func(t *testing.T, w *httptest.ResponseRecorder) {
				assert.Contains(t, w.Body.String(), "Invalid request body")
			},
		},
		{
			name: "Volume <= 0 error",
			reqBody: SimulateRequest{
				Volume: 0,
			},
			expectedStatus: http.StatusBadRequest,
			verifyResponse: func(t *testing.T, w *httptest.ResponseRecorder) {
				assert.Contains(t, w.Body.String(), "Volume must be greater than 0")
			},
		},
		{
			name: "Targeted mode without user ID",
			reqBody: SimulateRequest{
				Volume: 10,
				Mode:   "targeted",
			},
			expectedStatus: http.StatusBadRequest,
			verifyResponse: func(t *testing.T, w *httptest.ResponseRecorder) {
				assert.Contains(t, w.Body.String(), "target_user_id is required for targeted mode")
			},
		},
		{
			name: "Success Pathway - Random mode, default profile, ALLOW decision",
			reqBody: SimulateRequest{
				Volume:  5,
				Mode:    "random",
				Profile: "", // falls back to ieee
			},
			setupMock: func() {
				mockError = nil
				mockDecision = "ALLOW"
				mockStatus = 200
			},
			expectedStatus: http.StatusOK,
			verifyResponse: func(t *testing.T, w *httptest.ResponseRecorder) {
				var resp SimulateResponse
				err := json.Unmarshal(w.Body.Bytes(), &resp)
				assert.NoError(t, err)
				assert.Equal(t, 5, resp.TotalVolume)
				assert.Equal(t, 5, resp.TotalSuccess)
				assert.Equal(t, 0, resp.TotalBlocked)
			},
		},
		{
			name: "Success Pathway - Targeted mode, mixed profile, BLOCK decision",
			reqBody: SimulateRequest{
				Volume:       3,
				Mode:         "targeted",
				Profile:      "mixed",
				TargetUserID: "user-99",
			},
			setupMock: func() {
				mockError = nil
				mockDecision = "BLOCK"
				mockStatus = 200
			},
			expectedStatus: http.StatusOK,
			verifyResponse: func(t *testing.T, w *httptest.ResponseRecorder) {
				var resp SimulateResponse
				err := json.Unmarshal(w.Body.Bytes(), &resp)
				assert.NoError(t, err)
				assert.Equal(t, 3, resp.TotalVolume)
				assert.Equal(t, 3, resp.TotalSuccess)
				assert.Equal(t, 3, resp.TotalBlocked)
			},
		},
		{
			name: "Network error during simulation",
			reqBody: SimulateRequest{
				Volume:  2,
				Mode:    "random",
				Profile: "cc",
			},
			setupMock: func() {
				mockError = errors.New("connection reset by peer")
			},
			expectedStatus: http.StatusOK,
			verifyResponse: func(t *testing.T, w *httptest.ResponseRecorder) {
				var resp SimulateResponse
				err := json.Unmarshal(w.Body.Bytes(), &resp)
				assert.NoError(t, err)
				assert.Equal(t, 2, resp.TotalVolume)
				assert.Equal(t, 0, resp.TotalSuccess)
				assert.Equal(t, 0, resp.TotalBlocked)
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if tt.setupMock != nil {
				tt.setupMock()
			}
			var body io.Reader
			if s, ok := tt.reqBody.(string); ok {
				body = bytes.NewBufferString(s)
			} else {
				b, _ := json.Marshal(tt.reqBody)
				body = bytes.NewBuffer(b)
			}

			req := httptest.NewRequest("POST", "/api/v1/simulate", body)
			rr := httptest.NewRecorder()

			router.ServeHTTP(rr, req)

			assert.Equal(t, tt.expectedStatus, rr.Code)
			tt.verifyResponse(t, rr)
		})
	}
}

func TestGenerator_AndPercentiles_Comprehensive(t *testing.T) {
	// A. Loop generators to hit 100% of profile scenarios, safe vs fraud, etc.
	profiles := []string{"ieee", "cc", "vigilant_ecommerce", "unknown"}
	modes := []string{"random", "targeted"}

	for _, profile := range profiles {
		for _, mode := range modes {
			for i := 0; i < 150; i++ {
				payload := GeneratePayload(profile, mode, "target-user-123", i)
				assert.NotEmpty(t, payload)
			}
		}
	}

	// B. Percentile Edge Cases
	assert.Equal(t, time.Duration(0), calculatePercentile(nil, 95))
	
	latencies1 := []time.Duration{10 * time.Millisecond}
	assert.Equal(t, 10*time.Millisecond, calculatePercentile(latencies1, 10)) // idx = -1 -> idx = 0 fallback
	assert.Equal(t, 10*time.Millisecond, calculatePercentile(latencies1, 200)) // idx >= len fallback
}
