#!/bin/bash
set -euo pipefail

CONNECTOR_NAME="${CONNECTOR_NAME:-vigilant-outbox-connector}"
DEBEZIUM_URL="${DEBEZIUM_URL:-http://localhost:8083}"
RETRIES="${RETRIES:-10}"
SLEEP="${SLEEP:-3}"

payload=$(cat <<EOF
{
  "name": "$CONNECTOR_NAME",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "tasks.max": "1",
    "database.hostname": "postgres-orchestrator",
    "database.port": "5432",
    "database.user": "saga_admin",
    "database.password": "saga_password",
    "database.dbname": "saga_db",
    "topic.prefix": "vigilant",
    "schema.include.list": "public",
    "table.include.list": "public.outbox_events",
    "plugin.name": "pgoutput",
    "slot.name": "outbox_slot",
    "tombstones.on.delete": "false",
    "key.converter": "org.apache.kafka.connect.storage.StringConverter",
    "value.converter": "org.apache.kafka.connect.json.JsonConverter",
    "value.converter.schemas.enable": "false"
  }
}
EOF
)

echo "Registering Debezium Postgres Connector: $CONNECTOR_NAME"

for i in $(seq 1 "$RETRIES"); do
  response=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$DEBEZIUM_URL/connectors/" \
    -H "Accept: application/json" \
    -H "Content-Type: application/json" \
    -d "$payload" 2>/dev/null || echo "000")

  if [ "$response" = "201" ] || [ "$response" = "409" ]; then
    if [ "$response" = "409" ]; then
      echo "Connector '$CONNECTOR_NAME' already exists (HTTP 409) — updating instead."
      curl -s -X PUT "$DEBEZIUM_URL/connectors/$CONNECTOR_NAME/config" \
        -H "Accept: application/json" \
        -H "Content-Type: application/json" \
        -d "$payload" > /dev/null
    fi
    echo "CDC Pipeline Initialized: $CONNECTOR_NAME"
    exit 0
  fi

  echo "Attempt $i/$RETRIES — Debezium not ready (HTTP $response), retrying in ${SLEEP}s..."
  sleep "$SLEEP"
done

echo "Failed to register connector after $RETRIES attempts." >&2
exit 1
