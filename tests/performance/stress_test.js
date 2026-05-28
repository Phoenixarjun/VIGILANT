import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '15s', target: 100 },  // 0 to 100 VUs
    { duration: '30s', target: 500 },  // 100 to 500 VUs
    { duration: '30s', target: 1000 }, // 500 to 1000 VUs (The Breaking Point)
    { duration: '30s', target: 0 },    // Ramp down to 0 VUs
  ],
  thresholds: {
    // Under stress conditions, we monitor latency degradation but allow higher limits
    http_req_duration: ['p(95) < 1500'], 
    http_req_failed: ['rate < 0.05'],    // Error rate must remain < 5% under heavy stress
  },
};

export default function () {
  const gatewayUrl = 'http://localhost:8081/api/v1/transactions';
  
  // Create a mix of normal transactions and massive fraud attacks
  const isAttack = Math.random() < 0.3; // 30% of requests are fraud attacks
  
  const amount = isAttack 
    ? Math.floor(Math.random() * 50000) + 15000  // High-value fraud attack (exceeding $15,000)
    : Math.floor(Math.random() * 200) + 5;       // Normal shopping transaction

  const payload = JSON.stringify({
    transaction_id: `tx-stress-${__VU}-${__ITER}-${Date.now()}`,
    tenant_id: 'vigilant_ecommerce',
    timestamp: new Date().toISOString(),
    payload: {
      amount: amount,
      currency: 'USD',
      user_id: isAttack ? 'user-target-fraud-999' : `user-${Math.floor(Math.random() * 5000)}`,
      card_number: isAttack ? '4111222233334444' : `4222${Math.floor(100000000000 + Math.random() * 900000000000)}`,
      device_ip: isAttack ? '198.51.100.42' : '192.168.1.15',
      merchant_category: isAttack ? 'electronics_high_value' : 'groceries',
    },
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'X-Tenant-Id': 'vigilant_ecommerce',
    },
  };

  const res = http.post(gatewayUrl, payload, params);
  
  check(res, {
    'gateway responded': (r) => r.status === 202 || r.status === 200,
    'not a 5xx error': (r) => r.status < 500,
  });

  // Short sleep to simulate real-world rapid request distribution
  sleep(0.1); 
}
