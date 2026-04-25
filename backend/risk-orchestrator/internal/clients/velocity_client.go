package clients

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/connectivity"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/encoding"
)

var _ = encoding.GetCodec("json")

type VelocityClient struct {
	conn *grpc.ClientConn
	addr string
}

func NewVelocityClient(addr string) (*VelocityClient, error) {
	return &VelocityClient{
		addr: addr,
	}, nil
}

func (c *VelocityClient) Connect(ctx context.Context) error {
	opts := []grpc.DialOption{
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithDefaultCallOptions(grpc.CallCustomCodec(JsonCodec)),
	}

	conn, err := grpc.DialContext(ctx, c.addr, opts...)
	if err != nil {
		return fmt.Errorf("failed to dial velocity service: %w", err)
	}

	c.conn = conn
	return nil
}

func (c *VelocityClient) Init(ctx context.Context) error {
	slog.Info("velocity client: starting connection", "addr", c.addr)

	if err := c.Connect(ctx); err != nil {
		slog.Error("velocity client: connect failed", "error", err)
		return err
	}

	for {
		state := c.conn.GetState()
		slog.Info("velocity client: connection state", "state", state)

		if state == connectivity.Ready {
			slog.Info("velocity client: connected successfully")
			return nil
		}
		if state == connectivity.TransientFailure || state == connectivity.Shutdown {
			slog.Error("velocity client: connection failed", "state", state)
			return fmt.Errorf("connection state: %v", state)
		}
		if !c.conn.WaitForStateChange(ctx, state) {
			if ctx.Err() != nil {
				slog.Error("velocity client: context cancelled", "error", ctx.Err())
				return fmt.Errorf("connection check ctx cancelled: %w", ctx.Err())
			}
			slog.Error("velocity client: state check timeout")
			return fmt.Errorf("connection state check timeout")
		}
	}
}

type VelocityRequest struct {
	UserId        string  `json:"user_id"`
	Amount        float64 `json:"amount"`
	TimestampMs   int64   `json:"timestamp_ms"`
	WindowSeconds int32   `json:"window_seconds"`
	TransactionId string  `json:"transaction_id"`
}

type VelocityResponse struct {
	Allowed          bool    `json:"allowed"`
	TransactionCount int32   `json:"transaction_count"`
	TotalSpend       float64 `json:"total_spend"`
	RemainingQuota   int32   `json:"remaining_quota"`
}

func (c *VelocityClient) CheckVelocity(ctx context.Context, userID string, amount float64, transactionID string, windowSeconds int32) (*VelocityResponse, error) {
	if c.conn == nil {
		return nil, fmt.Errorf("velocity client not initialized - call Init() first")
	}

	state := c.conn.GetState()
	slog.Info("CheckVelocity: connection state", "state", state)

	if state != connectivity.Ready {
		slog.Warn("CheckVelocity: connection not ready, attempting reconnect", "current_state", state)
		if err := c.Connect(ctx); err != nil {
			return nil, fmt.Errorf("velocity reconnect failed: %w", err)
		}
	}

	req := &VelocityRequest{
		UserId:        userID,
		Amount:        amount,
		TimestampMs:   time.Now().UnixMilli(),
		WindowSeconds: windowSeconds,
		TransactionId: transactionID,
	}

	resp := &VelocityResponse{}
	err := c.conn.Invoke(ctx, "/vigilant.VelocityService/CheckVelocity", req, resp)
	if err != nil {
		return nil, fmt.Errorf("rpc error: %w", err)
	}

	return resp, nil
}

func (c *VelocityClient) Close() error {
	if c.conn != nil {
		return c.conn.Close()
	}
	return nil
}
