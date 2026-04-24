package orchestrator

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/vigilant/risk-orchestrator/internal/clients"
	"github.com/vigilant/risk-orchestrator/internal/domain"
	"github.com/vigilant/risk-orchestrator/internal/models"
	"github.com/vigilant/risk-orchestrator/internal/repository"
	pb "github.com/vigilant/risk-orchestrator/proto"
)

const (
	AggTimeoutMs = 60
)

type Orchestrator struct {
	featureClient  *clients.FeatureClient
	velocityClient *clients.VelocityClient
	rulesClient    *clients.RulesClient
	outboxRepo     *repository.OutboxRepository
}

func NewOrchestrator(
	featureClient *clients.FeatureClient,
	velocityClient *clients.VelocityClient,
	rulesClient *clients.RulesClient,
	outboxRepo *repository.OutboxRepository,
) *Orchestrator {
	return &Orchestrator{
		featureClient:  featureClient,
		velocityClient: velocityClient,
		rulesClient:    rulesClient,
		outboxRepo:     outboxRepo,
	}
}

func (o *Orchestrator) Execute(ctx context.Context, req *models.RiskRequest) (*models.RiskResponse, error) {
	ctx, cancel := context.WithTimeout(ctx, AggTimeoutMs*time.Millisecond)
	defer cancel()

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
		velocityResp, err := o.velocityClient.CheckVelocity(
			ctx,
			req.UserID,
			req.Amount,
			req.TransactionID,
			900,
		)
		if err != nil {
			velocityErr = domain.NewOrchestratorError("VELOCITY_TIMEOUT", "velocity service failed, using safe defaults", err)
			slog.Error("velocity service call failed, using safe defaults",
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
		Decision:       rulesResp.Decision.String(),
		RiskScore:      int(rulesResp.RiskScore),
		TriggeredRules: convertRuleTriggers(rulesResp.TriggeredRules),
		EvaluatedAt:    rulesResp.EvaluatedAt.AsTime().UTC(),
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

func (o *Orchestrator) evaluateRules(ctx context.Context, req *models.RiskRequest, payload *models.EnrichedPayload) (*pb.EvaluateResponse, error) {
	features := &pb.Features{
		TotalSpent30D:            payload.Features.TotalSpent30D,
		TransactionCount24H:      int32(payload.Features.TransactionCount24H),
		AccountAgeDays:           int32(payload.Features.AccountAgeDays),
		HistoricalChargebackRate: payload.Features.HistoricalChargebackRate,
		IsNewProfile:             payload.Features.IsNewProfile,
	}

	rulesReq := &pb.EvaluateRequest{
		TransactionId: payload.TransactionID,
		UserId:        payload.UserID,
		Amount:        payload.Amount,
		Currency:      payload.Currency,
		DeviceId:      payload.DeviceID,
		Features:      features,
	}

	return o.rulesClient.Evaluate(ctx, rulesReq)
}

func convertRuleTriggers(rules []*pb.RuleTrigger) []models.RuleTrigger {
	result := make([]models.RuleTrigger, 0, len(rules))
	for _, r := range rules {
		result = append(result, models.RuleTrigger{
			RuleID:   r.RuleId,
			RuleName: r.RuleName,
			Severity: r.Severity.String(),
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
	errs   []error
}

func newErrGroup(ctx context.Context) *errGroup {
	return &errGroup{ctx: ctx}
}

func (g *errGroup) Go(fn func() error) {
	go func() {
		select {
		case <-g.ctx.Done():
			return
		default:
			if err := fn(); err != nil {
				g.errs = append(g.errs, err)
			}
		}
	}()
}

func (g *errGroup) Wait() error {
	<-g.ctx.Done()
	if len(g.errs) > 0 {
		return g.errs[0]
	}
	return g.ctx.Err()
}
