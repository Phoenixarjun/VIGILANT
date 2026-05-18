package consumer

import (
	"context"
	"encoding/json"
	"log/slog"
	"time"

	"github.com/segmentio/kafka-go"
	"github.com/vigilant/graph-service/internal/domain"
)

type Config struct {
	Brokers       []string
	ConsumerGroup string
	Topic         string
	Handler       EventHandler
}

type EventHandler interface {
	HandleEvent(ctx context.Context, event *domain.RiskDecisionEvent) error
}

type Consumer struct {
	reader *kafka.Reader
	config Config
}

func NewConsumer(cfg Config) *Consumer {
	reader := kafka.NewReader(kafka.ReaderConfig{
		Brokers:     cfg.Brokers,
		GroupID:     cfg.ConsumerGroup,
		Topic:       cfg.Topic,
		MinBytes:    1,
		MaxBytes:    10e6,
		MaxWait:     250 * time.Millisecond,
		StartOffset: kafka.LastOffset,
	})

	return &Consumer{
		reader: reader,
		config: cfg,
	}
}

func (c *Consumer) Start(ctx context.Context) error {
	slog.Info("Starting Kafka consumer", "topic", c.config.Topic, "group", c.config.ConsumerGroup)

	go func() {
		for {
			select {
			case <-ctx.Done():
				slog.Info("Consumer context cancelled, exiting poll loop")
				return
			default:
				c.poll(ctx)
			}
		}
	}()

	return nil
}

func (c *Consumer) poll(ctx context.Context) {
	msg, err := c.reader.FetchMessage(ctx)
	if err != nil {
		if ctx.Err() != nil {
			return
		}
		slog.Error("FetchMessage error", "error", err)
		return
	}

	if err := c.processMessage(msg); err != nil {
		slog.Error("Failed to process message", "error", err, "topic", msg.Topic)
		return
	}

	if err := c.reader.CommitMessages(ctx, msg); err != nil {
		slog.Error("Commit error", "error", err)
	}
}

func (c *Consumer) processMessage(msg kafka.Message) error {
	event, err := ParseMessage(msg)
	if err != nil {
		slog.Error("Failed to parse message", "error", err)
		return err
	}

	if event == nil {
		return nil
	}

	start := time.Now()
	if err := c.config.Handler.HandleEvent(context.Background(), event); err != nil {
		slog.Error("Failed to handle event", "error", err, "transaction_id", event.TransactionID)
		return err
	}

	slog.Info("Event processed",
		"transaction_id", event.TransactionID,
		"user_id", event.UserID,
		"decision", event.Decision,
		"duration_ms", time.Since(start).Milliseconds(),
	)

	return nil
}

func ParseMessage(msg kafka.Message) (*domain.RiskDecisionEvent, error) {
	if msg.Value == nil {
		return nil, nil
	}

	var raw map[string]interface{}
	if err := json.Unmarshal(msg.Value, &raw); err != nil {
		return nil, err
	}

	after, ok := raw["after"].(map[string]interface{})
	if !ok {
		return nil, nil
	}

	aggregateType, ok := after["aggregate_type"].(string)
	if !ok || aggregateType != "RiskDecision" {
		return nil, nil
	}

	aggregateID, _ := after["aggregate_id"].(string)
	payloadStr, _ := after["payload"].(string)

	if payloadStr == "" {
		return nil, nil
	}

	var payload struct {
		TransactionID string `json:"transaction_id"`
		UserID        string `json:"user_id"`
		Decision      string `json:"decision"`
		RiskScore     int    `json:"risk_score"`
		Timestamp     int64  `json:"timestamp"`
		DeviceID      string `json:"device_id,omitempty"`
		IPAddress     string `json:"ip_address,omitempty"`
	}

	if err := json.Unmarshal([]byte(payloadStr), &payload); err != nil {
		return nil, err
	}

	userID := payload.UserID
	if userID == "" {
		userID = domain.DefaultUserID
	}

	return &domain.RiskDecisionEvent{
		TransactionID: aggregateID,
		UserID:        userID,
		DeviceID:      payload.DeviceID,
		IPAddress:     payload.IPAddress,
		Decision:      payload.Decision,
		RiskScore:     payload.RiskScore,
		Timestamp:     payload.Timestamp,
	}, nil
}

func (c *Consumer) Stop(ctx context.Context) error {
	slog.Info("Stopping Kafka consumer")
	return c.reader.Close()
}
