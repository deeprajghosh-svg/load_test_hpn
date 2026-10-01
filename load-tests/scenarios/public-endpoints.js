import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { CONFIG } from '../config.js';

export const options = {
  stages: [
    { duration: '30s', target: 20 },  // Ramp up to 20 users over 30s
    { duration: '1m', target: 20 },   // Stay at 20 users for 1 min
    { duration: '20s', target: 0 },   // Ramp down to 0
  ],
  thresholds: {
    http_req_duration: ['p(95)<1500'], // 95% of requests must complete below 1.5s
    http_req_failed: ['rate<0.01'],    // Less than 1% errors
  },
};

export default function () {
  const headers = {
    'Content-Type': 'application/json',
  };

  group('01. Health Check & Core Specs', function () {
    // 1. Health Live
    const healthLiveRes = http.get(`${CONFIG.BASE_URL}/v1/health/live`);
    check(healthLiveRes, {
      'Health Live status is 200': (r) => r.status === 200,
      'Health Live latency < 1000ms': (r) => r.timings.duration < 1000,
    });

    // 2. Health Ready
    const healthReadyRes = http.get(`${CONFIG.BASE_URL}/v1/health/ready`);
    check(healthReadyRes, {
      'Health Ready status is 200': (r) => r.status === 200,
      'Health Ready latency < 1000ms': (r) => r.timings.duration < 1000,
    });

    // 3. Swagger Specs JSON
    const specRes = http.get(`${CONFIG.BASE_URL}/docs-json`);
    check(specRes, {
      'Swagger docs-json status is 200': (r) => r.status === 200,
      'Swagger spec latency < 2500ms': (r) => r.timings.duration < 2500,
    });
  });

  group('02. Public Reference & Discovery', function () {
    // 1. Trades list
    const tradesRes = http.get(`${CONFIG.BASE_URL}/v1/common/trades`);
    check(tradesRes, {
      'Trades status is 200': (r) => r.status === 200,
    });

    // 2. Tiers list
    const tiersRes = http.get(`${CONFIG.BASE_URL}/v1/common/tiers`);
    check(tiersRes, {
      'Tiers status is 200': (r) => r.status === 200,
    });

    // 3. Check group availability
    const groupCheckPayload = JSON.stringify({ zipCode: '03282' });
    const groupCheckRes = http.post(
      `${CONFIG.BASE_URL}/v1/company/onboarding/check-group-availability`,
      groupCheckPayload,
      { headers }
    );
    check(groupCheckRes, {
      'Check group availability status is 200 or 201': (r) => r.status === 200 || r.status === 201,
    });
  });

  sleep(1);
}
