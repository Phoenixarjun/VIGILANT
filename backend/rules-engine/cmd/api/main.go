package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net"
	"net/http"
	"os/signal"
	"syscall"

	"github.com/prometheus/client_golang/prometheus/promhttp"
	"github.com/vigilant/rules-engine/internal/config"
	"github.com/vigilant/rules-engine/internal/engine"
	"github.com/vigilant/rules-engine/internal/handlers"
	"github.com/vigilant/rules-engine/internal/repository"
	pb "github.com/vigilant/rules-engine/proto"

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
func (c *jsonCodec) Name() string  { return "json" }
func (c *jsonCodec) String() string { return "json" }

func init() {
	encoding.RegisterCodec(&jsonCodec{})
}

func main() {
	cfg := config.Load()

	repo, err := repository.NewRuleRepository(cfg.DBURL)
	if err != nil {
		log.Fatalf("main: failed to connect to database: %v", err)
	}
	log.Println("main: connected to PostgreSQL")

	rules, err := repo.LoadAllRules()
	if err != nil {
		log.Fatalf("main: failed to load rules: %v", err)
	}

	cache := engine.NewRuleCache()
	cache.Replace(rules)

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	// Start background HTTP metrics server on port 8091
	go func() {
		mux := http.NewServeMux()
		mux.Handle("/metrics", promhttp.Handler())
		log.Println("main: Rules Engine metrics server starting on :8091")
		if err := http.ListenAndServe(":8091", mux); err != nil {
			log.Printf("main: metrics server failed: %v", err)
		}
	}()

	go cache.StartPubSub(ctx, cfg.RedisURL, cfg.RedisChan, repo)

	eval := engine.NewEvaluator(cache)
	handler := handlers.NewRulesHandler(eval)

	lis, err := net.Listen("tcp", fmt.Sprintf(":%s", cfg.GRPCPort))
	if err != nil {
		log.Fatalf("main: failed to listen: %v", err)
	}

	grpcServer := grpc.NewServer()
	pb.RegisterRulesEngineServer(grpcServer, handler)

	go func() {
		log.Printf("main: Rules Engine listening on :%s", cfg.GRPCPort)
		if err := grpcServer.Serve(lis); err != nil {
			log.Fatalf("main: failed to serve: %v", err)
		}
	}()

	<-ctx.Done()
	log.Println("main: shutting down gracefully...")
	grpcServer.GracefulStop()
	log.Println("main: stopped")
}
