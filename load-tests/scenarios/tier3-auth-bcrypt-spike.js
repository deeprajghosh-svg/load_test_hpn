import http from 'k6/http';
import { check, group } from 'k6';
import { CONFIG } from '../config.js';
import { getContractorForVU, VETTING_CREDENTIALS } from '../utils/contractors.js';
import { generateLoadTestSummary } from '../utils/reporter.js';

// VUs parameter: 2 for sanity, up to 1000 for full Bcrypt CPU storm
const VUS = parseInt(__ENV.VUS || '2');

export const options = {
  stages: [
    { duration: '3s', target: VUS },
    { duration: '10s', target: VUS },
    { duration: '2s', target: 0 },
  ],
  thresholds: {
    'http_req_duration{type:bcrypt_login}': ['p(95)<400'],
    http_req_failed: ['rate<0.05'],
  },
};

export default function () {
  const contractor = getContractorForVU(__VU, __ITER);
  const payload = JSON.stringify({
    email: contractor.email,
    password: VETTING_CREDENTIALS.password,
  });

  group('Bcrypt CPU Storm Login', function () {
    const res = http.post(`${CONFIG.BASE_URL}/v1/auth/login`, payload, {
      headers: { 'Content-Type': 'application/json' },
      tags: { type: 'bcrypt_login' },
    });

    check(res, {
      'Login responded (200/201/400)': (r) => [200, 201, 400].includes(r.status),
      'Bcrypt response under 400ms SLA': (r) => r.timings.duration < 400,
    });
  });
}

export function handleSummary(data) {
  return generateLoadTestSummary(data, {
    scenarioName: 'Tier 3: Bcrypt Password Hashing CPU Spike Test',
    targetVUs: VUS,
  });
}
