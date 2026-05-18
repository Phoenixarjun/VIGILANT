package config

import (
	"os"

	"github.com/joho/godotenv"
)

type Config struct {
	DBURL     string
	RedisURL  string
	GRPCPort  string
	RedisChan string
}

func Load() *Config {
	// Try loading .env but don't fail if it's missing (Docker envs)
	_ = godotenv.Load()

	return &Config{
		DBURL:     getEnv("DB_URL", "postgres://rules_admin:rules_password@postgres-rules:5432/rules_db?sslmode=disable"),
		RedisURL:  getEnv("REDIS_URL", "redis://valkey-rules:6379/0"),
		GRPCPort:  getEnv("GRPC_PORT", "50051"),
		RedisChan: getEnv("REDIS_RULES_CHANNEL", "rules.updated"),
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
