.PHONY: build run proto clean test

build:
	go build -o risk-orchestrator ./cmd/api

run:
	go run ./cmd/api

proto:
	@echo "Proto files already exist - regenerate with: protoc --go_out=. --go_opt=paths=source_relative proto/*.proto"

clean:
	rm -f risk-orchestrator

test:
	go test -v ./...

tidy:
	go mod tidy

lint:
	golangci-lint run

deps:
	go get ./...
