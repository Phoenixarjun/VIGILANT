package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"strconv"
	"strings"

	"github.com/prometheus/client_golang/prometheus/promhttp"
	"github.com/vigilant/velocity-service/internal/cache"
	"github.com/vigilant/velocity-service/internal/handlers"
	pb "github.com/vigilant/velocity-service/proto"

	"google.golang.org/grpc"
	"google.golang.org/grpc/encoding"
)

type jsonCodec struct{}

func (c *jsonCodec) Marshal(v interface{}) ([]byte, error) {
	return json.Marshal(v)
}

func (c *jsonCodec) Unmarshal(data []byte, v interface{}) error {
	return json.Unmarshal(data, v)
}

func (c *jsonCodec) Name() string {
	return "json"
}

func (c *jsonCodec) String() string {
	return "json"
}

func init() {
	encoding.RegisterCodec(&jsonCodec{})
}

func main() {
	// Start background HTTP metrics server on port 8092
	go func() {
		mux := http.NewServeMux()
		mux.Handle("/metrics", promhttp.Handler())
		fmt.Println("Velocity Service metrics server listening on :8092")
		if err := http.ListenAndServe(":8092", mux); err != nil {
			log.Printf("Metrics server failed: %v", err)
		}
	}()

	valkeyURL := getEnv("VALKEY_VELOCITY_URL", "redis://localhost:6382/0")
	velocityLimit := getEnvAsInt("VELOCITY_LIMIT", 10)
	windowSeconds := getEnvAsInt("VELOCITY_WINDOW_SECONDS", 900)

	client, err := cache.NewVelocityClient(valkeyURL, int32(velocityLimit), int32(windowSeconds))
	if err != nil {
		log.Fatalf("Failed to connect to Redis: %v", err)
	}
	defer client.Close()

	handler := handlers.NewVelocityHandler(client)

	lis, err := net.Listen("tcp", ":50052")
	if err != nil {
		log.Fatalf("Failed to listen: %v", err)
	}

	grpcServer := grpc.NewServer()
	pb.RegisterVelocityServiceServer(grpcServer, handler)

	fmt.Println("Velocity Service listening on :50052")
	if err := grpcServer.Serve(lis); err != nil {
		log.Fatalf("Failed to serve: %v", err)
	}
}

func getEnv(key, fallback string) string {
	if value, ok := os.LookupEnv(key); ok && strings.TrimSpace(value) != "" {
		return value
	}
	return fallback
}

func getEnvAsInt(key string, fallback int) int {
	if value, ok := os.LookupEnv(key); ok {
		if intVal, err := strconv.Atoi(value); err == nil {
			return intVal
		}
	}
	return fallback
}
