package domain

import (
	"errors"
	"fmt"
)

var (
	ErrFeatureTimeout     = errors.New("feature service timeout")
	ErrVelocityTimeout    = errors.New("velocity service timeout")
	ErrRulesTimeout       = errors.New("rules engine timeout")
	ErrCircuitOpen        = errors.New("circuit breaker is open")
	ErrInvalidRequest     = errors.New("invalid request")
	ErrServiceUnavailable = errors.New("service unavailable")
)

type OrchestratorError struct {
	Code    string
	Message string
	Err     error
}

func (e *OrchestratorError) Error() string {
	if e.Err != nil {
		return fmt.Sprintf("%s: %s (%v)", e.Code, e.Message, e.Err)
	}
	return fmt.Sprintf("%s: %s", e.Code, e.Message)
}

func (e *OrchestratorError) Unwrap() error {
	return e.Err
}

func NewOrchestratorError(code, message string, err error) *OrchestratorError {
	return &OrchestratorError{
		Code:    code,
		Message: message,
		Err:     err,
	}
}
