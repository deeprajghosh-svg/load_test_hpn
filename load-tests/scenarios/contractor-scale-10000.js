import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { CONFIG } from '../config.js';
import { getContractorForVU, loginContractor } from '../utils/contractors.js';

export const options = {
  // 10,000 Virtual Users Stage Configuration
  stages: [
    { duration: '1m', target: 1000 },   // Gradual ramp to 1,000 VUs
    { duration: '2m', target: 3000 },   // Ramp to 3,000 VUs
    { duration: '2m', target: 6000 },   // Scale to 6,000 VUs
    { duration: '3m', target: 10000 },  // Peak: 10,000 Concurrent Contractor Users
    { duration: '3m', target: 10000 },  // Sustained 10,000 Peak Load
    { duration: '2m', target: 2000 },   // Step-down recovery
    { duration: '1m', target: 0 },      // Cooldown
  ],
  thresholds: {
    'http_req_duration{type:contractor_auth}': ['p(95)<10000'],
    'http_req_duration{type:contractor_api}': ['p(95)<6000'],
    http_req_failed: ['rate<0.25'], // Threshold for extreme 10k scale
  },
  // Engine optimizations for massive scale
  batch: 20,
  batchPerHost: 20,
  noConnectionReuse: false,
  userAgent: 'k6-loadtest-10000vu/1.0',
};

export default function () {
  // Stagger arrival / think time to distribute load across 10,000 users
  const contractor = getContractorForVU(__VU, __ITER);
  const authHeaders = { 
    'Content-Type': 'application/json',
  };

  // Randomized startup jitter (1-5s) to avoid 10k simultaneous spikes on t=0
  sleep(Math.random() * 4 + 1);

  group(`Contractor Flow (10k Scale): ${contractor.email}`, function () {
    // 1. Authenticate Contractor with configured request parameters
    const authResult = loginContractor(contractor);

    if (authResult.token) {
      authHeaders['Authorization'] = `Bearer ${authResult.token}`;

      // 2. Profile Details
      http.get(
        `${CONFIG.BASE_URL}/v1/company/profile/contractor-member-details`,
        { headers: authHeaders, tags: { type: 'contractor_api' }, timeout: '15s' }
      );

      // 3. Lead List
      const leadsRes = http.get(
        `${CONFIG.BASE_URL}/v1/company/lead/list`,
        { headers: authHeaders, tags: { type: 'contractor_api' }, timeout: '15s' }
      );
      check(leadsRes, {
        'Leads responded': (r) => r.status === 200 || r.status === 429,
      });

      // 4. Notifications
      http.get(
        `${CONFIG.BASE_URL}/v1/notifications`,
        { headers: authHeaders, tags: { type: 'contractor_api' }, timeout: '15s' }
      );

      // 5. Business Hours Settings
      http.get(
        `${CONFIG.BASE_URL}/v1/company/settings/business-hours`,
        { headers: authHeaders, tags: { type: 'contractor_api' }, timeout: '15s' }
      );

      // 6. Payment Cards
      http.get(
        `${CONFIG.BASE_URL}/v1/payment/cards`,
        { headers: authHeaders, tags: { type: 'contractor_api' }, timeout: '15s' }
      );
    }

    // 7. Discovery check group availability
    const zipToCheck = contractor.pincode || '04097';
    http.post(
      `${CONFIG.BASE_URL}/v1/company/onboarding/check-group-availability`,
      JSON.stringify({ zipCode: zipToCheck }),
      { 
        headers: { 'Content-Type': 'application/json' }, 
        tags: { type: 'contractor_api' },
        timeout: '15s',
      }
    );
  });

  // Contractor think time between iterations (3-6 seconds)
  sleep(Math.random() * 3 + 3);
}
