package handlers

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
)

type errorResponseWriter struct {
	http.ResponseWriter
}

func (e *errorResponseWriter) Header() http.Header {
	return e.ResponseWriter.Header()
}

func (e *errorResponseWriter) WriteHeader(statusCode int) {
	e.ResponseWriter.WriteHeader(statusCode)
}

func (e *errorResponseWriter) Write(b []byte) (int, error) {
	return 0, errors.New("failed to write response")
}

func TestGetPlatformOverview(t *testing.T) {
	tests := []struct {
		name                 string
		setupMock            func(mock sqlmock.Sqlmock)
		useNilDB             bool
		customResponseWriter func(w http.ResponseWriter) http.ResponseWriter
		expectedStatus       int
		verifyResponse       func(t *testing.T, body string)
	}{
		{
			name: "Success Pathway",
			setupMock: func(mock sqlmock.Sqlmock) {
				rows := sqlmock.NewRows([]string{"total_transactions", "total_blocked_transactions", "total_fraud_shielded"}).
					AddRow(100, 10, 250.50)
				mock.ExpectQuery("SELECT.*FROM analytics_transactions").WillReturnRows(rows)
			},
			expectedStatus: http.StatusOK,
			verifyResponse: func(t *testing.T, body string) {
				var overview PlatformOverview
				if err := json.Unmarshal([]byte(body), &overview); err != nil {
					t.Fatalf("failed to unmarshal response: %v", err)
				}
				if overview.TotalTransactions != 100 {
					t.Errorf("expected total_transactions 100, got %d", overview.TotalTransactions)
				}
				if overview.TotalBlockedTransactions != 10 {
					t.Errorf("expected total_blocked_transactions 10, got %d", overview.TotalBlockedTransactions)
				}
				if overview.TotalFraudValueShielded != 250.50 {
					t.Errorf("expected total_fraud_value_shielded 250.50, got %f", overview.TotalFraudValueShielded)
				}
			},
		},
		{
			name: "ClickHouse driver dropout - Sad Pathway",
			setupMock: func(mock sqlmock.Sqlmock) {
				mock.ExpectQuery("SELECT.*FROM analytics_transactions").
					WillReturnError(errors.New("ClickHouse network connection lost"))
			},
			expectedStatus: http.StatusInternalServerError,
			verifyResponse: func(t *testing.T, body string) {
				var resp map[string]string
				if err := json.Unmarshal([]byte(body), &resp); err != nil {
					t.Fatalf("failed to unmarshal error response: %v", err)
				}
				if resp["error"] != "Failed to fetch platform metrics" {
					t.Errorf("unexpected error message: %s", resp["error"])
				}
			},
		},
		{
			name:           "Uninitialized DB - Sad Pathway",
			setupMock:      func(mock sqlmock.Sqlmock) {},
			useNilDB:       true,
			expectedStatus: http.StatusServiceUnavailable,
			verifyResponse: func(t *testing.T, body string) {
				var resp map[string]string
				if err := json.Unmarshal([]byte(body), &resp); err != nil {
					t.Fatalf("failed to unmarshal error response: %v", err)
				}
				if resp["error"] != "Analytics database connection is currently unavailable" {
					t.Errorf("unexpected error message: %s", resp["error"])
				}
			},
		},
		{
			name: "JSON encoding error path",
			setupMock: func(mock sqlmock.Sqlmock) {
				rows := sqlmock.NewRows([]string{"total_transactions", "total_blocked_transactions", "total_fraud_shielded"}).
					AddRow(100, 10, 250.50)
				mock.ExpectQuery("SELECT.*FROM analytics_transactions").WillReturnRows(rows)
			},
			expectedStatus: http.StatusOK,
			customResponseWriter: func(w http.ResponseWriter) http.ResponseWriter {
				return &errorResponseWriter{ResponseWriter: w}
			},
			verifyResponse: func(t *testing.T, body string) {},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var db *sql.DB
			var mock sqlmock.Sqlmock
			var err error

			if !tt.useNilDB {
				db, mock, err = sqlmock.New()
				if err != nil {
					t.Fatalf("failed to create sqlmock: %v", err)
				}
				defer db.Close()
				tt.setupMock(mock)
			}

			handler := NewAnalyticsHandler(db)
			req := httptest.NewRequest("GET", "/api/v1/analytics/overview", nil)
			rr := httptest.NewRecorder()

			var w http.ResponseWriter = rr
			if tt.customResponseWriter != nil {
				w = tt.customResponseWriter(rr)
			}

			handler.GetPlatformOverview(w, req)

			if rr.Code != tt.expectedStatus {
				t.Errorf("expected status %d, got %d", tt.expectedStatus, rr.Code)
			}

			if tt.customResponseWriter == nil {
				tt.verifyResponse(t, rr.Body.String())
			}

			if mock != nil {
				if err := mock.ExpectationsWereMet(); err != nil {
					t.Errorf("unfulfilled sqlmock expectations: %v", err)
				}
			}
		})
	}
}

