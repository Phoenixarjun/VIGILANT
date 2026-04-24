#!/bin/bash

set -e

DEBEZIUM_URL="http://localhost:8083"

CONNECTOR_JSON='{
  "name": "outbox-connector",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname": "postgres-orchestrator",
    "database.port": "5432",
    "database.user": "saga_admin",
    "database.password": "saga_password",
    "database.dbname": "saga_db",
    "table.include.list": "public.outbox_events",
    "plugin.name": "pgoutput",
    "topic.prefix": "vigilant",
    "slot.name": "outbox_slot",
    "key.converter": "org.apache.kafka.connect.json.JsonConverter",
    "value.converter": "org.apache.kafka.connect.json.JsonConverter",
    "key.converter.schemas.enable": "false",
    "value.converter.schemas.enable": "false"
  }
}'

echo "Registering outbox-connector with Debezium..."

RESPONSE=$(curl -s -X POST \
  -H "Accept:application/json" \
  -H "Content-Type:application/json" \
  -d "$CONNECTOR_JSON" \
  "$DEBEZIUM_URL/connectors")

echo "Response: $RESPONSE"

if echo "$RESPONSE" | grep -q '"name":"outbox-connector"'; then
  echo "Connector registered successfully!"
else
  echo "Failed to register connector. Response: $RESPONSE"
  exit 1
fi