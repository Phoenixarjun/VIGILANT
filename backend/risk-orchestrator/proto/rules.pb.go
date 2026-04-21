package proto

import (
	"context"
	"fmt"

	"google.golang.org/grpc"
	"google.golang.org/protobuf/types/known/timestamppb"
)

const (
	RulesEngine_Evaluate_FullMethodName = "/vigilant.RulesEngine/Evaluate"
)

type Decision int32

const (
	Decision_ALLOW     Decision = 0
	Decision_CHALLENGE Decision = 1
	Decision_REVIEW    Decision = 2
	Decision_BLOCK     Decision = 3
)

func (x Decision) String() string {
	return [...]string{"ALLOW", "CHALLENGE", "REVIEW", "BLOCK"}[x]
}

type Severity int32

const (
	Severity_LOW      Severity = 0
	Severity_MEDIUM   Severity = 1
	Severity_HIGH     Severity = 2
	Severity_CRITICAL Severity = 3
)

func (x Severity) String() string {
	return [...]string{"LOW", "MEDIUM", "HIGH", "CRITICAL"}[x]
}

type Action int32

const (
	Action_ALLOW_ACTION     Action = 0
	Action_CHALLENGE_ACTION Action = 1
	Action_REVIEW_ACTION    Action = 2
	Action_BLOCK_ACTION     Action = 3
)

func (x Action) String() string {
	return [...]string{"ALLOW_ACTION", "CHALLENGE_ACTION", "REVIEW_ACTION", "BLOCK_ACTION"}[x]
}

type EvaluateRequest struct {
	TransactionId string    `protobuf:"bytes,1,opt,name=transaction_id,json=transactionId"`
	UserId        string    `protobuf:"bytes,2,opt,name=user_id,json=userId"`
	Amount        float64   `protobuf:"fixed64,3,opt,name=amount"`
	Currency      string    `protobuf:"bytes,4,opt,name=currency"`
	DeviceId      string    `protobuf:"bytes,5,opt,name=device_id,json=deviceId"`
	Features      *Features `protobuf:"bytes,10,opt,name=features"`
}

func (x *EvaluateRequest) Reset() {
	*x = EvaluateRequest{}
}

func (x *EvaluateRequest) String() string {
	return fmt.Sprintf("{TransactionId:%s, UserId:%s, Amount:%.2f, Currency:%s, DeviceId:%s}",
		x.TransactionId, x.UserId, x.Amount, x.Currency, x.DeviceId)
}

func (x *EvaluateRequest) ProtoMessage() {}

func (x *EvaluateRequest) GetTransactionId() string {
	return x.TransactionId
}

func (x *EvaluateRequest) GetUserId() string {
	return x.UserId
}

func (x *EvaluateRequest) GetAmount() float64 {
	return x.Amount
}

func (x *EvaluateRequest) GetCurrency() string {
	return x.Currency
}

func (x *EvaluateRequest) GetDeviceId() string {
	return x.DeviceId
}

func (x *EvaluateRequest) GetFeatures() *Features {
	return x.Features
}

type Features struct {
	TotalSpent30D            float64 `protobuf:"fixed64,1,opt,name=total_spent_30d,json=totalSpent30d"`
	TransactionCount24H      int32   `protobuf:"varint,2,opt,name=transaction_count_24h,json=transactionCount24h"`
	AccountAgeDays           int32   `protobuf:"varint,3,opt,name=account_age_days,json=accountAgeDays"`
	HistoricalChargebackRate float64 `protobuf:"fixed64,4,opt,name=historical_chargeback_rate,json=historicalChargebackRate"`
	IsNewProfile             bool    `protobuf:"varint,5,opt,name=is_new_profile,json=isNewProfile"`
}

func (x *Features) Reset() {
	*x = Features{}
}

func (x *Features) String() string {
	return fmt.Sprintf("{TotalSpent30D:%.2f, TransactionCount24H:%d, AccountAgeDays:%d, HistoricalChargebackRate:%.2f, IsNewProfile:%v}",
		x.TotalSpent30D, x.TransactionCount24H, x.AccountAgeDays, x.HistoricalChargebackRate, x.IsNewProfile)
}

func (x *Features) ProtoMessage() {}

func (x *Features) GetTotalSpent30D() float64 {
	return x.TotalSpent30D
}

