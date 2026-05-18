# Stage 1: Builder
FROM golang:1.24-alpine AS builder

RUN apk add --no-cache ca-certificates tzdata git gcc musl-dev

WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .

RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -o graph-service -ldflags '-s -w' ./cmd/main.go

# Stage 2: Minimal runtime
FROM alpine:3.20

RUN apk --no-cache add ca-certificates tzdata

WORKDIR /app

COPY --from=builder /app/graph-service .

EXPOSE 8085

ENTRYPOINT ["./graph-service"]