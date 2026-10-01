import http from 'k6/http';
import { check, sleep } from 'k6';
import { CONFIG } from '../config.js';

export const options = {
  stages: [
    { duration: '10s', target: 10 },   // Low baseline traffic
    { duration: '15s', target: 150 },  // Instant surge / spike
    { duration: '30s', target: 150 },  // Stay at spike
    { duration: '10s', target: 10 },   // Drop back to baseline
    { duration: '15s', target: 0 },    // Cooldown
  ],
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<3000'],
  },
};

export default function () {
  const res = http.get(`${CONFIG.BASE_URL}/v1/health/live`);
  check(res, {
    'Health Check during spike is 200': (r) => r.status === 200,
  });

  const tradesRes = http.get(`${CONFIG.BASE_URL}/v1/common/trades`);
  check(tradesRes, {
    'Trades endpoint during spike is 200': (r) => r.status === 200,
  });

  sleep(0.5);
}