func (x *Features) GetTransactionCount24H() int32 {
	return x.TransactionCount24H
}

func (x *Features) GetAccountAgeDays() int32 {
	return x.AccountAgeDays
}

func (x *Features) GetHistoricalChargebackRate() float64 {
	return x.HistoricalChargebackRate
}

func (x *Features) GetIsNewProfile() bool {
	return x.IsNewProfile
}

type EvaluateResponse struct {
	TransactionId  string                 `protobuf:"bytes,1,opt,name=transaction_id,json=transactionId"`
	Decision       Decision               `protobuf:"varint,2,opt,name=decision,enum=vigilant.Decision"`
	RiskScore      int32                  `protobuf:"varint,3,opt,name=risk_score,json=riskScore"`
	TriggeredRules []*RuleTrigger         `protobuf:"bytes,4,rep,name=triggered_rules,json=triggeredRules"`
	EvaluatedAt    *timestamppb.Timestamp `protobuf:"bytes,5,opt,name=evaluated_at,json=evaluatedAt"`
}

func (x *EvaluateResponse) Reset() {
	*x = EvaluateResponse{}
}

func (x *EvaluateResponse) String() string {
	return fmt.Sprintf("{TransactionId:%s, Decision:%s, RiskScore:%d, TriggeredRules:%v, EvaluatedAt:%v}",
		x.TransactionId, x.Decision, x.RiskScore, x.TriggeredRules, x.EvaluatedAt)
}

func (x *EvaluateResponse) ProtoMessage() {}

func (x *EvaluateResponse) GetTransactionId() string {
	return x.TransactionId
}

func (x *EvaluateResponse) GetDecision() Decision {
	return x.Decision
}

func (x *EvaluateResponse) GetRiskScore() int32 {
	return x.RiskScore
}

func (x *EvaluateResponse) GetTriggeredRules() []*RuleTrigger {
	return x.TriggeredRules
}

func (x *EvaluateResponse) GetEvaluatedAt() *timestamppb.Timestamp {
	return x.EvaluatedAt
}

type RuleTrigger struct {
	RuleId   string   `protobuf:"bytes,1,opt,name=rule_id,json=ruleId"`
	RuleName string   `protobuf:"bytes,2,opt,name=rule_name,json=ruleName"`
	Severity Severity `protobuf:"varint,3,opt,name=severity,enum=vigilant.Severity"`
	Reason   string   `protobuf:"bytes,4,opt,name=reason"`
}

func (x *RuleTrigger) Reset() {
	*x = RuleTrigger{}
}

func (x *RuleTrigger) String() string {
	return fmt.Sprintf("{RuleId:%s, RuleName:%s, Severity:%s, Reason:%s}",
		x.RuleId, x.RuleName, x.Severity, x.Reason)
}

func (x *RuleTrigger) ProtoMessage() {}

func (x *RuleTrigger) GetRuleId() string {
	return x.RuleId
}

func (x *RuleTrigger) GetRuleName() string {
	return x.RuleName
}

func (x *RuleTrigger) GetSeverity() Severity {
	return x.Severity
}

func (x *RuleTrigger) GetReason() string {
	return x.Reason
}

type RulesEngineClient interface {
	Evaluate(ctx context.Context, in *EvaluateRequest, opts ...grpc.CallOption) (*EvaluateResponse, error)
}

type rulesEngineClient struct {
	cc grpc.ClientConnInterface
}

func NewRulesEngineClient(cc grpc.ClientConnInterface) RulesEngineClient {
	return &rulesEngineClient{cc}
}

func (c *rulesEngineClient) Evaluate(ctx context.Context, in *EvaluateRequest, opts ...grpc.CallOption) (*EvaluateResponse, error) {
	out := new(EvaluateResponse)
	err := c.cc.Invoke(ctx, RulesEngine_Evaluate_FullMethodName, in, out, opts...)
	if err != nil {
		return nil, err
	}
	return out, nil
}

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
	Metadata: "proto/rules.proto",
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
		FullMethod: RulesEngine_Evaluate_FullMethodName,
	}
	handler := func(ctx context.Context, req interface{}) (interface{}, error) {
		return srv.(RulesEngineServer).Evaluate(ctx, req.(*EvaluateRequest))
	}
	return interceptor(ctx, in, info, handler)
}
