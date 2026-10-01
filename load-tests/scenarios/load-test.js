import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { CONFIG } from '../config.js';

export const options = {
  stages: [
    { duration: '30s', target: 20 },  // Ramp-up to 20 users over 30s
    { duration: '1m', target: 50 },   // Ramp-up to 50 users over 1m
    { duration: '2m', target: 50 },   // Stay at 50 users (peak load) for 2m
    { duration: '30s', target: 0 },   // Ramp-down to 0 users
  ],
  thresholds: CONFIG.THRESHOLDS,
};

export default function () {
  const headers = { 'Content-Type': 'application/json' };

  group('Public Discovery & Endpoints', function () {
    const health = http.get(`${CONFIG.BASE_URL}/v1/health/live`);
    check(health, { 'Health status 200': (r) => r.status === 200 });

    const trades = http.get(`${CONFIG.BASE_URL}/v1/common/trades`);
    check(trades, { 'Trades status 200': (r) => r.status === 200 });

    const tiers = http.get(`${CONFIG.BASE_URL}/v1/common/tiers`);
    check(tiers, { 'Tiers status 200': (r) => r.status === 200 });

    const checkAvail = http.post(
      `${CONFIG.BASE_URL}/v1/company/onboarding/check-group-availability`,
      JSON.stringify({ zipCode: '03282' }),
      { headers }
    );
    check(checkAvail, { 'Group availability responded': (r) => r.status === 200 || r.status === 201 });
  });

  sleep(Math.random() * 2 + 1); // Random sleep 1-3s to simulate realistic user think time
}
