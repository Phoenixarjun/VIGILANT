package handlers

import (
	"context"

	"github.com/vigilant/rules-engine/internal/engine"
	"github.com/vigilant/rules-engine/proto"
)

type RulesHandler struct {
	engine *engine.Evaluator
}

func NewRulesHandler(eval *engine.Evaluator) *RulesHandler {
	return &RulesHandler{engine: eval}
}

func (h *RulesHandler) Evaluate(ctx context.Context, req *proto.EvaluateRequest) (*proto.EvaluateResponse, error) {
	return h.engine.Evaluate(ctx, req)
}
