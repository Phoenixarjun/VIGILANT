package proto

import (
	"context"

	"google.golang.org/grpc"
)

// Decision Enums
type Decision int32

const (
	Decision_ALLOW     Decision = 0
	Decision_CHALLENGE Decision = 1
	Decision_REVIEW    Decision = 2
	Decision_BLOCK     Decision = 3
)

// Severity Enums
type Severity int32

const (
	Severity_LOW      Severity = 0
	Severity_MEDIUM   Severity = 1
	Severity_HIGH     Severity = 2
	Severity_CRITICAL Severity = 3
)

type Features struct {
	TotalSpent30D            float64 `json:"total_spent_30d"`
	TransactionCount24H      int32   `json:"transaction_count_24h"`
	AccountAgeDays           int32   `json:"account_age_days"`
	HistoricalChargebackRate float64 `json:"historical_chargeback_rate"`
	IsNewProfile             bool    `json:"is_new_profile"`
}

type EvaluateRequest struct {
	TransactionId string    `protobuf:"bytes,1,opt,name=transaction_id,json=transactionId,proto3" json:"transaction_id,omitempty"`
	UserId        string    `protobuf:"bytes,2,opt,name=user_id,json=userId,proto3" json:"user_id,omitempty"`
	Amount        float64   `protobuf:"fixed64,3,opt,name=amount,proto3" json:"amount,omitempty"`
	Currency      string    `protobuf:"bytes,4,opt,name=currency,proto3" json:"currency,omitempty"`
	DeviceId      string    `protobuf:"bytes,5,opt,name=device_id,json=deviceId,proto3" json:"device_id,omitempty"`
	Features      *Features `protobuf:"bytes,10,opt,name=features,proto3" json:"features,omitempty"`
	TenantId      string `protobuf:"bytes,11,opt,name=tenant_id,json=tenantId,proto3" json:"tenant_id,omitempty"`
}

func (x *EvaluateRequest) GetTransactionId() string {
	if x != nil {
		return x.TransactionId
	}
	return ""
}

func (x *EvaluateRequest) GetUserId() string {
	if x != nil {
		return x.UserId
	}
	return ""
}

func (x *EvaluateRequest) GetAmount() float64 {
	if x != nil {
		return x.Amount
	}
	return 0
}

func (x *EvaluateRequest) GetCurrency() string {
	if x != nil {
		return x.Currency
	}
	return ""
}

func (x *EvaluateRequest) GetDeviceId() string {
	if x != nil {
		return x.DeviceId
	}
	return ""
}

func (x *EvaluateRequest) GetFeatures() *Features {
	if x != nil {
		return x.Features
	}
	return nil
}

func (x *EvaluateRequest) GetTenantId() string {
	if x != nil {
		return x.TenantId
	}
	return ""
}

type RuleTrigger struct {
	RuleId   string   `json:"rule_id"`
	RuleName string   `json:"rule_name"`
	Severity Severity `json:"severity"`
	Reason   string   `json:"reason"`
}

type EvaluateResponse struct {
	TransactionId  string         `json:"transaction_id"`
	Decision       Decision       `json:"decision"`
	RiskScore      int32          `json:"risk_score"`
	TriggeredRules []*RuleTrigger `json:"triggered_rules"`
	EvaluatedAt    int64          `json:"evaluated_at"`
}

// gRPC Service Definition
type RulesEngineServer interface {
	Evaluate(context.Context, *EvaluateRequest) (*EvaluateResponse, error)
}

func RegisterRulesEngineServer(s *grpc.Server, srv RulesEngineServer) {
	s.RegisterService(&_RulesEngine_serviceDesc, srv)
}

var _RulesEngine_serviceDesc = grpc.ServiceDesc{
	ServiceName: "vigilant.RulesEngine",
	HandlerType: (*RulesEngineServer)(nil),
	Methods: []grpc.MethodDesc{
		{
			MethodName: "Evaluate",
			Handler:    _RulesEngine_Evaluate_Handler,
		},
	},
	Streams:  []grpc.StreamDesc{},
	Metadata: "rules.proto",
}

func _RulesEngine_Evaluate_Handler(srv interface{}, ctx context.Context, dec func(interface{}) error, interceptor grpc.UnaryServerInterceptor) (interface{}, error) {
	in := new(EvaluateRequest)
	if err := dec(in); err != nil {
		return nil, err
	}
	if interceptor == nil {
		return srv.(RulesEngineServer).Evaluate(ctx, in)
	}
	info := &grpc.UnaryServerInfo{
		Server:     srv,
		FullMethod: "/vigilant.RulesEngine/Evaluate",
	}
	handler := func(ctx context.Context, req interface{}) (interface{}, error) {
		return srv.(RulesEngineServer).Evaluate(ctx, req.(*EvaluateRequest))
	}
	return interceptor(ctx, in, info, handler)
}
