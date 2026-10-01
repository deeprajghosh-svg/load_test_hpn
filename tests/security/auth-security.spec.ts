import { test, expect } from '../../fixtures/base.fixture';
import { ApiSecurityHelper } from '../../helpers/api-security.helper';
import vettingData from '../../data/vetting-data.json';

test.describe('API Security Suite: Authentication & Session Security (OWASP API2)', () => {
  const securityHelper = new ApiSecurityHelper();
  const BASE_URL = securityHelper.baseUrl;

  const protectedEndpoints = [
    { method: 'GET', path: '/v1/admin/users', desc: 'Admin User List' },
    { method: 'GET', path: '/v1/admin/sda', desc: 'Admin SDA List' },
    { method: 'GET', path: '/v1/admin/groups', desc: 'Admin Group List' },
    { method: 'POST', path: '/v1/admin/trades', desc: 'Admin Create Trade' },
    { method: 'GET', path: '/v1/admin/audit-logs', desc: 'Admin Audit Logs' },
    { method: 'GET', path: '/v1/admin/financials/stats', desc: 'Admin Financial Stats' },
    { method: 'GET', path: '/v1/company/profile/contractor-member-details', desc: 'Contractor Profile Details' },
    { method: 'GET', path: '/v1/company/lead/list', desc: 'Company Lead List' },
    { method: 'GET', path: '/v1/payment/cards', desc: 'Payment Cards' },
    { method: 'GET', path: '/v1/payment/wallet', desc: 'Contractor Wallet Details' },
    { method: 'GET', path: '/v1/notifications', desc: 'User Notifications' },
  ];

  test('SEC-AUTH-01: Protected endpoints must strictly reject unauthenticated requests (Missing Authorization Header)', async ({ request }) => {
    for (const ep of protectedEndpoints) {
      const res = await request.fetch(`${BASE_URL}${ep.path}`, {
        method: ep.method,
      });

      const status = res.status();
      const body = await res.text();

      if (status !== 401 && status !== 403) {
        ApiSecurityHelper.recordFinding({
          id: `SEC-AUTH-01-${ep.path}`,
          category: 'Broken Authentication',
          severity: 'CRITICAL',
          endpoint: ep.path,
          method: ep.method,
          description: `Protected endpoint ${ep.path} allowed unauthenticated access with status ${status}`,
          expected: 'HTTP 401 Unauthorized or HTTP 403 Forbidden',
          actual: `HTTP ${status}`,
          status: 'FAILED',
          remediation: 'Attach JWT authentication guard (e.g. JwtAuthGuard) to all private endpoints.',
        });
      }

      expect([401, 403], `Endpoint ${ep.method} ${ep.path} (${ep.desc}) must reject unauthenticated requests with 401/403`).toContain(status);
    }
  });

  test('SEC-AUTH-02: Protected endpoints must reject malformed & invalid JWT Bearer tokens', async ({ request }) => {
    const malformedTokens = [
      'Bearer invalid_token_string',
      'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.tampered_signature',
      'Bearer 12345',
      'Basic YWRtaW46cGFzc3dvcmQ=',
      '',
    ];

    for (const token of malformedTokens) {
      const res = await request.get(`${BASE_URL}/v1/company/profile/contractor-member-details`, {
        headers: { Authorization: token },
      });

      const status = res.status();
      expect([401, 403], `Malformed token "${token.slice(0, 20)}..." must be rejected`).toContain(status);
    }
  });

  test('SEC-AUTH-03: Authenticated Public Endpoints permit unauthenticated requests', async ({ request }) => {
    const publicEndpoints = [
      { method: 'GET', path: '/v1/health/live' },
      { method: 'GET', path: '/v1/health/ready' },
      { method: 'POST', path: '/v1/company/onboarding/check-group-availability', body: { zipCode: '03282' } },
      { method: 'POST', path: '/v1/company/onboarding/company-info-find-group', body: { zipCode: '03282', primaryTrade: 'Cabinet Refacing' } },
    ];

    for (const ep of publicEndpoints) {
      const res = await request.fetch(`${BASE_URL}${ep.path}`, {
        method: ep.method,
        data: ep.body,
        headers: { 'Content-Type': 'application/json' },
      });

      const status = res.status();
      expect([200, 201, 400, 404, 503], `Public endpoint ${ep.method} ${ep.path} should not return 401/403`).toContain(status);
    }
  });

  test('SEC-AUTH-04: OTP Verification rejects incorrect / expired OTPs safely', async ({ request }) => {
    const invalidOtpRes = await request.post(`${BASE_URL}/v1/auth/verify-otp`, {
      data: {
        email: 'test_security_nonexistent@yopmail.com',
        otp: '000000',
      },
      headers: { 'Content-Type': 'application/json' },
    });

    const status = invalidOtpRes.status();
    const body = await invalidOtpRes.text();

    expect([400, 401, 404], `Invalid OTP verification must fail with 400/401/404`).toContain(status);
    securityHelper.assertNoInformationLeakage(body, '/v1/auth/verify-otp', 'POST');
  });

  test('SEC-AUTH-05: Login endpoint handles non-existent credentials gracefully without database exception leaks', async ({ request }) => {
    const badLoginRes = await request.post(`${BASE_URL}/v1/auth/login`, {
      data: {
        email: 'attacker_sqli_\'OR\'1\'=\'1@yopmail.com',
        password: 'WrongPassword!123',
      },
      headers: { 'Content-Type': 'application/json' },
    });

    const status = badLoginRes.status();
    const body = await badLoginRes.text();

    expect([400, 401, 404], `Bad login must return 400/401/404`).toContain(status);
    securityHelper.assertNoInformationLeakage(body, '/v1/auth/login', 'POST');
  });
});
