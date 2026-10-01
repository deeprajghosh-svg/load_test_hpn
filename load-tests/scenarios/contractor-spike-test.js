import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { CONFIG } from '../config.js';
import { getContractorForVU, loginContractor } from '../utils/contractors.js';

export const options = {
  stages: [
    { duration: '10s', target: 10 },   // Baseline low traffic
    { duration: '15s', target: 100 },  // Instant spike (100 contractors receiving lead notification)
    { duration: '30s', target: 100 },  // Maintain spike
    { duration: '15s', target: 10 },   // Drop back
    { duration: '10s', target: 0 },    // Recovery
  ],
  thresholds: {
    'http_req_duration{type:contractor_api}': ['p(95)<3500'],
    http_req_failed: ['rate<0.05'],
  },
};

export default function () {
  const contractor = getContractorForVU(__VU, __ITER);
  const authHeaders = { 'Content-Type': 'application/json' };

  group(`Contractor Spike: ${contractor.email}`, function () {
    const authResult = loginContractor(contractor);

    if (authResult.token) {
      authHeaders['Authorization'] = `Bearer ${authResult.token}`;

      // Instant rush on lead inbox
      const leadsRes = http.get(`${CONFIG.BASE_URL}/v1/company/lead/list`, {
        headers: authHeaders,
        tags: { type: 'contractor_api' },
      });
      check(leadsRes, {
        'Leads responded during rush': (r) => r.status === 200 || r.status === 429,
      });

      // Contractor member details
      http.get(`${CONFIG.BASE_URL}/v1/company/profile/contractor-member-details`, {
        headers: authHeaders,
        tags: { type: 'contractor_api' },
      });
    }
  });

  sleep(0.5);
}
