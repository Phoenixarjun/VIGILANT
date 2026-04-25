package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net"

	"github.com/vigilant/rules-engine/internal/engine"
	"github.com/vigilant/rules-engine/internal/handlers"
	"github.com/vigilant/rules-engine/pkg/utils"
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
	rules, err := utils.LoadRules("rules.json")
	if err != nil {
		log.Fatalf("Failed to load rules: %v", err)
	}

	eval := engine.NewEvaluator(rules)
	handler := handlers.NewRulesHandler(eval)

	lis, err := net.Listen("tcp", ":50051")
	if err != nil {
		log.Fatalf("Failed to listen: %v", err)
	}

	grpcServer := grpc.NewServer()
	pb.RegisterRulesEngineServer(grpcServer, handler)

	fmt.Println("Rules Engine listening on :50051")
	if err := grpcServer.Serve(lis); err != nil {
		log.Fatalf("Failed to serve: %v", err)
	}
}
