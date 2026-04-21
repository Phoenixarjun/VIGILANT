package clients

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"

	"github.com/vigilant/risk-orchestrator/internal/domain"
	pb "github.com/vigilant/risk-orchestrator/proto"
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

type RulesClient struct {
	conn   *grpc.ClientConn
	addr   string
	cb     *CircuitBreaker
	client pb.RulesEngineClient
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
		grpc.WithBlock(),
		grpc.WithTimeout(50 * time.Millisecond),
	}

	conn, err := grpc.DialContext(ctx, c.addr, opts...)
	if err != nil {
		return fmt.Errorf("failed to connect to rules engine: %w", err)
	}

	c.conn = conn
	c.client = pb.NewRulesEngineClient(conn)
	return nil
}

func (c *RulesClient) Evaluate(ctx context.Context, req *pb.EvaluateRequest) (*pb.EvaluateResponse, error) {
	if c.conn == nil {
		if err := c.Connect(ctx); err != nil {
			return nil, err
		}
	}

	var result *pb.EvaluateResponse
	err := c.cb.Execute(func() error {
		resp, err := c.client.Evaluate(ctx, req)
		result = resp
		return err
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
