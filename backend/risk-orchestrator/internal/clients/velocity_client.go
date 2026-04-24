package clients

import (
	"context"
	"fmt"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"

	pb "github.com/vigilant/risk-orchestrator/proto"
)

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
		grpc.WithBlock(),
		grpc.WithTimeout(50 * time.Millisecond),
	}

	conn, err := grpc.DialContext(ctx, c.addr, opts...)
	if err != nil {
		return fmt.Errorf("failed to connect to velocity service: %w", err)
	}

	c.conn = conn
	return nil
}

func (c *VelocityClient) CheckVelocity(ctx context.Context, userID string, amount float64, transactionID string, windowSeconds int32) (*pb.VelocityResponse, error) {
	if c.conn == nil {
		if err := c.Connect(ctx); err != nil {
			return nil, err
		}
	}

	client := pb.NewVelocityServiceClient(c.conn)

	req := &pb.VelocityRequest{
		UserId:        userID,
		Amount:        amount,
		TimestampMs:   time.Now().UnixMilli(),
		WindowSeconds: windowSeconds,
		TransactionId: transactionID,
	}

	return client.CheckVelocity(ctx, req)
}

func (c *VelocityClient) Close() error {
	if c.conn != nil {
		return c.conn.Close()
	}
	return nil
}
