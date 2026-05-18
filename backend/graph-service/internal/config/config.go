package config

import (
	"log"
	"os"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	Neo4j struct {
		URI      string
		User     string
		Password string
	}
	Redpanda struct {
		Brokers       []string
		ConsumerGroup string
		Topic         string
	}
	Processing struct {
		BatchSize int
		PollingMs int
	}
	Server struct {
		Port string
	}
}

func Load() *Config {
	// Load .env file if it exists
	if err := godotenv.Load(); err != nil {
		log.Printf("Warning: .env file not found, using environment variables and defaults: %v", err)
	}

	cfg := &Config{}

	cfg.Neo4j.URI = getEnv("NEO4J_URI", "bolt://localhost:7687")
	cfg.Neo4j.User = getEnv("NEO4J_USER", "neo4j")
	cfg.Neo4j.Password = getEnv("NEO4J_PASSWORD", "vigilant_graph")

	brokersStr := getEnv("REDPANDA_BROKERS", "localhost:29092")
	cfg.Redpanda.Brokers = strings.Split(brokersStr, ",")
	cfg.Redpanda.ConsumerGroup = getEnv("CONSUMER_GROUP", "graph-builder-group")
	cfg.Redpanda.Topic = getEnv("TOPIC_NAME", "vigilant.public.outbox_events")

	cfg.Processing.BatchSize = getEnvInt("BATCH_SIZE", 100)
	cfg.Processing.PollingMs = getEnvInt("POLLING_MS", 250)
	cfg.Server.Port = getEnv("SERVER_PORT", "8085")

	return cfg
}

func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

func getEnvInt(key string, defaultValue int) int {
	if value := os.Getenv(key); value != "" {
		if intValue, err := strconv.Atoi(value); err == nil {
			return intValue
		}
	}
	return defaultValue
}
