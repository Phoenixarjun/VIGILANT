package kafka

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"strings"
	"time"

	"github.com/segmentio/kafka-go"
	"github.com/vigilant/ingestion-service/internal/domain"
)

// Producer handles pushing events to Kafka
type Producer struct {
	writer *kafka.Writer
}

// NewProducer initializes a highly concurrent Kafka batch producer
func NewProducer(brokers string, topic string) *Producer {
	brokerList := strings.Split(brokers, ",")
	
	// Configure high-throughput batching for 50k TPS
	w := &kafka.Writer{
		Addr:         kafka.TCP(brokerList...),
		Topic:        topic,
		Balancer:     &kafka.Hash{},
		BatchSize:    100,
		BatchTimeout: 5 * time.Millisecond,
		// Require acks from all brokers to guarantee durability
		RequiredAcks: kafka.RequireAll,
		// Max attempts for retries
		MaxAttempts: 3,
	}

	return &Producer{
		writer: w,
	}
}

// ProduceEvent serializes the domain event and writes it to Kafka synchronously
// Because kafka-go batches under the hood, calling WriteMessages blockingly ensures 
// durability (guaranteed flush) while maintaining concurrent high throughput.
func (p *Producer) ProduceEvent(ctx context.Context, event *domain.TransactionEvent) error {
	payloadBytes, err := json.Marshal(event.Payload)
	if err != nil {
		return fmt.Errorf("failed to serialize payload: %w", err)
	}

	msg := kafka.Message{
		Key:   []byte(event.TransactionID),
		Value: payloadBytes,
		Headers: []kafka.Header{
			{
				Key:   "tenant_id",
				Value: []byte(event.TenantID),
			},
			{
				Key:   "transaction_id",
				Value: []byte(event.TransactionID),
			},
		},
		Time: event.Timestamp,
	}

	err = p.writer.WriteMessages(ctx, msg)
	if err != nil {
		return fmt.Errorf("failed to write message to kafka: %w", err)
	}

	return nil
}

// Ping checks if the Kafka cluster is reachable
func (p *Producer) Ping(ctx context.Context) error {
	// A lightweight check could be dialing the first broker, but for simplicity we rely
	// on the writer's internal state. However, to explicitly fail fast:
	// Just attempt to dial the leader of the topic
	conn, err := kafka.DialLeader(ctx, "tcp", p.writer.Addr.String(), p.writer.Topic, 0)
	if err != nil {
		return err
	}
	defer conn.Close()
	return nil
}

// Close gracefully shuts down the producer
func (p *Producer) Close() error {
	log.Println("Closing Kafka producer...")
	return p.writer.Close()
}
