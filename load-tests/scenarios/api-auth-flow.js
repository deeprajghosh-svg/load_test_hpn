import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { CONFIG } from '../config.js';

export const options = {
  stages: [
    { duration: '20s', target: 5 },   // Ramp up to 5 users
    { duration: '40s', target: 10 },  // Ramp to 10 concurrent active users
    { duration: '15s', target: 0 },   // Ramp down
  ],
  thresholds: {
    'http_req_duration{type:auth}': ['p(95)<3000'],
    'http_req_duration{type:api}': ['p(95)<2000'],
    http_req_failed: ['rate<0.05'],
  },
};

export default function () {
  const headers = { 'Content-Type': 'application/json' };
  let authToken = '';

  group('01. Authentication & OTP Flow', function () {
    // 1. Login
    const loginPayload = JSON.stringify({
      email: CONFIG.TEST_EMAIL,
      password: CONFIG.TEST_PASSWORD,
    });

    const loginRes = http.post(`${CONFIG.BASE_URL}/v1/auth/login`, loginPayload, {
      headers,
      tags: { type: 'auth' },
    });

    check(loginRes, {
      'Login status is 200 or 201': (r) => r.status === 200 || r.status === 201,
    });

    // 2. Verify OTP
    const otpPayload = JSON.stringify({
      email: CONFIG.TEST_EMAIL,
      otp: CONFIG.TEST_OTP,
    });

    const verifyRes = http.post(`${CONFIG.BASE_URL}/v1/auth/verify-otp`, otpPayload, {
      headers,
      tags: { type: 'auth' },
    });

    const otpPassed = check(verifyRes, {
      'Verify OTP status is 200 or 201': (r) => r.status === 200 || r.status === 201,
    });

    if (otpPassed) {
      try {
        const body = verifyRes.json();
        const data = body.data || body;
        authToken = data.accessToken || data.token || body.accessToken || '';
      } catch (e) {
        // failed parsing json
      }
    }
  });

  // Authenticated Portal Requests (if token obtained)
  if (authToken) {
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    };

    group('02. Authenticated Dashboard & Data Operations', function () {
      // 1. Contractor / Admin Details
      const detailsRes = http.get(`${CONFIG.BASE_URL}/v1/company/profile/contractor-member-details`, {
        headers: authHeaders,
        tags: { type: 'api' },
      });
      check(detailsRes, {
        'Profile details returned 200 or 403 (role-based)': (r) => r.status === 200 || r.status === 403,
      });

      // 2. Notifications
      const notifRes = http.get(`${CONFIG.BASE_URL}/v1/notifications`, {
        headers: authHeaders,
        tags: { type: 'api' },
      });
      check(notifRes, {
        'Notifications status is 200': (r) => r.status === 200,
      });

      // 3. Admin dashboard stats (if admin role)
      const adminStatsRes = http.get(`${CONFIG.BASE_URL}/v1/admin/dashboard/stats`, {
        headers: authHeaders,
        tags: { type: 'api' },
      });
      check(adminStatsRes, {
        'Admin stats responded': (r) => r.status === 200 || r.status === 403,
      });
    });
  }

  sleep(1);
}
