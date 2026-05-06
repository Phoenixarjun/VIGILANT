package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"log/slog"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	_ "github.com/lib/pq"
	"github.com/vigilant/risk-orchestrator/internal/clients"
	"github.com/vigilant/risk-orchestrator/internal/infrastructure/kafka"
	"github.com/vigilant/risk-orchestrator/internal/orchestrator"
	"github.com/vigilant/risk-orchestrator/internal/repository"
)

func main() {
	slog.Info("starting risk-orchestrator service (event-driven saga coordinator)")

	featureURL := getEnv("FEATURE_SERVICE_URL", "http://feature-service:8102")
	velocityAddr := getEnv("VELOCITY_SERVICE_ADDR", "velocity-service:50052")
	rulesAddr := getEnv("RULES_SERVICE_ADDR", "rules-service:50051")
	mlURL := getEnv("ML_SERVICE_URL", "http://ml-inference:8000")
	dbURL := getEnv("DB_URL", "")
	requestTimeoutMs := getEnvInt("ORCHESTRATOR_REQUEST_TIMEOUT_MS", 1000)
	requestTimeout := time.Duration(requestTimeoutMs) * time.Millisecond
	fanOutTimeoutMs := getEnvInt("ORCHESTRATOR_FANOUT_TIMEOUT_MS", 2000)
	fanOutTimeout := time.Duration(fanOutTimeoutMs) * time.Millisecond

	kafkaBrokers := getEnvSlice("KAFKA_BROKERS", []string{"localhost:9092"})
	kafkaTopic := getEnv("KAFKA_TOPIC", "transactions.raw")
	kafkaGroupID := getEnv("KAFKA_GROUP_ID", "risk-orchestrator-group")

	slog.Info("configuration loaded",
		"feature_url", featureURL,
		"velocity_addr", velocityAddr,
		"rules_addr", rulesAddr,
		"ml_url", mlURL,
		"kafka_brokers", kafkaBrokers,
		"kafka_topic", kafkaTopic,
		"request_timeout_ms", requestTimeoutMs,
	)

	var db *sql.DB
	var outboxRepo *repository.OutboxRepository
	var err error

	if dbURL != "" {
		db, err = sql.Open("postgres", dbURL)
		if err != nil {
			slog.Error("failed to open database connection", "error", err)
			os.Exit(1)
		}
		defer db.Close()

		if err = db.Ping(); err != nil {
			slog.Error("failed to ping database", "error", err)
			os.Exit(1)
		}

		if err = repository.InitOutboxSchema(context.Background(), db); err != nil {
			slog.Error("failed to initialize outbox schema", "error", err)
			os.Exit(1)
		}
		outboxRepo = repository.NewOutboxRepository(db)
		slog.Info("connected to postgres database")
	}

	featureClient := clients.NewFeatureClient(featureURL)
	defer featureClient.Close()

	velocityClient, err := clients.NewVelocityClient(velocityAddr)
	if err != nil {
		slog.Error("failed to create velocity client", "error", err)
		os.Exit(1)
	}
	defer velocityClient.Close()

	rulesClient, err := clients.NewRulesClient(rulesAddr)
	if err != nil {
		slog.Error("failed to create rules client", "error", err)
		os.Exit(1)
	}
	defer rulesClient.Close()

	mlClient := clients.NewMLClient(mlURL)

	initTimeoutMs := getEnvInt("ORCHESTRATOR_INIT_TIMEOUT_MS", 30000)
	initTimeout := time.Duration(initTimeoutMs) * time.Millisecond
	initCtx, initCancel := context.WithTimeout(context.Background(), initTimeout)
	defer initCancel()

	slog.Info("initializing velocity client connection", "timeout_ms", initTimeoutMs)
	if err := velocityClient.Init(initCtx); err != nil {
		slog.Error("FATAL: velocity client initialization failed", "error", err)
		os.Exit(1)
	}

	slog.Info("initializing rules client connection", "timeout_ms", initTimeoutMs)
	if err := rulesClient.Init(initCtx); err != nil {
		slog.Error("FATAL: rules client initialization failed", "error", err)
		os.Exit(1)
	}

	orch := orchestrator.NewOrchestrator(featureClient, velocityClient, rulesClient, mlClient, outboxRepo, requestTimeout, fanOutTimeout)

	consumer := kafka.NewConsumer(kafkaBrokers, kafkaTopic, kafkaGroupID)
	defer consumer.Close()

	slog.Info("starting kafka consumer loop", "topic", kafkaTopic, "group_id", kafkaGroupID)

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, syscall.SIGINT, syscall.SIGTERM)

	go func() {
		<-sigChan
		slog.Info("shutdown signal received")
		cancel()
	}()

	runConsumerLoop(ctx, consumer, orch)
	slog.Info("risk-orchestrator shutdown complete")
}

func runConsumerLoop(ctx context.Context, consumer *kafka.Consumer, orch *orchestrator.Orchestrator) {
	for {
		select {
		case <-ctx.Done():
			return
		default:
		}

		msg, err := consumer.FetchMessage(ctx)
		if err != nil {
			if ctx.Err() != nil {
				return
			}
			slog.Error("failed to fetch kafka message", "error", err)
			time.Sleep(100 * time.Millisecond)
			continue
		}

		tenantID := kafka.ExtractTenantID(msg)
		if tenantID == "" {
			slog.Warn("skipping message with no tenant_id", "topic", msg.Topic, "partition", msg.Partition, "offset", msg.Offset)
			continue
		}

		var rawPayload map[string]interface{}
		if err := json.Unmarshal(msg.Value, &rawPayload); err != nil {
			slog.Error("failed to unmarshal kafka message", "error", err, "transaction_id", rawPayload["transaction_id"])
			continue
		}

		resp, err := orch.ExecuteSaga(ctx, tenantID, rawPayload)
		if err != nil {
			slog.Error("saga execution failed", "error", err, "transaction_id", rawPayload["transaction_id"])
			continue
		}

		if err := orch.WriteToOutbox(ctx, resp); err != nil {
			slog.Error("outbox write failed - NOT committing offset", "error", err, "transaction_id", resp.TransactionID)
			continue
		}

		if err := consumer.CommitMessages(ctx, msg); err != nil {
			slog.Error("failed to commit kafka offset", "error", err, "transaction_id", resp.TransactionID)
		} else {
			slog.Info("message processed and committed", "transaction_id", resp.TransactionID, "decision", resp.Decision)
		}
	}
}

func getEnv(key, fallback string) string {
	if value, ok := os.LookupEnv(key); ok && value != "" {
		return value
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	if value, ok := os.LookupEnv(key); ok && value != "" {
		if v, err := strconv.Atoi(value); err == nil {
			return v
		}
	}
	return fallback
}

func getEnvSlice(key string, fallback []string) []string {
	if value, ok := os.LookupEnv(key); ok && value != "" {
		return strings.Split(value, ",")
	}
	return fallback
}
