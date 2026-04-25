package proto

import (
	"context"
	"net"

	"google.golang.org/grpc"
)

const (
	VelocityService_CheckVelocity_FullMethodName = "/vigilant.VelocityService/CheckVelocity"
)

type VelocityRequest struct {
	UserId        string  `protobuf:"bytes,1,opt,name=user_id,json=userId" json:"user_id"`
	Amount        float64 `protobuf:"fixed64,2,opt,name=amount" json:"amount"`
	TimestampMs   int64   `protobuf:"varint,3,opt,name=timestamp_ms,json=timestampMs" json:"timestamp_ms"`
	WindowSeconds int32   `protobuf:"varint,4,opt,name=window_seconds,json=windowSeconds" json:"window_seconds"`
	TransactionId string  `protobuf:"bytes,5,opt,name=transaction_id,json=transactionId" json:"transaction_id"`
}

func (x *VelocityRequest) Reset() {
	*x = VelocityRequest{}
}

func (x *VelocityRequest) ProtoMessage() {}

func (x *VelocityRequest) GetUserId() string {
	return x.UserId
}

func (x *VelocityRequest) GetAmount() float64 {
	return x.Amount
}

func (x *VelocityRequest) GetTimestampMs() int64 {
	return x.TimestampMs
}

func (x *VelocityRequest) GetWindowSeconds() int32 {
	return x.WindowSeconds
}

func (x *VelocityRequest) GetTransactionId() string {
	return x.TransactionId
}

type VelocityResponse struct {
	Allowed          bool    `protobuf:"varint,1,opt,name=allowed" json:"allowed"`
	TransactionCount int32   `protobuf:"varint,2,opt,name=transaction_count,json=transactionCount" json:"transaction_count"`
	TotalSpend       float64 `protobuf:"fixed64,3,opt,name=total_spend,json=totalSpend" json:"total_spend"`
	RemainingQuota   int32   `protobuf:"varint,4,opt,name=remaining_quota,json=remainingQuota" json:"remaining_quota"`
}

func (x *VelocityResponse) Reset() {
	*x = VelocityResponse{}
}

func (x *VelocityResponse) ProtoMessage() {}

func (x *VelocityResponse) GetAllowed() bool {
	return x.Allowed
}

func (x *VelocityResponse) GetTransactionCount() int32 {
	return x.TransactionCount
}

func (x *VelocityResponse) GetTotalSpend() float64 {
	return x.TotalSpend
}

func (x *VelocityResponse) GetRemainingQuota() int32 {
	return x.RemainingQuota
}

type VelocityServiceClient interface {
	CheckVelocity(ctx context.Context, in *VelocityRequest, opts ...grpc.CallOption) (*VelocityResponse, error)
}

type velocityServiceClient struct {
	cc grpc.ClientConnInterface
}

func NewVelocityServiceClient(cc grpc.ClientConnInterface) VelocityServiceClient {
	return &velocityServiceClient{cc}
}

func (c *velocityServiceClient) CheckVelocity(ctx context.Context, in *VelocityRequest, opts ...grpc.CallOption) (*VelocityResponse, error) {
	out := new(VelocityResponse)
	err := c.cc.Invoke(ctx, VelocityService_CheckVelocity_FullMethodName, in, out, opts...)
	if err != nil {
		return nil, err
	}
	return out, nil
}

type VelocityServiceServer interface {
	CheckVelocity(context.Context, *VelocityRequest) (*VelocityResponse, error)
}

func RegisterVelocityServiceServer(s *grpc.Server, srv VelocityServiceServer) {
	s.RegisterService(&_VelocityService_serviceDesc, srv)
}

var _VelocityService_serviceDesc = grpc.ServiceDesc{
	ServiceName: "vigilant.VelocityService",
	HandlerType: (*VelocityServiceServer)(nil),
	Methods: []grpc.MethodDesc{
		{
			MethodName: "CheckVelocity",
			Handler:    _VelocityService_CheckVelocity_Handler,
		},
	},
	Streams:  []grpc.StreamDesc{},
	Metadata: "velocity.proto",
}

func _VelocityService_CheckVelocity_Handler(srv interface{}, ctx context.Context, dec func(interface{}) error, interceptor grpc.UnaryServerInterceptor) (interface{}, error) {
	in := new(VelocityRequest)
	if err := dec(in); err != nil {
		return nil, err
	}
	if interceptor == nil {
		return srv.(VelocityServiceServer).CheckVelocity(ctx, in)
	}
	info := &grpc.UnaryServerInfo{
		Server:     srv,
		FullMethod: VelocityService_CheckVelocity_FullMethodName,
	}
	handler := func(ctx context.Context, req interface{}) (interface{}, error) {
		return srv.(VelocityServiceServer).CheckVelocity(ctx, req.(*VelocityRequest))
	}
	return interceptor(ctx, in, info, handler)
}

func ListenTCP(addr string) (net.Listener, error) {
	return net.Listen("tcp", addr)
}
