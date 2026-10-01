import { test, expect } from '../../fixtures/base.fixture';
import { ApiSecurityHelper } from '../../helpers/api-security.helper';
import vettingData from '../../data/vetting-data.json';

test.describe('API Security Suite: Injection, XSS & Input Sanitization (OWASP API10)', () => {
  const securityHelper = new ApiSecurityHelper();
  const BASE_URL = securityHelper.baseUrl;
  let contractorToken = '';

  test.beforeAll(async ({ request }) => {
    const accounts = securityHelper.loadContractorAccounts();
    const targetAccount = accounts[0] || { email: 'test_1788156151660@yopmail.com' };
    const auth = await securityHelper.loginAndGetToken(
      request,
      targetAccount.email,
      vettingData.vettingPassword || 'Test@1234',
      vettingData.otp || '733702'
    );
    contractorToken = auth.token;
  });

  const sqliPayloads = [
    "' OR '1'='1",
    "1; DROP TABLE users;--",
    "' UNION SELECT NULL, NULL, NULL--",
    "1' ORDER BY 1--+",
    "{\"$$gt\": \"\"}",
  ];

  const xssPayloads = [
    "<script>alert('XSS')</script>",
    "\" autofocus onfocus=alert(1)>",
    "<img src=x onerror=alert('XSS')>",
    "javascript:/*--></title></style></textarea></script></xmp><svg/onload='+/'/+/onmouseover=1/+/[*/[]/+alert(1)//'>",
  ];

  test('SEC-INJ-01: SQL/NoSQL Injection Resistance across Query Parameters', async ({ request }) => {
    for (const payload of sqliPayloads) {
      const res = await request.get(`${BASE_URL}/v1/company/lead/list`, {
        headers: {
          Authorization: `Bearer ${contractorToken}`,
        },
        params: {
          search: payload,
          status: payload,
          page: 1,
          limit: 10,
        },
      });

      const status = res.status();
      const body = await res.text();

      // Expect safe handling: 200 with empty list, or 400 Bad Request — NOT 500 unhandled database crash
      if (status === 500) {
        ApiSecurityHelper.recordFinding({
          id: `SEC-INJ-01-SQLI`,
          category: 'Injection & Input Validation',
          severity: 'HIGH',
          endpoint: '/v1/company/lead/list',
          method: 'GET',
          description: `API produced HTTP 500 internal server error when queried with SQL injection payload: ${payload}`,
          expected: 'HTTP 400 Bad Request or HTTP 200 OK with sanitized query result',
          actual: `HTTP 500: ${body.slice(0, 200)}`,
          status: 'FAILED',
          remediation: 'Use parameterized queries / ORM query builders and validate input schemas using validation pipes (e.g. class-validator).',
        });
      }

      expect([200, 400, 403, 422], `SQLi query payload "${payload}" must be handled safely`).toContain(status);
      securityHelper.assertNoInformationLeakage(body, '/v1/company/lead/list', 'GET');
    }
  });

  test('SEC-INJ-02: Stored/Reflected XSS Input Resilience in JSON Payloads', async ({ request }) => {
    for (const xss of xssPayloads) {
      const res = await request.patch(`${BASE_URL}/v1/company/settings/business-hours`, {
        headers: {
          Authorization: `Bearer ${contractorToken}`,
          'Content-Type': 'application/json',
        },
        data: {
          customNote: xss,
          timezone: xss,
        },
      });

      const status = res.status();
      const body = await res.text();

      expect([200, 400, 422, 404], `XSS payload must be handled safely by backend validation`).toContain(status);
      securityHelper.assertNoInformationLeakage(body, '/v1/company/settings/business-hours', 'PATCH');
    }
  });

  test('SEC-INJ-03: Integer Overflow & Path Parameter Type Confusion', async ({ request }) => {
    const malformedIds = [
      '999999999999999999999999999999999999',
      '-1',
      'abc',
      '0',
      '1.5',
      'NaN',
      'null',
      'undefined',
    ];

    for (const badId of malformedIds) {
      const res = await request.get(`${BASE_URL}/v1/company/${badId}`, {
        headers: {
          Authorization: `Bearer ${contractorToken}`,
        },
      });

      const status = res.status();
      const body = await res.text();

      // Must be 400, 404, or 403 — NOT 500 Unhandled Exception
      expect([400, 404, 403, 422], `Malformed parameter "${badId}" must return 400/404/403`).toContain(status);
      securityHelper.assertNoInformationLeakage(body, `/v1/company/${badId}`, 'GET');
    }
  });
});
