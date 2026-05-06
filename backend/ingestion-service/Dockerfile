# Stage 1: Builder
FROM golang:1.24-alpine AS builder

# Install required build tools
RUN apk add --no-cache ca-certificates tzdata git

WORKDIR /build

# Copy dependency files first for better caching
COPY go.mod go.sum ./
RUN go mod download

# Copy the full source tree
COPY . .

# Build arguments
ARG VERSION=dev
ARG COMMIT=unknown
ARG BUILD_DATE=unknown

# Compile a fully static, stripped binary
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 \
    go build \
      -trimpath \
      -ldflags="-s -w \
        -X main.Version=${VERSION} \
        -X main.Commit=${COMMIT} \
        -X main.BuildDate=${BUILD_DATE}" \
      -o /build/ingestion-api \
      ./cmd/api

# Stage 2: Final Runtime Image
FROM gcr.io/distroless/static-debian12:nonroot AS runtime

# Bring in trusted CA certificates
COPY --from=builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/

# Bring in timezone data
COPY --from=builder /usr/share/zoneinfo /usr/share/zoneinfo

# Copy the static binary
COPY --from=builder /build/ingestion-api /app/ingestion-api

WORKDIR /app

USER nonroot:nonroot

EXPOSE 8087

ENTRYPOINT ["/app/ingestion-api"]
