import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '10s', target: 50 },  // Ramp up to 50 VUs
    { duration: '30s', target: 50 },  // Stay at 50 VUs
    { duration: '10s', target: 0 },   // Ramp down to 0 VUs
  ],
  thresholds: {
    http_req_duration: ['p(95) < 200'], // 95% of requests must complete under 200ms
    http_req_failed: ['rate < 0.01'],    // Error rate < 1%
  },
};

export default function () {
  // 1. GET request to the API Gateway health endpoint
  const gatewayHealthRes = http.get('http://localhost:8081/actuator/health');
  check(gatewayHealthRes, {
    'gateway health status is 200': (r) => r.status === 200,
  });

  // 2. POST request to the Ingestion Service directly
  const ingestionUrl = 'http://localhost:8087/api/v1/ingest';
  const payload = JSON.stringify({
    transaction_id: `tx-load-${__VU}-${__ITER}-${Date.now()}`,
    tenant_id: 'vigilant_ecommerce',
    timestamp: new Date().toISOString(),
    payload: {
      amount: Math.floor(Math.random() * 1000) + 1,
      currency: 'USD',
      user_id: `user-${Math.floor(Math.random() * 10000)}`,
      card_number: '4111222233334444',
      device_ip: '192.168.1.1',
    },
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'X-Tenant-Id': 'vigilant_ecommerce',
    },
  };

  const ingestionRes = http.post(ingestionUrl, payload, params);
  check(ingestionRes, {
    'ingestion status is 202': (r) => r.status === 202,
    'has transaction_id': (r) => r.json() && r.json().transaction_id !== undefined,
  });

  sleep(1); // Standard pacing of 1 second per VU iteration
}
