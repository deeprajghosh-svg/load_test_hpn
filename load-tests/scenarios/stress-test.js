import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { CONFIG } from '../config.js';

export const options = {
  stages: [
    { duration: '30s', target: 50 },   // Below normal load
    { duration: '1m', target: 100 },   // Normal load
    { duration: '1m', target: 200 },   // Around breaking point
    { duration: '1m', target: 300 },   // Beyond breaking point / high stress
    { duration: '30s', target: 0 },    // Scale down & recovery
  ],
  thresholds: {
    http_req_failed: ['rate<0.10'],    // Up to 10% errors allowed during extreme stress
    http_req_duration: ['p(95)<4000'], // 95% requests below 4s
  },
};

export default function () {
  const headers = { 'Content-Type': 'application/json' };

  group('Stress Test Target Endpoints', function () {
    const health = http.get(`${CONFIG.BASE_URL}/v1/health/live`);
    check(health, { 'Health ok': (r) => r.status === 200 });

    const trades = http.get(`${CONFIG.BASE_URL}/v1/common/trades`);
    check(trades, { 'Trades ok': (r) => r.status === 200 });

    const lookup = http.post(
      `${CONFIG.BASE_URL}/v1/company/onboarding/company-info-find-group`,
      JSON.stringify({ zipCode: '03282', primaryTrade: 'Cabinet Refacing' }),
      { headers }
    );
    check(lookup, { 'Lookup responded': (r) => r.status === 200 || r.status === 201 });
  });

  sleep(1);
}
