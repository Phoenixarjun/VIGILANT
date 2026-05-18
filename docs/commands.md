docker compose -f docker.compose.yml up -d


mlflow ui --host 127.0.0.1 --port 5000


# Docker
DEBEZIUM_URL=http://localhost:8083 ./scripts/init-cdc.sh

# Kubernetes (port-forward first)
kubectl port-forward svc/debezium-connect 8083:8083 &
./scripts/init-cdc.sh