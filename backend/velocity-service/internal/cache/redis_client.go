package cache

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
)

type VelocityClient struct {
	client    *redis.Client
	script    *redis.StringCmd
	limit     int32
	windowSec int32
}

func NewVelocityClient(url string, limit, windowSec int32) (*VelocityClient, error) {
	addr := parseRedisAddr(url)
	if addr == "" {
		return nil, fmt.Errorf("invalid Redis URL: %s", url)
	}

	client := redis.NewClient(&redis.Options{
		Addr:         addr,
		DialTimeout:  5 * time.Second,
		ReadTimeout:  3 * time.Second,
		WriteTimeout: 3 * time.Second,
	})

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	if err := client.Ping(ctx).Err(); err != nil {
		return nil, fmt.Errorf("failed to connect to Redis: %w", err)
	}

	return &VelocityClient{
		client:    client,
		limit:     limit,
		windowSec: windowSec,
	}, nil
}

func parseRedisAddr(url string) string {
	addr := strings.TrimPrefix(url, "redis://")
	if idx := strings.Index(addr, "/"); idx > 0 {
		addr = addr[:idx]
	}
	return addr
}

func (c *VelocityClient) CheckVelocity(ctx context.Context, userID string, amount float64, txID string, windowSec, limit int32) (bool, int32, float64, error) {
	if windowSec <= 0 {
		windowSec = c.windowSec
	}
	if limit <= 0 {
		limit = c.limit
	}

	now := time.Now().UnixMilli()

	result, err := runVelocityScript(ctx, c.client, "velocity:"+userID, now, windowSec, amount, txID, limit)
	if err != nil {
		return false, 0, 0, err
	}

	if len(result) < 3 {
		return false, 0, 0, fmt.Errorf("unexpected result length: %d", len(result))
	}

	allowed, ok := result[0].(int64)
	if !ok {
		return false, 0, 0, fmt.Errorf("failed to parse allowed: %v", result[0])
	}

	count, ok := result[1].(int64)
	if !ok {
		return false, 0, 0, fmt.Errorf("failed to parse count: %v", result[1])
	}

	var spend float64
	switch v := result[2].(type) {
	case float64:
		spend = v
	case int64:
		spend = float64(v)
	case string:
		spend, _ = strconv.ParseFloat(v, 64)
	}

	return allowed == 1, int32(count), spend, nil
}

func runVelocityScript(ctx context.Context, client *redis.Client, key string, args ...interface{}) ([]interface{}, error) {
	script := redis.NewScript(VelocityScript)
	return script.Run(ctx, client, []string{key}, args...).Slice()
}

func (c *VelocityClient) Limit() int32 {
	return c.limit
}

func (c *VelocityClient) WindowSec() int32 {
	return c.windowSec
}

func (c *VelocityClient) Close() error {
	return c.client.Close()
}
