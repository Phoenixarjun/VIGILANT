package orchestrator

import (
	"context"
	"errors"
	"log/slog"
	"sync"
	"time"

	"github.com/vigilant/risk-orchestrator/internal/clients"
	"github.com/vigilant/risk-orchestrator/internal/domain"
	"github.com/vigilant/risk-orchestrator/internal/models"
	"github.com/vigilant/risk-orchestrator/internal/repository"
)

type Orchestrator struct {
	featureClient  *clients.FeatureClient
	velocityClient *clients.VelocityClient
	rulesClient    *clients.RulesClient
	outboxRepo     *repository.OutboxRepository
	RequestTimeout time.Duration
}

func NewOrchestrator(
	featureClient *clients.FeatureClient,
	velocityClient *clients.VelocityClient,
	rulesClient *clients.RulesClient,
	outboxRepo *repository.OutboxRepository,
	requestTimeout time.Duration,
) *Orchestrator {
	return &Orchestrator{
		featureClient:  featureClient,
		velocityClient: velocityClient,
		rulesClient:    rulesClient,
		outboxRepo:     outboxRepo,
		RequestTimeout: requestTimeout,
	}
}

func (o *Orchestrator) Execute(ctx context.Context, req *models.RiskRequest) (*models.RiskResponse, error) {
	ctx, cancel := context.WithTimeout(ctx, o.RequestTimeout)
	defer cancel()

	slog.Info("Execute: starting", "request_timeout", o.RequestTimeout, "user_id", req.UserID, "transaction_id", req.TransactionID)

	featureChan := make(chan *models.FeatureRecord, 1)
	velocityChan := make(chan *models.VelocityData, 1)

	var featureErr, velocityErr error

	eg := newErrGroup(ctx)

	eg.Go(func() error {
		features, err := o.featureClient.EnrichFeatures(ctx, req.UserID, req.DeviceID)
		if err != nil {
			featureErr = domain.NewOrchestratorError("FEATURE_TIMEOUT", "feature service failed, using safe defaults", err)
			slog.Error("feature service call failed, using safe defaults",
				"error", err,
				"user_id", req.UserID,
				"transaction_id", req.TransactionID,
			)
			defaults := models.SafeDefaultsFeature()
			featureChan <- &defaults
			return nil
		}
		featureData := &models.FeatureRecord{
			UserID:                   features.UserID,
			TotalSpent30D:            features.TotalSpent30D,
			TransactionCount24H:      features.TransactionCount24H,
			AccountAgeDays:           features.AccountAgeDays,
			HistoricalChargebackRate: features.HistoricalChargebackRate,
			IsNewProfile:             features.IsNewProfile,
		}
		featureChan <- featureData
		return nil
	})

	eg.Go(func() error {
		slog.Info("calling velocity service", "user_id", req.UserID, "transaction_id", req.TransactionID)

		velocityResp, err := o.velocityClient.CheckVelocity(
			ctx,
			req.UserID,
			req.Amount,
			req.TransactionID,
			900,
		)
		if err != nil {
			velocityErr = domain.NewOrchestratorError("VELOCITY_TIMEOUT", "velocity service failed, using safe defaults", err)
			slog.Error("velocity service call failed",
				"error", err,
				"user_id", req.UserID,
				"transaction_id", req.TransactionID,
			)
			defaults := models.SafeDefaultsVelocity()
			velocityChan <- &defaults
			return nil
		}
		velocityData := &models.VelocityData{
			Allowed:          velocityResp.Allowed,
			TransactionCount: int(velocityResp.TransactionCount),
			TotalSpend:       velocityResp.TotalSpend,
			RemainingQuota:   int(velocityResp.RemainingQuota),
		}
		velocityChan <- velocityData
		return nil
	})

	if err := eg.Wait(); err != nil {
		slog.Error("errorgroup wait failed", "error", err)
	}

	featureData := <-featureChan
	velocityData := <-velocityChan

	enriched := &models.EnrichedPayload{
		TransactionID: req.TransactionID,
		UserID:        req.UserID,
		Amount:        req.Amount,
		Currency:      req.Currency,
		DeviceID:      req.DeviceID,
		Features:      *featureData,
		Velocity:      *velocityData,
	}

	rulesResp, err := o.evaluateRules(ctx, req, enriched)
	if err != nil {
		decision := "REVIEW"
		if errors.Is(err, domain.ErrCircuitOpen) {
			decision = "REVIEW"
			slog.Error("rules engine circuit open, returning REVIEW decision",
				"transaction_id", req.TransactionID,
			)
		} else {
			slog.Error("rules engine evaluation failed, returning REVIEW decision",
				"error", err,
				"transaction_id", req.TransactionID,
			)
		}
		resp := &models.RiskResponse{
			TransactionID:  req.TransactionID,
			Decision:       decision,
			RiskScore:      0,
			TriggeredRules: []models.RuleTrigger{},
			EvaluatedAt:    time.Now().UTC(),
			Errors:         collectErrors(featureErr, velocityErr),
		}
		o.writeToOutbox(ctx, resp)
		return resp, nil
	}

	resp := &models.RiskResponse{
		TransactionID:  rulesResp.TransactionId,
		Decision:       rulesResp.Decision,
		RiskScore:      int(rulesResp.RiskScore),
		TriggeredRules: convertRuleTriggers(rulesResp.TriggeredRules),
		EvaluatedAt:    time.Now().UTC(),
		Errors:         collectErrors(featureErr, velocityErr),
	}
	o.writeToOutbox(ctx, resp)
	return resp, nil
}

