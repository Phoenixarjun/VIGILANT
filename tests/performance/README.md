# VIGILANT Platform - Performance Testing Suite

This directory contains industry-standard `k6` scripts for validating the scalability, load capacities, and structural breaking points of the VIGILANT platform running inside our Kubernetes cluster.

---

## 1. Prerequisites & Cluster Setup

Before launching the performance tests, ensure that the Kubernetes Services are exposed to your local machine (localhost).

### Port-Forwarding commands
Open a terminal and run the following command to forward the necessary services to your host environment:

```bash
# Forward the API Gateway (Port 8081)
kubectl port-forward svc/api-gateway 8081:8081

# Forward the Ingestion Service (Port 8087)
kubectl port-forward svc/ingestion-service 8087:8087
```

*Note: For the Stress Test, if Grafana or Prometheus are needed to trace telemetry, you can access the Grafana NodePort directly at `http://localhost:30500` without any port-forwarding!*

---

## 2. Execution Instructions (No Local Installation Required)

We leverage the official Grafana `k6` container image to execute the scripts against the host network. This isolates dependencies and avoids polluting your local system environment.

### A. Run the Load Test
The Load Test ramps up to 50 Virtual Users (VUs), stays constant for 30s to verify cluster stability, and ramps down. It expects a p(95) latency under 200ms and < 1% error rate.

Run the following command in PowerShell/Terminal:

```bash
# Run Load Test using Docker (Host network mode)
docker run --rm -i --network host grafana/k6 run - < load_test.js
```

### B. Run the Stress Test
The Stress Test ramps from 0 VUs to a peak of 1000 VUs to determine system capabilities under heavy load, simulating a massive concurrent fraud event through the API Gateway.

Run the following command in PowerShell/Terminal:

```bash
# Run Stress Test using Docker (Host network mode)
docker run --rm -i --network host grafana/k6 run - < stress_test.js
```

---

## 3. Script Architectures & Telemetry Scenarios

### 1. Load Test (`load_test.js`)
* **Phase 1: Ramp-Up:** 0 -> 50 VUs (10 seconds)
* **Phase 2: Peak Load:** 50 VUs constant (30 seconds)
* **Phase 3: Ramp-Down:** 50 -> 0 VUs (10 seconds)
* **Scenarios Executed:**
  * `GET` request validating API Gateway routing health (`/actuator/health`).
  * `POST` request with random transactional telemetry directly targeting the Ingestion Service endpoint (`/api/v1/ingest`).
* **SLA Thresholds:**
  * `http_req_duration`: 95% of all calls must resolve under 200ms (`p(95) < 200`).
  * `http_req_failed`: Error rate must be strictly under 1% (`rate < 0.01`).

### 2. Stress Test (`stress_test.js`)
* **Phase 1: Warmup:** 0 -> 100 VUs (15 seconds)
* **Phase 2: Moderate Load:** 100 -> 500 VUs (30 seconds)
* **Phase 3: High Stress:** 500 -> 1000 VUs (30 seconds) *— The Breaking Point*
* **Phase 4: Cooldown:** 1000 -> 0 VUs (30 seconds)
* **Scenarios Executed:**
  * Heavy `POST` transaction traffic sent through the API Gateway endpoint (`/api/v1/transactions`). 
  * Integrates a realistic **30% Fraud Attack / 70% Normal Transaction** distribution.
  * Suspicious payloads trigger rules-engine blocks and saga orchestration paths in the cluster backend.
* **SLA Thresholds:**
  * `http_req_duration`: 95% of all calls must resolve under 1500ms (`p(95) < 1500`) under high concurrency.
  * `http_req_failed`: Total error rate must not exceed 5% (`rate < 0.05`).
