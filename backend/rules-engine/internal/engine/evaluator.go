package engine

import (
	"context"
	"fmt"

	"github.com/vigilant/rules-engine/internal/domain"
	proto "github.com/vigilant/rules-engine/proto"

	"golang.org/x/sync/errgroup"
)

var ErrShortCircuit = fmt.Errorf("short_circuit")

type Evaluator struct {
	rules domain.RulesByCategory
}

func NewEvaluator(rules domain.RulesByCategory) *Evaluator {
	return &Evaluator{rules: rules}
}

func (e *Evaluator) Evaluate(ctx context.Context, req *proto.EvaluateRequest) (*proto.EvaluateResponse, error) {
	amount := req.Amount
	features := req.Features
	riskScore := 0
	var triggeredRules []*proto.RuleTrigger
	decision := proto.Decision(0)

	ctx, cancel := context.WithCancel(ctx)
	defer cancel()

	eg, ctx := errgroup.WithContext(ctx)

	results := make(chan *categoryResult, len(e.rules))

	for category, rules := range e.rules {
		category := category
		rules := rules
		eg.Go(func() error {
			select {
			case <-ctx.Done():
				return ctx.Err()
			default:
				result := e.evaluateCategory(amount, features, category, rules)
				results <- result
				return nil
			}
		})
	}

	go func() {
		eg.Wait()
		close(results)
	}()

	for result := range results {
		for _, trigger := range result.triggered {
			triggeredRules = append(triggeredRules, trigger)
			riskScore += int(trigger.Severity.Score())
		}

		if result.forcedBlock {
			cancel()
			decision = proto.Decision(3)
			return &proto.EvaluateResponse{
				TransactionId:  req.TransactionId,
				Decision:       decision,
				RiskScore:      int32(riskScore),
				TriggeredRules: triggeredRules,
			}, nil
		}
	}

	if riskScore >= 100 {
		decision = proto.Decision(3)
	} else if riskScore >= 50 {
		decision = proto.Decision(2)
	} else if riskScore >= 25 {
		decision = proto.Decision(1)
	}

	return &proto.EvaluateResponse{
		TransactionId:  req.TransactionId,
		Decision:       decision,
		RiskScore:      int32(riskScore),
		TriggeredRules: triggeredRules,
	}, nil
}

type categoryResult struct {
	triggered   []*proto.RuleTrigger
	forcedBlock bool
}

func (e *Evaluator) evaluateCategory(amount float64, features *proto.Features, category string, rules []domain.Rule) *categoryResult {
	result := &categoryResult{}

	for _, rule := range rules {
		if e.evaluateCondition(amount, features, rule.Condition) {
			trigger := &proto.RuleTrigger{
				RuleId:   rule.ID,
				RuleName: rule.Name,
				Severity: proto.Severity(rule.Severity),
				Reason:   rule.Description,
			}
			result.triggered = append(result.triggered, trigger)

			if rule.Action.IsBlock() {
				result.forcedBlock = true
				return result
			}
		}
	}

	return result
}

func (e *Evaluator) evaluateCondition(amount float64, features *proto.Features, cond domain.Condition) bool {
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

	switch cond.Operator {
	case "eq":
		return fieldValue == cond.Value
	case "neq":
		return fieldValue != cond.Value
	case "gt":
		return toFloat(fieldValue) > toFloat(cond.Value)
	case "gte":
		return toFloat(fieldValue) >= toFloat(cond.Value)
	case "lt":
		return toFloat(fieldValue) < toFloat(cond.Value)
	case "lte":
		return toFloat(fieldValue) <= toFloat(cond.Value)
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
	default:
		return 0
	}
}
