# Stage 1: Build the Go binary
FROM golang:1.25-alpine AS builder

# Install certificates and git
RUN apk add --no-cache ca-certificates git

WORKDIR /app

# Copy and download dependency files
COPY go.mod ./
# Since we might not have a go.sum, we will run go mod tidy or copy it if it exists
# We will just copy the rest of the files and build
COPY . .

# Build the application
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-w -s" -o analytics-service ./cmd/api/main.go

# Stage 2: Run the microservice
FROM alpine:latest AS runner

# Install runtime dependencies
RUN apk add --no-cache ca-certificates tzdata

WORKDIR /app

# Copy binary from the builder
COPY --from=builder /app/analytics-service .

EXPOSE 8108

ENTRYPOINT ["./analytics-service"]
