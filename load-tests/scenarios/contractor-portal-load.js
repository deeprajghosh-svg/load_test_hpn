import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { CONFIG } from '../config.js';
import { getContractorForVU, loginContractor, CONTRACTOR_ACCOUNTS } from '../utils/contractors.js';

export const options = {
  stages: [
    { duration: '30s', target: 25 },  // Ramp-up to 25 contractors
    { duration: '1m', target: 50 },   // Ramp-up to 50 contractors
    { duration: '1m', target: 100 },  // Scale up to 100 concurrent contractors
    { duration: '2m', target: 100 },  // Sustained peak load of 100 contractors
    { duration: '30s', target: 0 },   // Graceful ramp-down
  ],
  thresholds: {
    'http_req_duration{type:contractor_auth}': ['p(95)<3500'],
    'http_req_duration{type:contractor_api}': ['p(95)<2500'],
    http_req_failed: ['rate<0.05'], // Max 5% errors
  },
};

export default function () {
  // Select a distinct real contractor for this VU from JSON data
  const contractor = getContractorForVU(__VU, __ITER);
  const authHeaders = { 'Content-Type': 'application/json' };

  group(`Contractor Flow: ${contractor.email}`, function () {
    // 1. Authenticate Contractor
    const authResult = loginContractor(contractor);

    if (authResult.token) {
      authHeaders['Authorization'] = `Bearer ${authResult.token}`;

      // 2. Load Contractor Member Details & Profile
      const profileRes = http.get(
        `${CONFIG.BASE_URL}/v1/company/profile/contractor-member-details`,
        { headers: authHeaders, tags: { type: 'contractor_api' } }
      );
      check(profileRes, {
        'Profile details responded 200': (r) => r.status === 200,
        'Profile latency < 2s': (r) => r.timings.duration < 2000,
      });

      // 3. Browse Lead Inbox / Lead List
      const leadsRes = http.get(
        `${CONFIG.BASE_URL}/v1/company/lead/list`,
        { headers: authHeaders, tags: { type: 'contractor_api' } }
      );
      check(leadsRes, {
        'Leads list responded 200': (r) => r.status === 200,
        'Leads list latency < 2.5s': (r) => r.timings.duration < 2500,
      });

      // 4. Retrieve Contractor Notifications
      const notifRes = http.get(
        `${CONFIG.BASE_URL}/v1/notifications`,
        { headers: authHeaders, tags: { type: 'contractor_api' } }
      );
      check(notifRes, {
        'Notifications responded 200': (r) => r.status === 200,
      });

      // 5. Check Business Hours Settings
      const hoursRes = http.get(
        `${CONFIG.BASE_URL}/v1/company/settings/business-hours`,
        { headers: authHeaders, tags: { type: 'contractor_api' } }
      );
      check(hoursRes, {
        'Business hours responded 200': (r) => r.status === 200,
      });

      // 6. Payment Cards & Wallet Check
      const paymentRes = http.get(
        `${CONFIG.BASE_URL}/v1/payment/cards`,
        { headers: authHeaders, tags: { type: 'contractor_api' } }
      );
      check(paymentRes, {
        'Payment cards responded 200': (r) => r.status === 200,
      });
    }

    // 7. Check Zip Code Availability (Discovery)
    const zipToCheck = contractor.pincode || '04097';
    const availRes = http.post(
      `${CONFIG.BASE_URL}/v1/company/onboarding/check-group-availability`,
      JSON.stringify({ zipCode: zipToCheck }),
      { headers: { 'Content-Type': 'application/json' }, tags: { type: 'contractor_api' } }
    );
    check(availRes, {
      'Check group availability responded 200/201': (r) => r.status === 200 || r.status === 201,
    });
  });

  // Realistic contractor think time between actions (1-3 seconds)
  sleep(Math.random() * 2 + 1);
}
