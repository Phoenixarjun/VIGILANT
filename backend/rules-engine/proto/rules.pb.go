package proto

import (
	"context"
	"net"

	"google.golang.org/grpc"
)

type EvaluateRequest struct {
	TransactionId string    `json:"transaction_id"`
	UserId        string    `json:"user_id"`
	Amount        float64   `json:"amount"`
	Currency      string    `json:"currency"`
	DeviceId      string    `json:"device_id"`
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

type RuleTrigger struct {
	RuleId   string `json:"rule_id"`
	RuleName string `json:"rule_name"`
	Severity string `json:"severity"`
	Reason   string `json:"reason"`
}

type Decision string
type Severity string
type Action string

const (
	DecisionAllow     Decision = "ALLOW"
	DecisionChallenge Decision = "CHALLENGE"
	DecisionBlock     Decision = "BLOCK"
)

const (
	SeverityInfo     Severity = "INFO"
	SeverityWarning  Severity = "WARNING"
	SeverityCritical Severity = "CRITICAL"
)

type RulesEngineServer interface {
	Evaluate(context.Context, *EvaluateRequest) (*EvaluateResponse, error)
}

type rulesEngineServer struct {
	RulesEngineServer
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

func ListenTCP(addr string) (net.Listener, error) {
	return net.Listen("tcp", addr)
}
