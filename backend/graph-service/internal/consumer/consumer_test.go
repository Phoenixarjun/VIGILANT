package consumer

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/segmentio/kafka-go"
	"github.com/stretchr/testify/assert"
	"github.com/vigilant/graph-service/internal/domain"
)

type mockEventHandler struct {
	handleFunc func(ctx context.Context, event *domain.RiskDecisionEvent) error
}

func (m *mockEventHandler) HandleEvent(ctx context.Context, event *domain.RiskDecisionEvent) error {
	return m.handleFunc(ctx, event)
}

func TestParseMessage_Comprehensive(t *testing.T) {
	tests := []struct {
		name          string
		msg           kafka.Message
		expectedError bool
		verifyEvent   func(t *testing.T, ev *domain.RiskDecisionEvent)
	}{
		{
			name: "Nil value message",
			msg: kafka.Message{
				Value: nil,
			},
			expectedError: false,
			verifyEvent: func(t *testing.T, ev *domain.RiskDecisionEvent) {
				assert.Nil(t, ev)
			},
		},
		{
			name: "Invalid JSON format",
			msg: kafka.Message{
				Value: []byte("{invalid-json"),
			},
			expectedError: true,
		},
		{
			name: "Missing 'after' field",
			msg: kafka.Message{
				Value: []byte(`{"before": null}`),
			},
			expectedError: false,
			verifyEvent: func(t *testing.T, ev *domain.RiskDecisionEvent) {
				assert.Nil(t, ev)
			},
		},
		{
			name: "Invalid aggregate_type",
			msg: kafka.Message{
				Value: []byte(`{"after": {"aggregate_type": "NotRiskDecision"}}`),
			},
			expectedError: false,
			verifyEvent: func(t *testing.T, ev *domain.RiskDecisionEvent) {
				assert.Nil(t, ev)
			},
		},
		{
			name: "Empty payload string",
			msg: kafka.Message{
				Value: []byte(`{"after": {"aggregate_type": "RiskDecision", "payload": ""}}`),
			},
			expectedError: false,
			verifyEvent: func(t *testing.T, ev *domain.RiskDecisionEvent) {
				assert.Nil(t, ev)
			},
		},
		{
			name: "Invalid JSON in payload string",
			msg: kafka.Message{
				Value: []byte(`{"after": {"aggregate_type": "RiskDecision", "payload": "{bad}"}}`),
			},
			expectedError: true,
		},
		{
			name: "Valid RiskDecision - success",
			msg: kafka.Message{
				Value: []byte(`{
					"after": {
						"aggregate_type": "RiskDecision",
						"aggregate_id": "tx-123",
						"payload": "{\"transaction_id\":\"tx-123\",\"user_id\":\"user-1\",\"decision\":\"ALLOW\",\"risk_score\":10,\"timestamp\":1234567,\"device_id\":\"dev-1\",\"ip_address\":\"1.1.1.1\"}"
					}
				}`),
			},
			expectedError: false,
			verifyEvent: func(t *testing.T, ev *domain.RiskDecisionEvent) {
				assert.NotNil(t, ev)
				assert.Equal(t, "tx-123", ev.TransactionID)
				assert.Equal(t, "user-1", ev.UserID)
				assert.Equal(t, "ALLOW", ev.Decision)
				assert.Equal(t, 10, ev.RiskScore)
				assert.Equal(t, int64(1234567), ev.Timestamp)
				assert.Equal(t, "dev-1", ev.DeviceID)
				assert.Equal(t, "1.1.1.1", ev.IPAddress)
			},
		},
		{
			name: "Valid RiskDecision - fallback to default user ID",
			msg: kafka.Message{
				Value: []byte(`{
					"after": {
						"aggregate_type": "RiskDecision",
						"aggregate_id": "tx-456",
						"payload": "{\"transaction_id\":\"tx-456\",\"decision\":\"BLOCK\"}"
					}
				}`),
			},
			expectedError: false,
			verifyEvent: func(t *testing.T, ev *domain.RiskDecisionEvent) {
				assert.NotNil(t, ev)
				assert.Equal(t, "tx-456", ev.TransactionID)
				assert.Equal(t, domain.DefaultUserID, ev.UserID)
				assert.Equal(t, "BLOCK", ev.Decision)
			},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			ev, err := ParseMessage(tt.msg)
			if tt.expectedError {
				assert.Error(t, err)
			} else {
				assert.NoError(t, err)
				tt.verifyEvent(t, ev)
			}
		})
	}
}

func TestConsumer_ProcessMessage(t *testing.T) {
	handlerCalled := false
	var handlerError error

	handler := &mockEventHandler{
		handleFunc: func(ctx context.Context, event *domain.RiskDecisionEvent) error {
			handlerCalled = true
			return handlerError
		},
	}

	cfg := Config{
		Brokers:       []string{"localhost:9092"},
		ConsumerGroup: "test-group",
		Topic:         "test-topic",
		Handler:       handler,
	}

	c := NewConsumer(cfg)
	assert.NotNil(t, c)

	// A. Process valid message
	msg := kafka.Message{
		Value: []byte(`{
			"after": {
				"aggregate_type": "RiskDecision",
				"aggregate_id": "tx-123",
				"payload": "{\"transaction_id\":\"tx-123\",\"user_id\":\"user-1\",\"decision\":\"ALLOW\"}"
			}
		}`),
	}

	err := c.processMessage(msg)
	assert.NoError(t, err)
	assert.True(t, handlerCalled)

	// B. Handler returns error
	handlerError = errors.New("database down")
	err = c.processMessage(msg)
	assert.Error(t, err)

	// C. Parse error message
	badMsg := kafka.Message{
		Value: []byte(`{invalid}`),
	}
	err = c.processMessage(badMsg)
	assert.Error(t, err)
}

func TestConsumer_Start_And_Stop_Lifecycle(t *testing.T) {
	handler := &mockEventHandler{}
	cfg := Config{
		Brokers:       []string{"localhost:9092"},
		ConsumerGroup: "test-group",
		Topic:         "test-topic",
		Handler:       handler,
	}

	c := NewConsumer(cfg)
	assert.NotNil(t, c)

	ctx, cancel := context.WithCancel(context.Background())
	cancel() // Cancel instantly to trigger Done branch in goroutine loop

	err := c.Start(ctx)
	assert.NoError(t, err)

	// Direct call to poll with cancelled context to cover fetch failure & exit
	c.poll(ctx)

	// Wait briefly to allow goroutine select to execute
	time.Sleep(10 * time.Millisecond)

	err = c.Stop(ctx)
	assert.NoError(t, err)
}
