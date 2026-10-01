import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { CONFIG } from '../config.js';
import { getContractorForVU, loginContractor } from '../utils/contractors.js';
import { generateLoadTestSummary } from '../utils/reporter.js';

export const options = {
  stages: [
    { duration: '30s', target: 200 },   // Warm-up to 200 contractors
    { duration: '1m', target: 500 },    // Scale to 500 contractors
    { duration: '1m', target: 1000 },   // Ramp to 1,000 contractors
    { duration: '2m', target: 2000 },   // Peak heavy load: 2,000 concurrent contractors
    { duration: '2m', target: 2000 },   // Sustained 2,000 concurrent contractors
    { duration: '1m', target: 500 },    // Ramp down to 500
    { duration: '30s', target: 0 },     // Graceful cooldown
  ],
  thresholds: {
    'http_req_duration{type:contractor_auth}': ['p(95)<6000'],
    'http_req_duration{type:contractor_api}': ['p(95)<5000'],
    http_req_failed: ['rate<0.15'], // Tolerance threshold under massive 2k concurrent load
  },
  noConnectionReuse: false,
  userAgent: 'k6-loadtest-2000vu/1.0',
};

export default function () {
  // Select a distinct contractor account round-robin across all 2000 VUs
  const contractor = getContractorForVU(__VU, __ITER);
  const authHeaders = { 'Content-Type': 'application/json' };

  group(`Contractor Flow (2000 Load): ${contractor.email}`, function () {
    // 1. Authenticate Contractor (Login + OTP verification)
    const authResult = loginContractor(contractor);

    if (authResult.token) {
      authHeaders['Authorization'] = `Bearer ${authResult.token}`;

      const companyId = authResult.data?.company?.[0]?.id || contractor.companyId;
      const primaryTradeId = authResult.data?.groups?.[0]?.company?.trades?.primaryTrade?.id || 1;

      // 2. Load Contractor Member Details & Profile
      const profileRes = http.get(
        `${CONFIG.BASE_URL}/v1/company/profile/contractor-member-details`,
        { headers: authHeaders, tags: { type: 'contractor_api' } }
      );
      check(profileRes, {
        'Profile details responded 200 or 429': (r) => r.status === 200 || r.status === 429,
      });

      // 3. Browse Lead Inbox / Lead List
      const leadUrl = companyId
        ? `${CONFIG.BASE_URL}/v1/company/lead/list-web?companyId=${companyId}`
        : `${CONFIG.BASE_URL}/v1/company/lead/list-web`;
      const leadsRes = http.get(leadUrl, {
        headers: authHeaders,
        tags: { type: 'contractor_api' },
      });
      check(leadsRes, {
        'Leads list responded 200 or 429': (r) => r.status === 200 || r.status === 429,
      });

      // 4. Retrieve Contractor Notifications
      const notifRes = http.get(
        `${CONFIG.BASE_URL}/v1/notifications`,
        { headers: authHeaders, tags: { type: 'contractor_api' } }
      );
      check(notifRes, {
        'Notifications responded 200 or 429': (r) => r.status === 200 || r.status === 429,
      });

      // 5. Payment Cards & Wallet Check
      const payRes = http.get(
        `${CONFIG.BASE_URL}/v1/payment/cards?groupTradeId=${primaryTradeId}`,
        { headers: authHeaders, tags: { type: 'contractor_api' } }
      );
      check(payRes, {
        'Payment cards responded 200 or 429': (r) => r.status === 200 || r.status === 429,
      });

      // 6. Common Reference Trades
      const tradesRes = http.get(
        `${CONFIG.BASE_URL}/v1/common/trades`,
        { headers: authHeaders, tags: { type: 'contractor_api' } }
      );
      check(tradesRes, {
        'Trades responded 200 or 429': (r) => r.status === 200 || r.status === 429,
      });

      // 7. Company Details
      if (companyId) {
        const compRes = http.get(
          `${CONFIG.BASE_URL}/v1/company/${companyId}`,
          { headers: authHeaders, tags: { type: 'contractor_api' } }
        );
        check(compRes, {
          'Company details responded 200 or 429': (r) => r.status === 200 || r.status === 429,
        });
      }
    }
  });

  // Realistic contractor think time between actions
  sleep(Math.random() * 2 + 1);
}

export function handleSummary(data) {
  return generateLoadTestSummary(data, {
    scenarioName: 'Contractor 2,000 Scale Load Test',
    targetVUs: 2000,
  });
}

