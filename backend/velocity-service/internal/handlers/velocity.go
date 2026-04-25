package handlers

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/vigilant/velocity-service/internal/cache"
	pb "github.com/vigilant/velocity-service/proto"
)

type VelocityHandler struct {
	client *cache.VelocityClient
}

func NewVelocityHandler(client *cache.VelocityClient) *VelocityHandler {
	return &VelocityHandler{client: client}
}

func (h *VelocityHandler) CheckVelocity(ctx context.Context, req *pb.VelocityRequest) (*pb.VelocityResponse, error) {
	log.Printf("CheckVelocity called with: %+v", req)

	windowSec := req.WindowSeconds
	if windowSec <= 0 {
		windowSec = 900
	}

	txID := req.TransactionId
	if txID == "" {
		txID = fmt.Sprintf("%s-%d", req.UserId, time.Now().UnixMilli())
	}

	allowed, count, spend, err := h.client.CheckVelocity(ctx, req.UserId, req.Amount, txID, windowSec, 0)
	if err != nil {
		return nil, err
	}

	quota := h.client.Limit() - count

	return &pb.VelocityResponse{
		Allowed:          allowed,
		TransactionCount: count,
		TotalSpend:       spend,
		RemainingQuota:   quota,
	}, nil
}
