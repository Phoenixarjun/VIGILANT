package clients

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/connectivity"
	"google.golang.org/grpc/credentials/insecure"

	"github.com/vigilant/risk-orchestrator/internal/domain"
)

type CircuitState int

const (
	CircuitClosed CircuitState = iota
	CircuitOpen
	CircuitHalfOpen
)

type CircuitBreaker struct {
	mu        sync.RWMutex
	state     CircuitState
	failures  int
	successes int
	expiry    time.Time
}

func NewCircuitBreaker() *CircuitBreaker {
	return &CircuitBreaker{
		state: CircuitClosed,
	}
}

func (cb *CircuitBreaker) Execute(fn func() error) error {
	cb.mu.RLock()
	state := cb.state
	cb.mu.RUnlock()

	if state == CircuitOpen {
		if time.Now().After(cb.expiry) {
			cb.mu.Lock()
			if cb.state == CircuitOpen {
				cb.state = CircuitHalfOpen
			}
			cb.mu.Unlock()
		} else {
			return domain.ErrCircuitOpen
		}
	}

	err := fn()

	cb.mu.Lock()
	defer cb.mu.Unlock()

	if err != nil {
		cb.failures++
		if cb.failures >= 3 {
			cb.state = CircuitOpen
			cb.expiry = time.Now().Add(30 * time.Second)
		}
	} else {
		cb.failures = 0
		cb.successes++
		if cb.state == CircuitHalfOpen {
			cb.state = CircuitClosed
		}
	}

	return err
}

func (cb *CircuitBreaker) GetState() CircuitState {
	cb.mu.RLock()
	defer cb.mu.RUnlock()
	return cb.state
}

type EvaluateRequest struct {
	TransactionId string    `json:"transaction_id"`
	UserId        string    `json:"user_id"`
	Amount        float64   `json:"amount"`
	Currency      string    `json:"currency"`
	DeviceId      string    `json:"device_id"`
	IpAddress     string    `json:"ip_address"`
	Features      *Features `json:"features"`
}

type Features struct {
	TotalSpent30D            float64 `json:"total_spent_30d"`
	TransactionCount24H      int32   `json:"transaction_count_24h"`
	AccountAgeDays           int32   `json:"account_age_days"`
	HistoricalChargebackRate float64 `json:"historical_chargeback_rate"`
	IsNewProfile             bool    `json:"is_new_profile"`
}

type EvaluateResponse struct {
	TransactionId  string         `json:"transaction_id"`
	Decision       string         `json:"decision"`
	RiskScore      int32          `json:"risk_score"`
	TriggeredRules []*RuleTrigger `json:"triggered_rules"`
}

func (r *EvaluateResponse) UnmarshalJSON(data []byte) error {
	type Alias EvaluateResponse
	aux := &struct {
		Decision interface{} `json:"decision"`
		*Alias
	}{
		Alias: (*Alias)(r),
	}
	if err := json.Unmarshal(data, &aux); err != nil {
		return err
	}

	switch v := aux.Decision.(type) {
	case string:
		r.Decision = v
	case float64:
		switch int(v) {
		case 0:
			r.Decision = "ALLOW"
		case 1:
			r.Decision = "CHALLENGE"
		case 2:
			r.Decision = "REVIEW"
		case 3:
			r.Decision = "BLOCK"
		default:
			r.Decision = "REVIEW"
		}
	default:
		r.Decision = "REVIEW"
	}
	return nil
}

type RuleTrigger struct {
	RuleId   string `json:"rule_id"`
	RuleName string `json:"rule_name"`
	Severity string `json:"severity"`
	Reason   string `json:"reason"`
}

func (rt *RuleTrigger) UnmarshalJSON(data []byte) error {
	type Alias RuleTrigger
	aux := &struct {
		Severity interface{} `json:"severity"`
		*Alias
	}{
		Alias: (*Alias)(rt),
	}
	if err := json.Unmarshal(data, &aux); err != nil {
		return err
	}

	switch v := aux.Severity.(type) {
	case string:
		rt.Severity = v
	case float64:
		switch int(v) {
		case 0:
			rt.Severity = "LOW"
		case 1:
			rt.Severity = "MEDIUM"
		case 2:
			rt.Severity = "HIGH"
		case 3:
			rt.Severity = "CRITICAL"
		default:
			rt.Severity = "LOW"
		}
	default:
		rt.Severity = "LOW"
	}
	return nil
}

type RulesClient struct {
	conn *grpc.ClientConn
	addr string
	cb   *CircuitBreaker
}

func NewRulesClient(addr string) (*RulesClient, error) {
	return &RulesClient{
		addr: addr,
		cb:   NewCircuitBreaker(),
	}, nil
}

func (c *RulesClient) Connect(ctx context.Context) error {
	opts := []grpc.DialOption{
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithDefaultCallOptions(grpc.CallCustomCodec(JsonCodec)),
	}

	conn, err := grpc.DialContext(ctx, c.addr, opts...)
	if err != nil {
		return fmt.Errorf("failed to dial rules engine: %w", err)
	}

	c.conn = conn
	return nil
}

func (c *RulesClient) Init(ctx context.Context) error {
	slog.Info("rules client: starting connection", "addr", c.addr)

	if err := c.Connect(ctx); err != nil {
		slog.Error("rules client: connect failed", "error", err)
		return err
	}

	for {
		state := c.conn.GetState()
		slog.Info("rules client: connection state", "state", state)

		if state == connectivity.Ready {
			slog.Info("rules client: connected successfully")
			return nil
		}
		if state == connectivity.TransientFailure || state == connectivity.Shutdown {
			slog.Error("rules client: connection failed", "state", state)
			return fmt.Errorf("connection state: %v", state)
		}
		if !c.conn.WaitForStateChange(ctx, state) {
			if ctx.Err() != nil {
				slog.Error("rules client: context cancelled", "error", ctx.Err())
				return fmt.Errorf("connection check ctx cancelled: %w", ctx.Err())
			}
			slog.Error("rules client: state check timeout")
			return fmt.Errorf("connection state check timeout")
		}
	}
}

func (c *RulesClient) Evaluate(ctx context.Context, req *EvaluateRequest) (*EvaluateResponse, error) {
	if c.conn == nil {
		return nil, fmt.Errorf("rules client not initialized - call Init() first")
	}

	state := c.conn.GetState()
	slog.Info("Evaluate: connection state", "state", state)

	if state != connectivity.Ready {
		slog.Warn("Evaluate: connection not ready, attempting reconnect", "current_state", state)
		if err := c.Connect(ctx); err != nil {
			return nil, fmt.Errorf("rules reconnect failed: %w", err)
		}
	}

	var result *EvaluateResponse
	err := c.cb.Execute(func() error {
		resp := &EvaluateResponse{}
		err := c.conn.Invoke(ctx, "/vigilant.RulesEngine/Evaluate", req, resp)
		if err != nil {
			return fmt.Errorf("rpc error: %w", err)
		}

		result = resp
		return nil
	})

	if err != nil {
		if errors.Is(err, domain.ErrCircuitOpen) {
			return nil, domain.ErrCircuitOpen
		}
		return nil, fmt.Errorf("rules engine evaluation failed: %w", err)
	}

	return result, nil
}

func (c *RulesClient) Close() error {
	if c.conn != nil {
		return c.conn.Close()
	}
	return nil
}