func TestGetRiskTrends(t *testing.T) {
	now := time.Now().Truncate(time.Hour)

	tests := []struct {
		name                 string
		setupMock            func(mock sqlmock.Sqlmock)
		useNilDB             bool
		customResponseWriter func(w http.ResponseWriter) http.ResponseWriter
		expectedStatus       int
		verifyResponse       func(t *testing.T, body string)
	}{
		{
			name: "Success Pathway",
			setupMock: func(mock sqlmock.Sqlmock) {
				rows := sqlmock.NewRows([]string{"hour", "decision", "count", "total_amount"}).
					AddRow(now, "ALLOW", int64(150), 3000.50).
					AddRow(now, "BLOCK", int64(20), 450.00)
				mock.ExpectQuery("SELECT.*FROM analytics_transactions").WillReturnRows(rows)
			},
			expectedStatus: http.StatusOK,
			verifyResponse: func(t *testing.T, body string) {
				var trends []RiskTrend
				if err := json.Unmarshal([]byte(body), &trends); err != nil {
					t.Fatalf("failed to unmarshal response: %v", err)
				}
				if len(trends) != 2 {
					t.Fatalf("expected 2 trend records, got %d", len(trends))
				}
				if trends[0].Decision != "ALLOW" || trends[0].Count != 150 || trends[0].TotalAmount != 3000.50 {
					t.Errorf("unexpected value in first trend record: %+v", trends[0])
				}
				if trends[1].Decision != "BLOCK" || trends[1].Count != 20 || trends[1].TotalAmount != 450.00 {
					t.Errorf("unexpected value in second trend record: %+v", trends[1])
				}
			},
		},
		{
			name: "ClickHouse driver dropout - Sad Pathway",
			setupMock: func(mock sqlmock.Sqlmock) {
				mock.ExpectQuery("SELECT.*FROM analytics_transactions").
					WillReturnError(errors.New("ClickHouse network connection lost"))
			},
			expectedStatus: http.StatusInternalServerError,
			verifyResponse: func(t *testing.T, body string) {
				var resp map[string]string
				if err := json.Unmarshal([]byte(body), &resp); err != nil {
					t.Fatalf("failed to unmarshal error response: %v", err)
				}
				if resp["error"] != "Failed to fetch risk trends" {
					t.Errorf("unexpected error message: %s", resp["error"])
				}
			},
		},
		{
			name:           "Uninitialized DB - Sad Pathway",
			setupMock:      func(mock sqlmock.Sqlmock) {},
			useNilDB:       true,
			expectedStatus: http.StatusServiceUnavailable,
			verifyResponse: func(t *testing.T, body string) {
				var resp map[string]string
				if err := json.Unmarshal([]byte(body), &resp); err != nil {
					t.Fatalf("failed to unmarshal error response: %v", err)
				}
				if resp["error"] != "Analytics database connection is currently unavailable" {
					t.Errorf("unexpected error message: %s", resp["error"])
				}
			},
		},
		{
			name: "JSON encoding error path",
			setupMock: func(mock sqlmock.Sqlmock) {
				rows := sqlmock.NewRows([]string{"hour", "decision", "count", "total_amount"}).
					AddRow(now, "ALLOW", int64(150), 3000.50)
				mock.ExpectQuery("SELECT.*FROM analytics_transactions").WillReturnRows(rows)
			},
			expectedStatus: http.StatusOK,
			customResponseWriter: func(w http.ResponseWriter) http.ResponseWriter {
				return &errorResponseWriter{ResponseWriter: w}
			},
			verifyResponse: func(t *testing.T, body string) {},
		},
		{
			name: "Row scan error path",
			setupMock: func(mock sqlmock.Sqlmock) {
				rows := sqlmock.NewRows([]string{"hour", "decision", "count", "total_amount"}).
					AddRow("invalid-time-format", "ALLOW", int64(150), 3000.50)
				mock.ExpectQuery("SELECT.*FROM analytics_transactions").WillReturnRows(rows)
			},
			expectedStatus: http.StatusOK,
			verifyResponse: func(t *testing.T, body string) {
				var trends []RiskTrend
				if err := json.Unmarshal([]byte(body), &trends); err != nil {
					t.Fatalf("failed to unmarshal response: %v", err)
				}
				if len(trends) != 0 {
					t.Errorf("expected 0 trend records due to scan failure, got %d", len(trends))
				}
			},
		},
		{
			name: "Row iteration error path",
			setupMock: func(mock sqlmock.Sqlmock) {
				rows := sqlmock.NewRows([]string{"hour", "decision", "count", "total_amount"}).
					AddRow(now, "ALLOW", int64(150), 3000.50).
					RowError(1, errors.New("database connection interrupted during fetch"))
				mock.ExpectQuery("SELECT.*FROM analytics_transactions").WillReturnRows(rows)
			},
			expectedStatus: http.StatusOK,
			verifyResponse: func(t *testing.T, body string) {
				var trends []RiskTrend
				if err := json.Unmarshal([]byte(body), &trends); err != nil {
					t.Fatalf("failed to unmarshal response: %v", err)
				}
				if len(trends) != 1 {
					t.Errorf("expected 1 trend records before iteration error, got %d", len(trends))
				}
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var db *sql.DB
			var mock sqlmock.Sqlmock
			var err error

			if !tt.useNilDB {
				db, mock, err = sqlmock.New()
				if err != nil {
					t.Fatalf("failed to create sqlmock: %v", err)
				}
				defer db.Close()
				tt.setupMock(mock)
			}

			handler := NewAnalyticsHandler(db)
			req := httptest.NewRequest("GET", "/api/v1/analytics/trends", nil)
			rr := httptest.NewRecorder()

			var w http.ResponseWriter = rr
			if tt.customResponseWriter != nil {
				w = tt.customResponseWriter(rr)
			}

			handler.GetRiskTrends(w, req)

			if rr.Code != tt.expectedStatus {
				t.Errorf("expected status %d, got %d", tt.expectedStatus, rr.Code)
			}

			if tt.customResponseWriter == nil {
				tt.verifyResponse(t, rr.Body.String())
			}

			if mock != nil {
				if err := mock.ExpectationsWereMet(); err != nil {
					t.Errorf("unfulfilled sqlmock expectations: %v", err)
				}
			}
		})
	}
}
