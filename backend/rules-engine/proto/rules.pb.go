package proto

import (
	"context"
	"net"

	"google.golang.org/grpc"
)

type EvaluateRequest struct {
	TransactionId string
	UserId        string
	Amount        float64
	Currency      string
	DeviceId      string
	Features      *Features
}

type Features struct {
	TotalSpent30D            float64
	TransactionCount24H      int32
	AccountAgeDays           int32
	HistoricalChargebackRate float64
	IsNewProfile             bool
}

type EvaluateResponse struct {
	TransactionId  string
	Decision       Decision
	RiskScore      int32
	TriggeredRules []*RuleTrigger
}

type RuleTrigger struct {
	RuleId   string
	RuleName string
	Severity Severity
	Reason   string
}

type Decision int32
type Severity int32
type Action int32

type decisionEnum Decision
type severityEnum Severity

const (
	DecisionAllow     decisionEnum = 0
	DecisionChallenge decisionEnum = 1
	DecisionReview    decisionEnum = 2
	DecisionBlock     decisionEnum = 3
	SeverityLow       severityEnum = 0
	SeverityMedium    severityEnum = 1
	SeverityHigh      severityEnum = 2
	SeverityCritical  severityEnum = 3
)

func (x Severity) Score() int {
	switch x {
	case Severity(0):
		return 10
	case Severity(1):
		return 25
	case Severity(2):
		return 50
	case Severity(3):
		return 100
	default:
		return 0
	}
}

type RulesEngineService interface {
	Evaluate(context.Context, *EvaluateRequest) (*EvaluateResponse, error)
}

type rulesEngineServer struct {
	RulesEngineService
}

func (s *rulesEngineServer) Evaluate(ctx context.Context, req *EvaluateRequest) (*EvaluateResponse, error) {
	return s.RulesEngineService.Evaluate(ctx, req)
}

func RegisterRulesEngineServer(s *grpc.Server, srv RulesEngineService) {
	s.RegisterService(&_RulesEngine_serviceDesc, srv)
}

var _RulesEngine_serviceDesc = grpc.ServiceDesc{
	ServiceName: "vigilant.RulesEngine",
	HandlerType: (*RulesEngineService)(nil),
	Metadata:    "rules.proto",
}

func ListenTCP(addr string) (net.Listener, error) {
	return net.Listen("tcp", addr)
}

const (
	Evaluate_FullMethodName = "/vigilant.RulesEngine/Evaluate"
)