func (o *Orchestrator) writeToOutbox(ctx context.Context, resp *models.RiskResponse) {
	if o.outboxRepo != nil {
		go func() {
			bgCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			if err := o.outboxRepo.InsertOutboxEvent(bgCtx, "RiskDecision", resp.TransactionID, resp); err != nil {
				slog.Error("failed to write outbox event - DATA LOSS WARNING",
					"error", err,
					"transaction_id", resp.TransactionID,
				)
			}
		}()
	}
}

func (o *Orchestrator) evaluateRules(ctx context.Context, req *models.RiskRequest, payload *models.EnrichedPayload) (*clients.EvaluateResponse, error) {
	features := &clients.Features{
		TotalSpent30D:            payload.Features.TotalSpent30D,
		TransactionCount24H:      int32(payload.Features.TransactionCount24H),
		AccountAgeDays:           int32(payload.Features.AccountAgeDays),
		HistoricalChargebackRate: payload.Features.HistoricalChargebackRate,
		IsNewProfile:             payload.Features.IsNewProfile,
	}

	rulesReq := &clients.EvaluateRequest{
		TransactionId: payload.TransactionID,
		UserId:        payload.UserID,
		Amount:        payload.Amount,
		Currency:      payload.Currency,
		DeviceId:      payload.DeviceID,
		Features:      features,
	}

	return o.rulesClient.Evaluate(ctx, rulesReq)
}

func convertRuleTriggers(rules []*clients.RuleTrigger) []models.RuleTrigger {
	result := make([]models.RuleTrigger, 0, len(rules))
	for _, r := range rules {
		result = append(result, models.RuleTrigger{
			RuleID:   r.RuleId,
			RuleName: r.RuleName,
			Severity: r.Severity,
			Reason:   r.Reason,
		})
	}
	return result
}

func collectErrors(errs ...error) []models.OrchestratorError {
	var result []models.OrchestratorError
	for _, err := range errs {
		if err != nil {
			if oe, ok := err.(*domain.OrchestratorError); ok {
				result = append(result, models.OrchestratorError{
					Code:    oe.Code,
					Message: oe.Message,
				})
			}
		}
	}
	return result
}

type errGroup struct {
	ctx    context.Context
	cancel context.CancelFunc
	mu     sync.Mutex
	errs   []error
}

func newErrGroup(ctx context.Context) *errGroup {
	return &errGroup{ctx: ctx}
}

func (g *errGroup) Go(fn func() error) {
	go func() {
		err := fn()
		if err != nil {
			g.mu.Lock()
			g.errs = append(g.errs, err)
			g.mu.Unlock()
		}
	}()
}

func (g *errGroup) Wait() error {
	<-g.ctx.Done()
	g.mu.Lock()
	defer g.mu.Unlock()

	slog.Info("errGroup: wait complete", "error_count", len(g.errs), "ctx_error", g.ctx.Err())

	if len(g.errs) > 0 {
		slog.Error("errGroup: returning captured error", "error", g.errs[0])
		return g.errs[0]
	}
	if g.ctx.Err() != nil {
		slog.Error("errGroup: returning context error", "error", g.ctx.Err())
		return g.ctx.Err()
	}
	return nil
}
