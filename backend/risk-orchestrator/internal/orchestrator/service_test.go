package orchestrator

import (
	"context"
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
	"github.com/stretchr/testify/assert"
	"google.golang.org/grpc"

	"github.com/vigilant/risk-orchestrator/internal/clients"
	"github.com/vigilant/risk-orchestrator/internal/domain"
	"github.com/vigilant/risk-orchestrator/internal/models"
	"github.com/vigilant/risk-orchestrator/internal/repository"
)

// Custom gRPC mock servers using custom ServiceDesc to bypass protobuf camelCase mismatches
var customRulesServiceDesc = grpc.ServiceDesc{
	ServiceName: "vigilant.RulesEngine",
	HandlerType: (*any)(nil),
	Methods: []grpc.MethodDesc{
		{
			MethodName: "Evaluate",
			Handler: func(srv interface{}, ctx context.Context, dec func(interface{}) error, interceptor grpc.UnaryServerInterceptor) (interface{}, error) {
				in := new(clients.EvaluateRequest)
				if err := dec(in); err != nil {
					return nil, err
				}
				return srv.(*mockRulesEngineServer).Evaluate(ctx, in)
			},
		},
	},
	Streams: []grpc.StreamDesc{},
}

type mockRulesEngineServer struct {
	ruleDecision string
	riskScore    int32
	shouldFail   bool
}

func (s *mockRulesEngineServer) Evaluate(ctx context.Context, req *clients.EvaluateRequest) (*clients.EvaluateResponse, error) {
	if s.shouldFail || req.UserId == "rules-fail-user" {
		return nil, errors.New("mock rules engine evaluation failure")
	}
	return &clients.EvaluateResponse{
		TransactionId: req.TransactionId,
		Decision:       s.ruleDecision,
		RiskScore:      s.riskScore,
		TriggeredRules: []*clients.RuleTrigger{
			{
				RuleId:   "RULE_1",
				RuleName: "High Velocity Check",
				Severity: "HIGH",
				Reason:   "Transaction amount exceeds historical average",
			},
		},
	}, nil
}

var customVelocityServiceDesc = grpc.ServiceDesc{
	ServiceName: "vigilant.VelocityService",
	HandlerType: (*any)(nil),
	Methods: []grpc.MethodDesc{
		{
			MethodName: "CheckVelocity",
			Handler: func(srv interface{}, ctx context.Context, dec func(interface{}) error, interceptor grpc.UnaryServerInterceptor) (interface{}, error) {
				in := new(clients.VelocityRequest)
				if err := dec(in); err != nil {
					return nil, err
				}
				return srv.(*mockVelocityServiceServer).CheckVelocity(ctx, in)
			},
		},
	},
	Streams: []grpc.StreamDesc{},
}

type mockVelocityServiceServer struct {
	allowed    bool
	shouldFail bool
}

func (s *mockVelocityServiceServer) CheckVelocity(ctx context.Context, req *clients.VelocityRequest) (*clients.VelocityResponse, error) {
	if s.shouldFail || req.UserId == "velocity-fail-user" {
		return nil, errors.New("mock velocity service RPC failure")
	}
	return &clients.VelocityResponse{
		Allowed:          s.allowed,
		TransactionCount: 4,
		TotalSpend:       240.50,
		RemainingQuota:   5,
	}, nil
}

