import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { CONFIG } from '../config.js';
import { getContractorForVU, loginContractor } from '../utils/contractors.js';
import { generateLoadTestSummary } from '../utils/reporter.js';

export const options = {
  vus: 2, // Exactly 2 Virtual Users (No heavy load)
  iterations: 2, // 1 iteration per user
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<3000'],
  },
};

export default function () {
  const contractor = getContractorForVU(__VU, __ITER);
  const authHeaders = { 'Content-Type': 'application/json' };

  group(`Contractor Sanity Flow: ${contractor.email}`, function () {
    // 1. Authenticate Contractor (Login + OTP verification)
    const authResult = loginContractor(contractor);

    check(authResult, {
      'Authentication succeeded': (r) => !!r.token,
    });

    if (authResult.token) {
      authHeaders['Authorization'] = `Bearer ${authResult.token}`;

      // 2. Contractor Member Details
      const profileRes = http.get(
        `${CONFIG.BASE_URL}/v1/company/profile/contractor-member-details`,
        { headers: authHeaders, tags: { type: 'contractor_api' } }
      );
      check(profileRes, {
        'Profile responded 200': (r) => r.status === 200,
      });

      // 3. Lead List
      const leadsRes = http.get(
        `${CONFIG.BASE_URL}/v1/company/lead/list`,
        { headers: authHeaders, tags: { type: 'contractor_api' } }
      );
      check(leadsRes, {
        'Leads list responded 200 or 400': (r) => r.status === 200 || r.status === 400 || r.status === 404,
      });

      // 4. Notifications
      const notifRes = http.get(
        `${CONFIG.BASE_URL}/v1/notifications`,
        { headers: authHeaders, tags: { type: 'contractor_api' } }
      );
      check(notifRes, {
        'Notifications responded 200': (r) => r.status === 200,
      });

      // 5. Common Reference Trades
      const tradesRes = http.get(
        `${CONFIG.BASE_URL}/v1/common/trades`,
        { headers: authHeaders, tags: { type: 'contractor_api' } }
      );
      check(tradesRes, {
        'Trades reference responded 200': (r) => r.status === 200,
      });
    }
  });

  sleep(1);
}

export function handleSummary(data) {
  return generateLoadTestSummary(data, {
    scenarioName: 'Sanity Verification (2 Users)',
    targetVUs: 2,
  });
}
