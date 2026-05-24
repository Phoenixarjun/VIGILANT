#!/bin/bash

set -e

DEBEZIUM_URL="http://localhost:8083"

CONNECTOR_JSON='{
  "name": "audit-connector",
  "config": {
    "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
    "database.hostname": "postgres-audit",
    "database.port": "5432",
    "database.user": "audit_admin",
    "database.password": "audit_password",
    "database.dbname": "audit_db",
    "table.include.list": "public.audit_records",
    "plugin.name": "pgoutput",
    "topic.prefix": "vigilant",
    "slot.name": "audit_slot",
    "key.converter": "org.apache.kafka.connect.json.JsonConverter",
    "value.converter": "org.apache.kafka.connect.json.JsonConverter",
    "key.converter.schemas.enable": "false",
    "value.converter.schemas.enable": "false"
  }
}'

echo "Registering audit-connector with Debezium..."

RESPONSE=$(curl -s -X POST \
  -H "Accept:application/json" \
  -H "Content-Type:application/json" \
  -d "$CONNECTOR_JSON" \
  "$DEBEZIUM_URL/connectors")

echo "Response: $RESPONSE"

if echo "$RESPONSE" | grep -q '"name":"audit-connector"'; then
  echo "Connector registered successfully!"
else
  echo "Failed to register connector. Response: $RESPONSE"
  exit 1
fi