func TestExecuteAndExecuteSaga_TableDriven(t *testing.T) {
	// 1. Setup gRPC Mock Server
	lis, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("failed to create listener for gRPC mock: %v", err)
	}
	grpcServer := grpc.NewServer()
	mockRules := &mockRulesEngineServer{ruleDecision: "ALLOW", riskScore: 10}
	mockVelocity := &mockVelocityServiceServer{allowed: true}
	grpcServer.RegisterService(&customRulesServiceDesc, mockRules)
	grpcServer.RegisterService(&customVelocityServiceDesc, mockVelocity)

	go func() {
		_ = grpcServer.Serve(lis)
	}()
	defer grpcServer.Stop()

	// 2. Setup HTTP Mock Server
	var delayFeature bool
	var delayML bool
	var mlScore float64 = 0.40 // 40% fraud score by default

	httpServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/api/v1/features/enrich" {
			var req clients.FeatureRequest
			_ = json.NewDecoder(r.Body).Decode(&req)
			if delayFeature || req.UserID == "feature-timeout-user" {
				time.Sleep(300 * time.Millisecond) // exceeds short 100ms timeout
			}
			if req.UserID == "feature-fail-user" {
				w.WriteHeader(http.StatusInternalServerError)
				return
			}
			w.WriteHeader(http.StatusOK)
			_ = json.NewEncoder(w).Encode(clients.FeatureResponse{
				UserID:                   req.UserID,
				TotalSpent30D:            500.0,
				TransactionCount24H:      3,
				AccountAgeDays:           90,
				HistoricalChargebackRate: 0.02,
				IsNewProfile:             false,
			})
		} else if r.URL.Path == "/v1/score" {
			if delayML {
				time.Sleep(600 * time.Millisecond)
			}
			w.WriteHeader(http.StatusOK)
			_ = json.NewEncoder(w).Encode(clients.MLResponse{
				Score:     mlScore,
				IsFraud:   mlScore >= 0.70,
				LatencyMs: 5.0,
			})
		} else {
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer httpServer.Close()

	// 3. Define the Test Matrix
	tests := []struct {
		name                 string
		isSaga               bool
		reqUserID            string
		reqTransactionID     string
		mlScoreOverride      float64
		rulesDecisionMock    string
		rulesScoreMock       int32
		rulesFail            bool
		velocityAllowed      bool
		velocityFail         bool
		featureDelay         bool
		mlDelay              bool
		rulesCircuitOpen     bool
		dbOutboxFails        bool
		verifyResponse       func(t *testing.T, resp *models.RiskResponse, err error)
		setupDBExpectations  func(mock sqlmock.Sqlmock)
	}{
		{
			name:              "Execute - Success Pathway (Decision: ALLOW)",
			isSaga:            false,
			reqUserID:         "user-success",
			reqTransactionID:  "tx-success",
			rulesDecisionMock: "ALLOW",
			rulesScoreMock:    15,
			velocityAllowed:   true,
			verifyResponse: func(t *testing.T, resp *models.RiskResponse, err error) {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				assert.Equal(t, "tx-success", resp.TransactionID)
				assert.Equal(t, "ALLOW", resp.Decision)
				assert.Equal(t, 15, resp.RiskScore)
				assert.Len(t, resp.Errors, 0)
			},
			setupDBExpectations: func(mock sqlmock.Sqlmock) {
				mock.ExpectExec("INSERT INTO outbox_events").
					WithArgs("RiskDecision", "tx-success", sqlmock.AnyArg()).
					WillReturnResult(sqlmock.NewResult(1, 1))
			},
		},
		{
			name:              "Execute - Feature Service Timeout -> Fallback to defaults",
			isSaga:            false,
			reqUserID:         "feature-fail-user",
			reqTransactionID:  "tx-feature-timeout",
			rulesDecisionMock: "ALLOW",
			rulesScoreMock:    5,
			velocityAllowed:   true,
			featureDelay:      false,
			verifyResponse: func(t *testing.T, resp *models.RiskResponse, err error) {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				assert.Equal(t, "ALLOW", resp.Decision)
				assert.Len(t, resp.Errors, 1)
				assert.Equal(t, "FEATURE_TIMEOUT", resp.Errors[0].Code)
			},
			setupDBExpectations: func(mock sqlmock.Sqlmock) {
				mock.ExpectExec("INSERT INTO outbox_events").
					WithArgs("RiskDecision", "tx-feature-timeout", sqlmock.AnyArg()).
					WillReturnResult(sqlmock.NewResult(1, 1))
			},
		},
		{
			name:              "Execute - Velocity Service Timeout -> Fallback to defaults",
			isSaga:            false,
			reqUserID:         "velocity-fail-user",
			reqTransactionID:  "tx-velocity-timeout",
			rulesDecisionMock: "ALLOW",
			rulesScoreMock:    12,
			velocityAllowed:   true,
			verifyResponse: func(t *testing.T, resp *models.RiskResponse, err error) {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				assert.Len(t, resp.Errors, 1)
				assert.Equal(t, "VELOCITY_TIMEOUT", resp.Errors[0].Code)
			},
			setupDBExpectations: func(mock sqlmock.Sqlmock) {
				mock.ExpectExec("INSERT INTO outbox_events").
					WithArgs("RiskDecision", "tx-velocity-timeout", sqlmock.AnyArg()).
					WillReturnResult(sqlmock.NewResult(1, 1))
			},
		},
		{
			name:              "Execute - Rules Engine Failure -> Fallback to REVIEW",
			isSaga:            false,
			reqUserID:         "rules-fail-user",
			reqTransactionID:  "tx-rules-fail",
			rulesDecisionMock: "ALLOW",
			rulesScoreMock:    0,
			velocityAllowed:   true,
			verifyResponse: func(t *testing.T, resp *models.RiskResponse, err error) {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				assert.Equal(t, "REVIEW", resp.Decision)
				assert.Equal(t, 0, resp.RiskScore)
			},
			setupDBExpectations: func(mock sqlmock.Sqlmock) {
				mock.ExpectExec("INSERT INTO outbox_events").
					WithArgs("RiskDecision", "tx-rules-fail", sqlmock.AnyArg()).
					WillReturnResult(sqlmock.NewResult(1, 1))
			},
		},
		{
			name:              "Execute - Rules Engine Circuit Open -> Fallback to REVIEW",
			isSaga:            false,
			reqUserID:         "user-circuit-open",
			reqTransactionID:  "tx-circuit-open",
			rulesDecisionMock: "ALLOW",
			rulesScoreMock:    0,
			rulesCircuitOpen:  true,
			velocityAllowed:   true,
			verifyResponse: func(t *testing.T, resp *models.RiskResponse, err error) {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				assert.Equal(t, "REVIEW", resp.Decision)
			},
			setupDBExpectations: func(mock sqlmock.Sqlmock) {
				mock.ExpectExec("INSERT INTO outbox_events").
					WithArgs("RiskDecision", "tx-circuit-open", sqlmock.AnyArg()).
					WillReturnResult(sqlmock.NewResult(1, 1))
			},
		},
		{
			name:              "Execute - Outbox Repository Insert Failure - Logged but not blocking execution",
			isSaga:            false,
			reqUserID:         "user-outbox-fail",
			reqTransactionID:  "tx-outbox-fail",
			rulesDecisionMock: "ALLOW",
			rulesScoreMock:    35,
			velocityAllowed:   true,
			dbOutboxFails:     true,
			verifyResponse: func(t *testing.T, resp *models.RiskResponse, err error) {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				assert.Equal(t, "ALLOW", resp.Decision)
			},
			setupDBExpectations: func(mock sqlmock.Sqlmock) {
				mock.ExpectExec("INSERT INTO outbox_events").
					WithArgs("RiskDecision", "tx-outbox-fail", sqlmock.AnyArg()).
					WillReturnError(errors.New("PostgreSQL transaction deadlock"))
			},
		},
		{
			name:              "ExecuteSaga - Standard Weighted Calculation (Decision: REVIEW)",
			isSaga:            true,
			reqUserID:         "user-saga-review",
			reqTransactionID:  "tx-saga-review",
			mlScoreOverride:   0.50, // ML: 50
			rulesDecisionMock: "ALLOW",
			rulesScoreMock:    20, // Rules: 20
			velocityAllowed:   true,
			verifyResponse: func(t *testing.T, resp *models.RiskResponse, err error) {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				// weighted score = (0.6 * 50) + (0.4 * 20) = 30 + 8 = 38
				assert.Equal(t, 38, resp.RiskScore)
				assert.Equal(t, "REVIEW", resp.Decision)
			},
			setupDBExpectations: func(mock sqlmock.Sqlmock) {},
		},
		{
			name:              "ExecuteSaga - ML Absolute Override (Decision: BLOCK)",
			isSaga:            true,
			reqUserID:         "user-ml-override",
			reqTransactionID:  "tx-ml-override",
			mlScoreOverride:   0.95, // ML: 95
			rulesDecisionMock: "ALLOW",
			rulesScoreMock:    10, // Rules: 10
			velocityAllowed:   true,
			verifyResponse: func(t *testing.T, resp *models.RiskResponse, err error) {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				// Overrides average and sets riskScore to ML score (95), Decision to BLOCK
				assert.Equal(t, 95, resp.RiskScore)
				assert.Equal(t, "BLOCK", resp.Decision)
			},
			setupDBExpectations: func(mock sqlmock.Sqlmock) {},
		},
		{
			name:              "ExecuteSaga - High Weighted Score (Decision: BLOCK)",
			isSaga:            true,
			reqUserID:         "user-saga-block",
			reqTransactionID:  "tx-saga-block",
			mlScoreOverride:   0.80, // ML: 80
			rulesDecisionMock: "ALLOW",
			rulesScoreMock:    75, // Rules: 75
			velocityAllowed:   true,
			verifyResponse: func(t *testing.T, resp *models.RiskResponse, err error) {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				// weighted score = (0.6 * 80) + (0.4 * 75) = 48 + 30 = 78 (>70)
				assert.Equal(t, 78, resp.RiskScore)
				assert.Equal(t, "BLOCK", resp.Decision)
			},
			setupDBExpectations: func(mock sqlmock.Sqlmock) {},
		},
		{
			name:              "ExecuteSaga - Low Weighted Score (Decision: ALLOW)",
			isSaga:            true,
			reqUserID:         "user-saga-allow",
			reqTransactionID:  "tx-saga-allow",
			mlScoreOverride:   0.20, // ML: 20
			rulesDecisionMock: "ALLOW",
			rulesScoreMock:    10, // Rules: 10
			velocityAllowed:   true,
			verifyResponse: func(t *testing.T, resp *models.RiskResponse, err error) {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				// weighted score = (0.6 * 20) + (0.4 * 10) = 12 + 4 = 16 (<30)
				assert.Equal(t, 16, resp.RiskScore)
				assert.Equal(t, "ALLOW", resp.Decision)
			},
			setupDBExpectations: func(mock sqlmock.Sqlmock) {},
		},
		{
			name:              "ExecuteSaga - Rules Evaluation Failure -> Fallback to REVIEW with ML Score",
			isSaga:            true,
			reqUserID:         "rules-fail-user",
			reqTransactionID:  "tx-saga-rules-fail",
			mlScoreOverride:   0.45, // ML: 45
			rulesDecisionMock: "ALLOW",
			rulesScoreMock:    0,
			velocityAllowed:   true,
			verifyResponse: func(t *testing.T, resp *models.RiskResponse, err error) {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				assert.Equal(t, "REVIEW", resp.Decision)
				assert.Equal(t, 45, resp.RiskScore) // uses ML score directly
			},
			setupDBExpectations: func(mock sqlmock.Sqlmock) {},
		},
		{
			name:              "ExecuteSaga - ML Inference Failure (Timeout) -> Falls back to ML Score 0",
			isSaga:            true,
			reqUserID:         "user-ml-timeout",
			reqTransactionID:  "tx-saga-ml-timeout",
			rulesDecisionMock: "ALLOW",
			rulesScoreMock:    15, // Rules: 15
			velocityAllowed:   true,
			mlDelay:           true,
			verifyResponse: func(t *testing.T, resp *models.RiskResponse, err error) {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				// ML fails so ML score=0. weighted score = (0.6 * 0) + (0.4 * 15) = 6 (<30)
				assert.Equal(t, 6, resp.RiskScore)
				assert.Equal(t, "ALLOW", resp.Decision)
			},
			setupDBExpectations: func(mock sqlmock.Sqlmock) {},
		},
		{
			name:              "ExecuteSaga - Rules Engine Circuit Open -> Fallback to REVIEW with ML Score",
			isSaga:            true,
			reqUserID:         "user-saga-circuit-open",
			reqTransactionID:  "tx-saga-circuit-open",
			mlScoreOverride:   0.45, // ML: 45
			rulesDecisionMock: "ALLOW",
			rulesScoreMock:    0,
			rulesCircuitOpen:  true,
			velocityAllowed:   true,
			verifyResponse: func(t *testing.T, resp *models.RiskResponse, err error) {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				assert.Equal(t, "REVIEW", resp.Decision)
				assert.Equal(t, 45, resp.RiskScore) // uses ML score directly
			},
			setupDBExpectations: func(mock sqlmock.Sqlmock) {},
		},
	}

	// 4. Run the Test Cases
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			// A. Configure Mocks
			delayFeature = tt.featureDelay
			delayML = tt.mlDelay
			if tt.mlScoreOverride > 0 {
				mlScore = tt.mlScoreOverride
			} else {
				mlScore = 0.40
			}

			mockRules.ruleDecision = tt.rulesDecisionMock
			mockRules.riskScore = tt.rulesScoreMock
			mockRules.shouldFail = tt.rulesFail
			mockVelocity.allowed = tt.velocityAllowed
			mockVelocity.shouldFail = tt.velocityFail

			// Setup sqlmock outbox DB
			db, dbMock, err := sqlmock.New()
			if err != nil {
				t.Fatalf("failed to create sqlmock: %v", err)
			}
			defer db.Close()
			tt.setupDBExpectations(dbMock)
			outboxRepo := repository.NewOutboxRepository(db)

			// Setup clients
			fClient := clients.NewFeatureClient(httpServer.URL)
			defer fClient.Close()

			mlClient := clients.NewMLClient(httpServer.URL)

			vClient, err := clients.NewVelocityClient(lis.Addr().String())
			if err != nil {
				t.Fatalf("failed to create velocity client: %v", err)
			}
			err = vClient.Connect(context.Background())
			if err != nil {
				t.Fatalf("failed to connect velocity client: %v", err)
			}
			defer vClient.Close()

			rClient, err := clients.NewRulesClient(lis.Addr().String())
			if err != nil {
				t.Fatalf("failed to create rules client: %v", err)
			}
			err = rClient.Connect(context.Background())
			if err != nil {
				t.Fatalf("failed to connect rules client: %v", err)
			}
			defer rClient.Close()

			if tt.rulesCircuitOpen {
				// Transition CB to open state by making 3 failing executions
				for i := 0; i < 4; i++ {
					_, _ = rClient.Evaluate(context.Background(), &clients.EvaluateRequest{
						UserId: "rules-fail-user",
					})
				}
			}

			// 5. Initialize Orchestrator with short timeouts to trigger delay fallbacks
			var fanOut time.Duration = 100 * time.Millisecond
			if tt.name == "ExecuteSaga - Standard Weighted Calculation (Decision: REVIEW)" {
				fanOut = 0
			}
			orch := NewOrchestrator(
				fClient,
				vClient,
				rClient,
				mlClient,
				outboxRepo,
				100*time.Millisecond,
				fanOut,
			)

			// 6. Execute request
			var resp *models.RiskResponse
			var execErr error

			if tt.isSaga {
				rawPayload := map[string]interface{}{
					"transaction_id": tt.reqTransactionID,
					"user_id":        tt.reqUserID,
					"amount":         120.50,
					"currency":       "USD",
					"device_id":      "dev-99",
					"ip_address":     "192.168.1.1",
				}
				resp, execErr = orch.ExecuteSaga(context.Background(), "tenant-1", rawPayload)
			} else {
				req := &models.RiskRequest{
					TransactionID: tt.reqTransactionID,
					UserID:        tt.reqUserID,
					Amount:        120.50,
					Currency:      "USD",
					DeviceID:      "dev-99",
					IPAddress:     "192.168.1.1",
				}
				resp, execErr = orch.Execute(context.Background(), req)
			}

			// 7. Verify response and expectations
			tt.verifyResponse(t, resp, execErr)

			if err := dbMock.ExpectationsWereMet(); err != nil {
				t.Errorf("unfulfilled sqlmock expectations: %v", err)
			}
		})
	}
}

func TestCollectErrors_And_HelperMethods(t *testing.T) {
	// Test collectErrors
	err1 := domain.NewOrchestratorError("CODE1", "msg1", nil)
	err2 := errors.New("generic error")
	res := collectErrors(err1, err2, nil)
	assert.Len(t, res, 1)
	assert.Equal(t, "CODE1", res[0].Code)
	assert.Equal(t, "msg1", res[0].Message)

	// Test parseAmount helper
	assert.Equal(t, 100.5, parseAmount(100.5))
	assert.Equal(t, 100.0, parseAmount(float32(100.0)))
	assert.Equal(t, 10.0, parseAmount(10))
	assert.Equal(t, 50.0, parseAmount(int64(50)))
	assert.Equal(t, 45.5, parseAmount("45.5"))
	assert.Equal(t, 0.0, parseAmount("invalid"))
	assert.Equal(t, 0.0, parseAmount(nil))
	assert.Equal(t, 0.0, parseAmount(struct{}{}))
}
