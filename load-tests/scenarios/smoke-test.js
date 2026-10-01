import http from 'k6/http';
import { check, sleep } from 'k6';
import { CONFIG } from '../config.js';

export const options = {
  vus: 1, // 1 Virtual User
  duration: '10s', // Run for 10 seconds to verify test configuration
  thresholds: {
    http_req_failed: ['rate<0.01'], // 0% failures allowed
    http_req_duration: ['p(95)<2000'],
  },
};

export default function () {
  // 1. Test Health Live
  const healthLiveRes = http.get(`${CONFIG.BASE_URL}/v1/health/live`);
  check(healthLiveRes, {
    'Health Live status is 200': (r) => r.status === 200,
  });

  // 2. Test Health Ready
  const healthReadyRes = http.get(`${CONFIG.BASE_URL}/v1/health/ready`);
  check(healthReadyRes, {
    'Health Ready status is 200': (r) => r.status === 200,
  });

  sleep(1);
}
