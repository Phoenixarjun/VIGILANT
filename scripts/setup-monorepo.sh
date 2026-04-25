#!/usr/bin/env bash
set -euo pipefail

BASE_URL="https://start.spring.io/starter.zip"
GROUP_ID="com.vigilant"

# 1. Create Top-Level Monorepo Folders
echo "🏗️  Creating top-level monorepo structure..."
cd ../
mkdir -p backend frontend infra scripts docs mlops
echo "✅ Top-level folders created."
echo "---------------------------------------"

generate_java_service() {
  NAME=$1
  DEPS=$2

  # SAFETY CHECK: If the folder exists, skip it
  if [ -d "${NAME}" ]; then
    echo "⚠️  Directory '${NAME}' already exists. Skipping generation."
    echo "---------------------------------------"
    return
  fi

  echo "☕ Generating Java Service: ${NAME}..."

  curl -s -L -w "%{http_code}" \
    -d language=java \
    -d type=maven-project \
    -d javaVersion=21 \
    -d dependencies="${DEPS}" \
    -d groupId="${GROUP_ID}" \
    -d artifactId="${NAME}" \
    -d name="${NAME}" \
    -o "${NAME}.zip" \
    "${BASE_URL}" > status_code.txt

  STATUS=$(cat status_code.txt)
  rm status_code.txt

  if [ "$STATUS" != "200" ]; then
    echo "❌ Failed to generate ${NAME}. HTTP status: $STATUS"
    cat "${NAME}.zip"
    exit 1
  fi

  if unzip -t "${NAME}.zip" > /dev/null 2>&1; then
    unzip -q "${NAME}.zip" -d "${NAME}"
    rm "${NAME}.zip"
  else
    echo "❌ Downloaded file for ${NAME} is not a valid zip."
    exit 1
  fi

  echo "✅ ${NAME} generated successfully."
  echo "---------------------------------------"
}

cd backend

# 2. Generate Java Services (Cold Path & Gateway)
# Gateway: Routing and Rate Limiting
generate_java_service "api-gateway" "cloud-gateway,actuator,data-redis-reactive"

# Auth: RBAC and JWT
generate_java_service "user-auth-service" "web,security,data-jpa,postgresql,actuator,validation,lombok"

# Audit: Immutable Ledger using Cassandra
generate_java_service "audit-service" "web,data-cassandra,kafka,actuator,lombok"

# Alerts: WebSockets and Redis Deduplication
generate_java_service "alert-service" "web,data-redis,websocket,kafka,actuator,lombok"

# Stream Aggregator: Processing Kafka Streams
generate_java_service "stream-aggregator" "web,kafka,kafka-streams,data-redis,actuator,lombok"


# 3. Create Placeholders for Go, Python, and Triton Services
echo "🧱 Creating placeholder directories for Go and Python services..."

# Go Services (Hot Path)
mkdir -p risk-orchestrator velocity-service rules-engine 

# Python Services (ML & AI)
mkdir -p feature-service model-management ai-agent-service ml-service

# Triton (C++)
mkdir -p ml-inference-server

echo "✅ Placeholders created."
echo "---------------------------------------"

cd ..
echo "🎉 VIGILANT Monorepo skeleton initialized successfully!"