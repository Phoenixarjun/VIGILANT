package engine_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
	"github.com/stretchr/testify/assert"
	"github.com/vigilant/rules-engine/internal/domain"
	"github.com/vigilant/rules-engine/internal/engine"
	"github.com/vigilant/rules-engine/internal/handlers"
	proto "github.com/vigilant/rules-engine/proto"
)

type mockRulesRepo struct {
	loadFunc func() (domain.RulesByTenant, error)
}

func (m *mockRulesRepo) LoadAllRules() (domain.RulesByTenant, error) {
	return m.loadFunc()
}

func TestRulesEngine_DomainHelpers(t *testing.T) {
	// TableName
	var rule domain.Rule
	assert.Equal(t, "rules", rule.TableName())

	// IsBlock
	assert.True(t, domain.ActionBlock.IsBlock())
	assert.False(t, domain.ActionAllow.IsBlock())
}

func TestRulesEngine_Comprehensive(t *testing.T) {
	cache := engine.NewRuleCache()

	// 1. Setup mock rules
	rules := domain.RulesByTenant{
		"global": []domain.Rule{
			{
				ID:            "R_GLOBAL_1",
				Name:          "Global High Amount Check",
				ConditionJSON: `{"field":"amount", "operator":"gt", "value":1000}`,
				ScoreModifier: 120, // Critical (>100) -> Block
			},
		},
		"tenant-1": []domain.Rule{
			{
				ID:            "R1",
				Name:          "Tenant-1 High Chargeback",
				ConditionJSON: `{"field":"historical_chargeback_rate", "operator":"gte", "value":0.05}`,
				ScoreModifier: 60, // Medium (>50) -> Challenge
			},
			{
				ID:            "R2",
				Name:          "Tenant-1 New Account",
				ConditionJSON: `{"field":"account_age_days", "operator":"lt", "value":7}`,
				ScoreModifier: 10, // Low -> Allow
			},
			{
				ID:            "R3",
				Name:          "Tenant-1 Invalid Operator",
				ConditionJSON: `{"field":"is_new_profile", "operator":"invalid", "value":true}`,
				ScoreModifier: 10,
			},
			{
				ID:            "R4",
				Name:          "Tenant-1 Invalid JSON",
				ConditionJSON: `{invalid-json`,
				ScoreModifier: 10,
			},
		},
		"tenant-operators": []domain.Rule{
			{
				ID:            "OP_EQ",
				Name:          "Equal Check",
				ConditionJSON: `{"field":"transaction_count_24h", "operator":"eq", "value":5}`,
				ScoreModifier: 10,
			},
			{
				ID:            "OP_NEQ",
				Name:          "Not Equal Check",
				ConditionJSON: `{"field":"total_spent_30d", "operator":"neq", "value":500}`,
				ScoreModifier: 10,
			},
			{
				ID:            "OP_LTE",
				Name:          "Less Than Equal Check",
				ConditionJSON: `{"field":"is_new_profile", "operator":"lte", "value":1}`,
				ScoreModifier: 10,
			},
			{
				ID:            "OP_LTE_FALSE",
				Name:          "Less Than Equal False Check",
				ConditionJSON: `{"field":"is_new_profile", "operator":"lte", "value":-1}`,
				ScoreModifier: 10,
			},
			{
				ID:            "OP_UNKNOWN_FIELD",
				Name:          "Unknown Field Check",
				ConditionJSON: `{"field":"unknown_field", "operator":"eq", "value":0}`,
				ScoreModifier: 10,
			},
		},
	}

	cache.Replace(rules)

	evaluator := engine.NewEvaluator(cache)
	handler := handlers.NewRulesHandler(evaluator)

	// 2. Table-Driven Tests for Handler and Evaluator
	tests := []struct {
		name             string
		req              *proto.EvaluateRequest
		expectedDecision proto.Decision
		expectedScore    int32
		expectedTriggers int
	}{
		{
			name: "Fallback to global tenant - Triggers global rule",
			req: &proto.EvaluateRequest{
				TenantId:      "", // empty -> global
				TransactionId: "tx-g1",
				Amount:        1500,
				Features:      &proto.Features{},
			},
			expectedDecision: proto.Decision_BLOCK,
			expectedScore:    120,
			expectedTriggers: 1,
		},
		{
			name: "Tenant-1 trigger multiple rules - Accumulates Challenge decision",
			req: &proto.EvaluateRequest{
				TenantId:      "tenant-1",
				TransactionId: "tx-t1",
				Amount:        100,
				Features: &proto.Features{
					HistoricalChargebackRate: 0.08,
					AccountAgeDays:           5,
					IsNewProfile:             true,
				},
			},
			expectedDecision: proto.Decision_CHALLENGE,
			expectedScore:    70, // 60 + 10 = 70
			expectedTriggers: 2,
		},
		{
			name: "Tenant-1 no features - No rules triggered, returns ALLOW",
			req: &proto.EvaluateRequest{
				TenantId:      "tenant-1",
				TransactionId: "tx-t2",
				Amount:        100,
				Features:      nil,
			},
			expectedDecision: proto.Decision_ALLOW,
			expectedScore:    0,
			expectedTriggers: 0,
		},
		{
			name: "Tenant-operators checking comparisons",
			req: &proto.EvaluateRequest{
				TenantId:      "tenant-operators",
				TransactionId: "tx-op",
				Amount:        100,
				Features: &proto.Features{
					TransactionCount24H: 5,
					TotalSpent30D:       100, // != 500
					IsNewProfile:        true,
				},
			},
			expectedDecision: proto.Decision_ALLOW,
			expectedScore:    30, // OP_EQ (10) + OP_NEQ (10) + OP_LTE (10)
			expectedTriggers: 3,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			resp, err := handler.Evaluate(context.Background(), tt.req)
			assert.NoError(t, err)
			assert.NotNil(t, resp)
			assert.Equal(t, tt.expectedDecision, resp.Decision)
			assert.Equal(t, tt.expectedScore, resp.RiskScore)
			assert.Len(t, resp.TriggeredRules, tt.expectedTriggers)
		})
	}
}

