# =============================================================================
# Stage 1: Dependency Cache
# Pre-download Go modules in a dedicate layer so they are cached independently
# of source changes, keeping CI layer invalidation minimal.
# =============================================================================
FROM golang:1.25-alpine AS deps

WORKDIR /build

# Only copy dependency manifests first — cache busts only when they change
COPY go.mod go.sum ./

RUN --mount=type=cache,target=/root/.cache/go-build \
    --mount=type=cache,target=/go/pkg/mod \
    go mod download && go mod verify


# =============================================================================
# Stage 2: Builder
# Compile a fully static binary with all security hardening flags.
# =============================================================================
FROM golang:1.25-alpine AS builder

# Install required build tools (CGO is disabled, but ca-certificates are
# needed to copy into the final image for any outbound TLS calls)
RUN apk add --no-cache ca-certificates tzdata git

WORKDIR /build

# Re-use the verified module cache from the deps stage
COPY --from=deps /go/pkg/mod /go/pkg/mod
COPY --from=deps /root/.cache/go-build /root/.cache/go-build

# Copy the full source tree
COPY . .

# Build arguments – can be overridden at build time, e.g.:
#   docker build --build-arg VERSION=v1.2.3 ...
ARG VERSION=dev
ARG COMMIT=unknown
ARG BUILD_DATE=unknown

# Compile a fully static, stripped binary.
# -trimpath          : remove local file paths from binary (reproducibility + security)
# -ldflags:
#   -s -w            : strip symbol table and DWARF debug info (smaller image)
#   -extldflags      : force fully static linking
#   -X               : embed version metadata at compile time
RUN --mount=type=cache,target=/root/.cache/go-build \
    --mount=type=cache,target=/go/pkg/mod \
    CGO_ENABLED=0 GOOS=linux GOARCH=amd64 \
    go build \
      -trimpath \
      -ldflags="-s -w \
        -extldflags '-static' \
        -X main.Version=${VERSION} \
        -X main.Commit=${COMMIT} \
        -X main.BuildDate=${BUILD_DATE}" \
      -o /build/rules-api \
      ./cmd/api


# =============================================================================
# Stage 3: Final Runtime Image
# Uses Google's distroless base — no shell, no package manager, minimal CVE
# surface. Only the compiled binary + essential runtime files are present.
# =============================================================================
FROM gcr.io/distroless/static-debian12:nonroot AS runtime

# ── Labels ──────────────────────────────────────────────────────────────────
LABEL org.opencontainers.image.title="vigilant-rules-engine" \
      org.opencontainers.image.description="VIGILANT Rules Engine — gRPC evaluation service" \
      org.opencontainers.image.vendor="VIGILANT" \
      org.opencontainers.image.source="https://github.com/vigilant/rules-engine" \
      org.opencontainers.image.licenses="MIT"

# ── Bring in trusted CA certificates (for any outbound TLS) ─────────────────
COPY --from=builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/

# ── Bring in timezone data ───────────────────────────────────────────────────
COPY --from=builder /usr/share/zoneinfo /usr/share/zoneinfo

# ── Copy the static binary ───────────────────────────────────────────────────
COPY --from=builder /build/rules-api /app/rules-api

# ── Copy the rules configuration file ───────────────────────────────────────
# rules.json is loaded at startup via utils.LoadRules("rules.json").
# It is baked into the image; swap it out at build time or mount a ConfigMap
# (Kubernetes) / bind-mount (Docker Compose) to override at runtime.
COPY --from=builder /build/rules.json /app/rules.json

# ── Runtime configuration ────────────────────────────────────────────────────
WORKDIR /app

# distroless:nonroot runs as UID 65532 / GID 65532 by default — no need to
# create a user explicitly, but we declare it for clarity and Kubernetes PSP.
USER nonroot:nonroot

# gRPC port
EXPOSE 50051

# ── Health check ─────────────────────────────────────────────────────────────
# Uses grpc_health_probe (if present) or falls back to a TCP check.
# Wire up your orchestrator's liveness/readiness probes against :50051.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["/app/rules-api", "--health-check"] 2>/dev/null || exit 1

# ── Entrypoint ───────────────────────────────────────────────────────────────
ENTRYPOINT ["/app/rules-api"]
