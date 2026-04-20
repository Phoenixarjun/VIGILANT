package proto

import (
	"context"
	"net"

	"google.golang.org/grpc"
)

type VelocityRequest struct {
	UserId        string
	Amount        float64
	TimestampMs   int64
	WindowSeconds int32
	TransactionId string
}

type VelocityResponse struct {
	Allowed          bool
	TransactionCount int32
	TotalSpend       float64
	RemainingQuota   int32
}

type VelocityService interface {
	CheckVelocity(context.Context, *VelocityRequest) (*VelocityResponse, error)
}

type velocityServiceServer struct {
	VelocityService
}

func (s *velocityServiceServer) CheckVelocity(ctx context.Context, req *VelocityRequest) (*VelocityResponse, error) {
	return s.VelocityService.CheckVelocity(ctx, req)
}

func RegisterVelocityServiceServer(s *grpc.Server, srv VelocityService) {
	s.RegisterService(&_VelocityService_serviceDesc, srv)
}

var _VelocityService_serviceDesc = grpc.ServiceDesc{
	ServiceName: "vigilant.VelocityService",
	HandlerType: (*VelocityService)(nil),
	Metadata:    "velocity.proto",
}

func ListenTCP(addr string) (net.Listener, error) {
	return net.Listen("tcp", addr)
}
