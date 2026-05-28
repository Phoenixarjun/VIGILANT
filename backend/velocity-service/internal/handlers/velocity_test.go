package handlers

import (
	"context"
	"testing"

	"github.com/alicebob/miniredis/v2"
	"github.com/stretchr/testify/assert"
	"github.com/vigilant/velocity-service/internal/cache"
	pb "github.com/vigilant/velocity-service/proto"
)

func TestVelocityService_Comprehensive(t *testing.T) {
	// 1. Start MiniRedis
	mr, err := miniredis.Run()
	assert.NoError(t, err)
	defer mr.Close()

	// 2. Initialize real Cache VelocityClient against miniredis
	redisURL := "redis://" + mr.Addr()
	cacheClient, err := cache.NewVelocityClient(redisURL, 3, 60)
	assert.NoError(t, err)
	defer cacheClient.Close()

	// Verify helpers
	assert.Equal(t, int32(3), cacheClient.Limit())
	assert.Equal(t, int32(60), cacheClient.WindowSec())

	// 3. Initialize Handler
	handler := NewVelocityHandler(cacheClient)

	// A. Table-Driven Tests for CheckVelocity Handler
	tests := []struct {
		name           string
		req            *pb.VelocityRequest
		expectedError  bool
		expectedAllow  bool
		expectedCount  int32
		expectedSpend  float64
	}{
		{
			name: "First transaction - ALLOW",
			req: &pb.VelocityRequest{
				UserId:        "user1",
				Amount:        100.50,
				TransactionId: "tx1",
				WindowSeconds: 60,
			},
			expectedError:  false,
			expectedAllow:  true,
			expectedCount:  1,
			expectedSpend:  100.50,
		},
		{
			name: "Second transaction - ALLOW",
			req: &pb.VelocityRequest{
				UserId:        "user1",
				Amount:        50.00,
				TransactionId: "tx2",
				WindowSeconds: 60,
			},
			expectedError:  false,
			expectedAllow:  true,
			expectedCount:  2,
			expectedSpend:  150.50,
		},
		{
			name: "Default window and transaction ID - ALLOW",
			req: &pb.VelocityRequest{
				UserId:        "user1",
				Amount:        10.00,
				TransactionId: "",
				WindowSeconds: 0,
			},
			expectedError:  false,
			expectedAllow:  true,
			expectedCount:  3,
			expectedSpend:  160.50,
		},
		{
			name: "Fourth transaction (Limit Exceeded) - BLOCK",
			req: &pb.VelocityRequest{
				UserId:        "user1",
				Amount:        20.00,
				TransactionId: "tx4",
				WindowSeconds: 60,
			},
			expectedError:  false,
			expectedAllow:  false, // Exceeded limit of 3
			expectedCount:  3,     // Transaction is not added
			expectedSpend:  0.0,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			resp, err := handler.CheckVelocity(context.Background(), tt.req)
			if tt.expectedError {
				assert.Error(t, err)
			} else {
				assert.NoError(t, err)
				assert.NotNil(t, resp)
				assert.Equal(t, tt.expectedAllow, resp.Allowed)
				assert.Equal(t, tt.expectedCount, resp.TransactionCount)
				assert.Equal(t, tt.expectedSpend, resp.TotalSpend)
			}
		})
	}
}

func TestVelocityClient_Errors(t *testing.T) {
	// A. Parse address error
	_, err := cache.NewVelocityClient("redis://invalid-url-format/extra/path", 5, 60)
	assert.Error(t, err)

	// B. Connect failure
	_, err = cache.NewVelocityClient("redis://127.0.0.1:9999", 5, 60)
	assert.Error(t, err)
}
