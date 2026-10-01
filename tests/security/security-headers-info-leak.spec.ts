import { test, expect } from '../../fixtures/base.fixture';
import { ApiSecurityHelper } from '../../helpers/api-security.helper';

test.describe('API Security Suite: Security Headers & Information Disclosure (OWASP API7 / API8)', () => {
  const securityHelper = new ApiSecurityHelper();
  const BASE_URL = securityHelper.baseUrl;

  test('SEC-HDR-01: Audit Security Response Headers (HSTS, Content-Type-Options, Frame-Options)', async ({ request }) => {
    const res = await request.get(`${BASE_URL}/v1/health/live`);
    const headers = res.headers();

    console.log('\n🛡️ Captured Response Headers:');
    Object.entries(headers).forEach(([k, v]) => console.log(`  ${k}: ${v}`));

    // Audit HSTS
    if (!headers['strict-transport-security']) {
      ApiSecurityHelper.recordFinding({
        id: 'SEC-HDR-HSTS',
        category: 'Security Misconfiguration / Info Leak',
        severity: 'LOW',
        endpoint: '/v1/health/live',
        method: 'GET',
        description: 'Response is missing Strict-Transport-Security (HSTS) header',
        expected: 'Strict-Transport-Security: max-age=31536000; includeSubDomains',
        actual: 'Header not present',
        status: 'FAILED',
        remediation: 'Configure helmet middleware or reverse proxy (Azure Front Door) to inject HSTS headers.',
      });
    }

    // Audit X-Content-Type-Options
    if (headers['x-content-type-options'] !== 'nosniff') {
      ApiSecurityHelper.recordFinding({
        id: 'SEC-HDR-NOSNIFF',
        category: 'Security Misconfiguration / Info Leak',
        severity: 'LOW',
        endpoint: '/v1/health/live',
        method: 'GET',
        description: 'Response is missing X-Content-Type-Options: nosniff header',
        expected: 'X-Content-Type-Options: nosniff',
        actual: headers['x-content-type-options'] || 'Header not present',
        status: 'FAILED',
        remediation: 'Add X-Content-Type-Options: nosniff header to prevent MIME-sniffing attacks.',
      });
    }

    // Check that server responded
    expect([200, 503]).toContain(res.status());
  });

  test('SEC-HDR-02: Health Check Endpoints must not leak internal passwords, credentials, or connection strings', async ({ request }) => {
    const liveRes = await request.get(`${BASE_URL}/v1/health/live`);
    const readyRes = await request.get(`${BASE_URL}/v1/health/ready`);

    const liveBody = await liveRes.text();
    const readyBody = await readyRes.text();

    const sensitivePatterns = [
      /password\s*[:=]\s*["']?[^"'\s,]+/i,
      /secret\s*[:=]\s*["']?[^"'\s,]+/i,
      /postgres:\/\/.*:.+@/i,
      /mysql:\/\/.*:.+@/i,
      /mongodb(\+srv)?:\/\/.*:.+@/i,
      /redis:\/\/.*:.+@/i,
      /jwt_secret/i,
    ];

    for (const pattern of sensitivePatterns) {
      expect(liveBody, 'Health live check must not contain raw credentials').not.toMatch(pattern);
      expect(readyBody, 'Health ready check must not contain raw credentials').not.toMatch(pattern);
    }
  });

  test('SEC-HDR-03: CORS Configuration does not expose wildcard Allow-Origin with Allow-Credentials', async ({ request }) => {
    const res = await request.fetch(`${BASE_URL}/v1/health/live`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://attacker.evil.com',
        'Access-Control-Request-Method': 'POST',
      },
    });

    const headers = res.headers();
    const allowOrigin = headers['access-control-allow-origin'];
    const allowCreds = headers['access-control-allow-credentials'];

    if (allowOrigin === '*' && allowCreds === 'true') {
      ApiSecurityHelper.recordFinding({
        id: 'SEC-CORS-WILDCARD-CREDS',
        category: 'Security Misconfiguration / Info Leak',
        severity: 'HIGH',
        endpoint: '/v1/health/live',
        method: 'OPTIONS',
        description: 'Insecure CORS: Wildcard Access-Control-Allow-Origin with Access-Control-Allow-Credentials: true',
        expected: 'Specific allowed origin or no allow-credentials with wildcard',
        actual: `Origin: ${allowOrigin}, Credentials: ${allowCreds}`,
        status: 'FAILED',
        remediation: 'Restrict CORS allowed origins to trusted domain list.',
      });
    }

    expect(allowOrigin === '*' && allowCreds === 'true').toBeFalsy();
  });
});
