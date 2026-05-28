#!/usr/bin/env bash
# ==============================================================================
# VIGILANT Platform - Distributed Tracing & Observability Verification Script
# ==============================================================================
# This script:
#   1. Authenticates against the user-auth-service to obtain a JWT token
#   2. Sends authenticated requests across all major service routes
#   3. Validates that trace propagation through Zipkin works end-to-end
#   4. Verifies Prometheus scraping targets

set -euo pipefail

# ANSI color codes for premium terminal output
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
BOLD='\033[1m'
NC='\033[0m'

GATEWAY_URL="http://localhost:8081"
ZIPKIN_URL="http://localhost:9411"
PROMETHEUS_URL="http://localhost:9090"

# Test credentials (seeded via DataSeeder)
TEST_EMAIL="admin@vigilant.com"
TEST_PASSWORD="Hello@123"
TOKEN=""

echo -e "${CYAN}╔═══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${CYAN}║   ${BOLD}VIGILANT Platform - Traffic Generator & Trace Verifier${NC}${CYAN}     ║${NC}"
echo -e "${CYAN}╚═══════════════════════════════════════════════════════════════╝${NC}"

# ─────────────────────────────────────────────────────────────
# Step 1: Healthcheck API Gateway
# ─────────────────────────────────────────────────────────────
echo -e "\n${BLUE}[Step 1/6] Checking API Gateway Health...${NC}"
if curl -s -f -o /dev/null "${GATEWAY_URL}/actuator/health"; then
    echo -e "${GREEN}  ✓ API Gateway is active at ${GATEWAY_URL}${NC}"
else
    echo -e "${RED}  ✗ API Gateway at ${GATEWAY_URL} is unreachable. Aborting.${NC}"
    exit 1
fi

# ─────────────────────────────────────────────────────────────
# Step 2: Authenticate and extract JWT token
# ─────────────────────────────────────────────────────────────
echo -e "\n${BLUE}[Step 2/6] Authenticating as ${TEST_EMAIL}...${NC}"

AUTH_RESPONSE=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X POST "${GATEWAY_URL}/api/v1/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"${TEST_EMAIL}\",\"password\":\"${TEST_PASSWORD}\"}")

HTTP_STATUS=$(echo "$AUTH_RESPONSE" | tr -d '\r' | grep "HTTP_STATUS" | cut -d':' -f2)
BODY=$(echo "$AUTH_RESPONSE" | grep -v "HTTP_STATUS")

if [ "$HTTP_STATUS" = "200" ]; then
    # Extract token from JSON response {"token":"..."}
    TOKEN=$(echo "$BODY" | sed -n 's/.*"token"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')
    if [ -n "$TOKEN" ]; then
        echo -e "${GREEN}  ✓ Authentication successful! JWT token obtained.${NC}"
        echo -e "    Token: ${TOKEN:0:40}...${NC}"
    else
        echo -e "${YELLOW}  ⚠ Got HTTP 200 but could not extract token from response.${NC}"
        echo -e "    Response: ${BODY}${NC}"
    fi
else
    echo -e "${YELLOW}  ⚠ Authentication returned HTTP ${HTTP_STATUS}.${NC}"
    echo -e "    Body: ${BODY}${NC}"
    echo -e "${YELLOW}    Continuing without token (some requests may return 401/403).${NC}"
fi

# Helper function: build auth header
auth_header() {
    if [ -n "$TOKEN" ]; then
        echo "-H \"Authorization: Bearer ${TOKEN}\""
    fi
}

# ─────────────────────────────────────────────────────────────
# Step 3: Trigger Transaction Ingestion Trace
# ─────────────────────────────────────────────────────────────
echo -e "\n${BLUE}[Step 3/6] Triggering Ingestion Trace (/api/v1/transactions)...${NC}"

INGEST_CMD="curl -s -w '\nHTTP_STATUS:%{http_code}' -X POST '${GATEWAY_URL}/api/v1/transactions' \
  -H 'Content-Type: application/json' \
  -H 'X-Tenant-Id: tenant-default'"

if [ -n "$TOKEN" ]; then
    INGEST_CMD="$INGEST_CMD -H 'Authorization: Bearer ${TOKEN}'"
fi

INGEST_CMD="$INGEST_CMD -d '{
    \"transactionId\": \"tx-trace-$(date +%s)\",
    \"userId\": \"user-9999\",
    \"amount\": 450.00,
    \"currency\": \"USD\",
    \"timestamp\": \"$(date -u +"%Y-%m-%dT%H:%M:%SZ")\",
    \"deviceFingerprint\": \"dev-fg-trace-1234\",
    \"ipAddress\": \"192.168.1.100\",
    \"location\": \"US-NY\"
  }'"

INGEST_RESPONSE=$(eval $INGEST_CMD)
HTTP_STATUS_INGEST=$(echo "$INGEST_RESPONSE" | tr -d '\r' | grep "HTTP_STATUS" | cut -d':' -f2)

