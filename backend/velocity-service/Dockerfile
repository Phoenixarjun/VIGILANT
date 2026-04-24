# Stage 1: Builder
FROM golang:1.25-alpine AS builder

# Install build dependencies
RUN apk add --no-cache ca-certificates git

WORKDIR /app

# Copy dependency files first for better caching
COPY go.mod go.sum ./
RUN go mod download

# Copy source code
COPY . .

# Build the binary with CGO disabled for static linking
RUN CGO_ENABLED=0 go build -o /velocity-api ./cmd/api

# Stage 2: Runtime
FROM alpine:latest

# Install ca-certificates for TLS connections
RUN apk add --no-cache ca-certificates

WORKDIR /app

# Copy binary from builder
COPY --from=builder /velocity-api .

# Expose gRPC port
EXPOSE 50052

# Run the service
CMD ["./velocity-api"]
