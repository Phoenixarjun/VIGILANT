package engine

import (
	"context"
	"fmt"
	"time"

	"github.com/vigilant/rules-engine/internal/domain"
	proto "github.com/vigilant/rules-engine/proto"
)

type Evaluator struct {
	cache *RuleCache
}

func NewEvaluator(cache *RuleCache) *Evaluator {
	return &Evaluator{cache: cache}
}

func (e *Evaluator) Evaluate(ctx context.Context, req *proto.EvaluateRequest) (*proto.EvaluateResponse, error) {
	tenantID := req.TenantId
	if tenantID == "" {
		tenantID = "global"
	}

	rules := e.cache.Get(tenantID)
	
	totalScore := int32(0)
	var triggered []*proto.RuleTrigger

	// FIX: Do NOT short-circuit. Evaluate ALL rules for the tenant.
	for _, rule := range rules {
		cond, err := rule.Condition()
		if err != nil {
			continue
		}

		if evaluateCondition(req.Amount, req.Features, *cond) {
			totalScore += int32(rule.ScoreModifier)
			triggered = append(triggered, &proto.RuleTrigger{
				RuleId:   rule.ID,
				RuleName: rule.Name,
				Severity: scoreToSeverity(rule.ScoreModifier),
				Reason:   fmt.Sprintf("Rule triggered: %s (+%d)", rule.Name, rule.ScoreModifier),
			})
		}
	}

	// Final Decision Logic
	var decision proto.Decision
	switch {
	case totalScore >= 100:
		decision = proto.Decision_BLOCK
	case totalScore >= 50:
		decision = proto.Decision_CHALLENGE
	default:
		decision = proto.Decision_ALLOW
	}

	return &proto.EvaluateResponse{
		TransactionId:  req.TransactionId,
		Decision:       decision,
		RiskScore:      totalScore,
		TriggeredRules: triggered,
		EvaluatedAt:    time.Now().UnixMilli(),
	}, nil
}

func scoreToSeverity(score int) proto.Severity {
	switch {
	case score >= 100:
		return proto.Severity_CRITICAL
	case score >= 50:
		return proto.Severity_MEDIUM
	default:
		return proto.Severity_LOW
	}
}

func evaluateCondition(amount float64, features *proto.Features, cond domain.Condition) bool {
	if features == nil {
		return false
	}
	
	var fieldValue interface{}

	switch cond.Field {
	case "amount":
		fieldValue = amount
	case "total_spent_30d":
		fieldValue = features.TotalSpent30D
	case "transaction_count_24h":
		fieldValue = features.TransactionCount24H
	case "account_age_days":
		fieldValue = features.AccountAgeDays
	case "historical_chargeback_rate":
		fieldValue = features.HistoricalChargebackRate
	case "is_new_profile":
		fieldValue = features.IsNewProfile
	default:
		return false
	}

	val := toFloat(fieldValue)
	condVal := toFloat(cond.Value)

	switch cond.Operator {
	case "eq":
		return val == condVal
	case "neq":
		return val != condVal
	case "gt":
		return val > condVal
	case "gte":
		return val >= condVal
	case "lt":
		return val < condVal
	case "lte":
		return val <= condVal
	default:
		return false
	}
}

func toFloat(v interface{}) float64 {
	switch val := v.(type) {
	case float64:
		return val
	case float32:
		return float64(val)
	case int:
		return float64(val)
	case int32:
		return float64(val)
	case int64:
		return float64(val)
	default:
		return 0
	}
}
