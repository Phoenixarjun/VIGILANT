package main

import (
	"fmt"
	"log"
	"net"

	"github.com/vigilant/rules-engine/internal/engine"
	"github.com/vigilant/rules-engine/internal/handlers"
	"github.com/vigilant/rules-engine/pkg/utils"
	pb "github.com/vigilant/rules-engine/proto"

	"google.golang.org/grpc"
)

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
