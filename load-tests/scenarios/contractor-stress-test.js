import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { CONFIG } from '../config.js';
import { getContractorForVU, loginContractor } from '../utils/contractors.js';

export const options = {
  stages: [
    { duration: '30s', target: 20 },  // Baseline: 20 contractors
    { duration: '1m', target: 60 },   // Moderate: 60 contractors
    { duration: '1m', target: 120 },  // High load: 120 contractors
    { duration: '1m', target: 200 },  // Extreme stress: 200 contractors
    { duration: '30s', target: 0 },   // Cooldown
  ],
  thresholds: {
    'http_req_duration{type:contractor_api}': ['p(95)<4000'],
    http_req_failed: ['rate<0.10'], // Up to 10% tolerance during extreme stress
  },
};

export default function () {
  const contractor = getContractorForVU(__VU, __ITER);
  const authHeaders = { 'Content-Type': 'application/json' };

  group(`Contractor Stress: ${contractor.email}`, function () {
    const authResult = loginContractor(contractor);

    if (authResult.token) {
      authHeaders['Authorization'] = `Bearer ${authResult.token}`;

      // Concurrent profile access
      http.get(`${CONFIG.BASE_URL}/v1/company/profile/contractor-member-details`, {
        headers: authHeaders,
        tags: { type: 'contractor_api' },
      });

      // Concurrent lead listing
      const leadsRes = http.get(`${CONFIG.BASE_URL}/v1/company/lead/list`, {
        headers: authHeaders,
        tags: { type: 'contractor_api' },
      });
      check(leadsRes, {
        'Leads responded under stress': (r) => r.status === 200 || r.status === 429,
      });

      // Notifications
      http.get(`${CONFIG.BASE_URL}/v1/notifications`, {
        headers: authHeaders,
        tags: { type: 'contractor_api' },
      });
    }
  });

  sleep(0.5);
}