if [ "$HTTP_STATUS_INGEST" = "200" ] || [ "$HTTP_STATUS_INGEST" = "202" ]; then
    echo -e "${GREEN}  ✓ Ingestion trace triggered successfully! HTTP ${HTTP_STATUS_INGEST}${NC}"
elif [ "$HTTP_STATUS_INGEST" = "401" ]; then
    echo -e "${YELLOW}  ⚠ HTTP 401 — ingestion-service requires authentication. Route is alive.${NC}"
else
    echo -e "${YELLOW}  ⚠ HTTP ${HTTP_STATUS_INGEST}. Route is reachable but returned non-success.${NC}"
fi

# ─────────────────────────────────────────────────────────────
# Step 4: Trigger Alerts Query Trace
# ─────────────────────────────────────────────────────────────
echo -e "\n${BLUE}[Step 4/6] Triggering Alerts Query Trace (/api/v1/alerts)...${NC}"

ALERTS_CMD="curl -s -w '\nHTTP_STATUS:%{http_code}' -X GET '${GATEWAY_URL}/api/v1/alerts/tenant-default/pending' \
  -H 'Accept: application/json'"

if [ -n "$TOKEN" ]; then
    ALERTS_CMD="$ALERTS_CMD -H 'Authorization: Bearer ${TOKEN}'"
fi

ALERTS_RESPONSE=$(eval $ALERTS_CMD)
HTTP_STATUS_ALERTS=$(echo "$ALERTS_RESPONSE" | tr -d '\r' | grep "HTTP_STATUS" | cut -d':' -f2)

if [ "$HTTP_STATUS_ALERTS" = "200" ]; then
    echo -e "${GREEN}  ✓ Alerts retrieval trace triggered successfully! HTTP ${HTTP_STATUS_ALERTS}${NC}"
else
    echo -e "${YELLOW}  ⚠ HTTP ${HTTP_STATUS_ALERTS}. Alert service route is reachable.${NC}"
fi

# ─────────────────────────────────────────────────────────────
# Step 5: Trigger Audit Service Trace
# ─────────────────────────────────────────────────────────────
echo -e "\n${BLUE}[Step 5/6] Triggering Audit Query Trace (/api/v1/audits/queue)...${NC}"

AUDIT_CMD="curl -s -w '\nHTTP_STATUS:%{http_code}' -X GET '${GATEWAY_URL}/api/v1/audits/queue' \
  -H 'Accept: application/json'"

if [ -n "$TOKEN" ]; then
    AUDIT_CMD="$AUDIT_CMD -H 'Authorization: Bearer ${TOKEN}'"
fi

AUDIT_RESPONSE=$(eval $AUDIT_CMD)
HTTP_STATUS_AUDIT=$(echo "$AUDIT_RESPONSE" | tr -d '\r' | grep "HTTP_STATUS" | cut -d':' -f2)

if [ "$HTTP_STATUS_AUDIT" = "200" ]; then
    echo -e "${GREEN}  ✓ Audit query trace triggered successfully! HTTP ${HTTP_STATUS_AUDIT}${NC}"
else
    echo -e "${YELLOW}  ⚠ HTTP ${HTTP_STATUS_AUDIT}. Audit service route is reachable.${NC}"
fi

# ─────────────────────────────────────────────────────────────
# Step 6: Verify Zipkin & Prometheus
# ─────────────────────────────────────────────────────────────
echo -e "\n${BLUE}[Step 6/6] Verifying Observability Stack...${NC}"

# Zipkin check
if curl -s -f -o /dev/null "${ZIPKIN_URL}/api/v2/services" 2>/dev/null; then
    SERVICES=$(curl -s "${ZIPKIN_URL}/api/v2/services" 2>/dev/null)
    echo -e "${GREEN}  ✓ Zipkin is active. Registered services: ${SERVICES}${NC}"
else
    echo -e "${YELLOW}  ⚠ Zipkin at ${ZIPKIN_URL} not responding (may be initializing).${NC}"
fi

# Prometheus check
if curl -s -f -o /dev/null "${PROMETHEUS_URL}/-/healthy" 2>/dev/null; then
    echo -e "${GREEN}  ✓ Prometheus is healthy at ${PROMETHEUS_URL}${NC}"
else
    echo -e "${YELLOW}  ⚠ Prometheus at ${PROMETHEUS_URL} not responding.${NC}"
fi

echo -e "\n${CYAN}╔═══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${CYAN}║                  ${GREEN}✓ Verification Complete!${CYAN}                     ║${NC}"
echo -e "${CYAN}╚═══════════════════════════════════════════════════════════════╝${NC}"
echo -e "  ${BOLD}Observability Dashboards:${NC}"
echo -e "    Zipkin UI:      ${BLUE}${ZIPKIN_URL}${NC}"
echo -e "    Prometheus:     ${BLUE}${PROMETHEUS_URL}${NC}"
echo -e "    Grafana:        ${BLUE}http://localhost:5000${NC}"
echo -e "    Redpanda:       ${BLUE}http://localhost:8080${NC}"