func TestRulesCache_StartPubSub(t *testing.T) {
	// A. Miniredis setup
	mr, err := miniredis.Run()
	assert.NoError(t, err)
	defer mr.Close()

	cache := engine.NewRuleCache()
	assert.Nil(t, cache.Get("nonexistent"))

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	var reloadCalled bool
	repo := &mockRulesRepo{
		loadFunc: func() (domain.RulesByTenant, error) {
			reloadCalled = true
			return domain.RulesByTenant{
				"hot-tenant": []domain.Rule{
					{
						ID: "R_HOT",
					},
				},
			}, nil
		},
	}

	// B. Start PubSub in background
	go cache.StartPubSub(ctx, "redis://"+mr.Addr(), "rules-reload", repo)

	// Wait briefly for subscription to initialize
	time.Sleep(100 * time.Millisecond)

	// C. Trigger hot-reload by publishing to the channel
	rdb := redis.NewClient(&redis.Options{Addr: mr.Addr()})
	err = rdb.Publish(context.Background(), "rules-reload", "reload_now").Err()
	assert.NoError(t, err)

	// Wait briefly for reload
	time.Sleep(200 * time.Millisecond)

	assert.True(t, reloadCalled)
	assert.Len(t, cache.Get("hot-tenant"), 1)

	// D. Test connect failure with invalid URL
	cache.StartPubSub(ctx, "redis://invalid-url-here/path", "rules-reload", repo)
}

func TestRulesCache_PubSub_Failure_Paths(t *testing.T) {
	// Setup subscription receive failure on closed server
	mr, err := miniredis.Run()
	assert.NoError(t, err)
	
	cache := engine.NewRuleCache()
	ctx := context.Background()
	
	repo := &mockRulesRepo{
		loadFunc: func() (domain.RulesByTenant, error) {
			return nil, errors.New("should not be called")
		},
	}

	// Close the miniredis immediately to force connection fail during pubsub subscribe
	addr := mr.Addr()
	mr.Close()

	// Should exit gracefully
	cache.StartPubSub(ctx, "redis://"+addr, "rules-reload", repo)
}
