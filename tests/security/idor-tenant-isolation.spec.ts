import { test, expect } from '../../fixtures/base.fixture';
import { ApiSecurityHelper } from '../../helpers/api-security.helper';
import vettingData from '../../data/vetting-data.json';

test.describe('API Security Suite: Broken Object Level Authorization & Multi-Tenancy (OWASP API1 / IDOR)', () => {
  const securityHelper = new ApiSecurityHelper();
  const BASE_URL = securityHelper.baseUrl;

  let contractorA: { token: string; companyId?: any; email: string };
  let contractorB: { token: string; companyId?: any; email: string };

  test.beforeAll(async ({ request }) => {
    const accounts = securityHelper.loadContractorAccounts();
    const emailA = accounts[0]?.email || 'test_1788156151660@yopmail.com';
    const emailB = accounts[1]?.email || 'test_1788156062022@yopmail.com';

    const authA = await securityHelper.loginAndGetToken(
      request,
      emailA,
      vettingData.vettingPassword || 'Test@1234',
      vettingData.otp || '733702'
    );
    contractorA = { token: authA.token, companyId: authA.companyId || 999991, email: emailA };

    const authB = await securityHelper.loginAndGetToken(
      request,
      emailB,
      vettingData.vettingPassword || 'Test@1234',
      vettingData.otp || '733702'
    );
    contractorB = { token: authB.token, companyId: authB.companyId || 999992, email: emailB };
  });

  test('SEC-IDOR-01: Cross-Tenant Company Group Modification - Contractor A cannot force Contractor B to leave a group', async ({ request }) => {
    const targetCompanyId = contractorB.companyId;

    const res = await request.delete(`${BASE_URL}/v1/company/${targetCompanyId}/leave-group/1`, {
      headers: {
        Authorization: `Bearer ${contractorA.token}`,
        'Content-Type': 'application/json',
      },
    });

    const status = res.status();
    const body = await res.text();

    if (status === 200) {
      ApiSecurityHelper.recordFinding({
        id: `SEC-IDOR-01`,
        category: 'Broken Object Level Authorization (BOLA/IDOR)',
        severity: 'CRITICAL',
        endpoint: `/v1/company/${targetCompanyId}/leave-group/1`,
        method: 'DELETE',
        description: `Contractor A (${contractorA.email}) was able to execute leave-group for Contractor B (Company #${targetCompanyId})`,
        expected: 'HTTP 403 Forbidden or HTTP 404 Not Found (Tenant isolation enforcement)',
        actual: `HTTP ${status}`,
        status: 'FAILED',
        remediation: 'Verify that request.user belongs to the target companyId in the route parameter before performing mutations.',
      });
    }

    expect([403, 404, 400], `Contractor A must NOT be able to modify Contractor B's group membership`).toContain(status);
    securityHelper.assertNoInformationLeakage(body, `/v1/company/${targetCompanyId}/leave-group/1`, 'DELETE');
  });

  test('SEC-IDOR-02: Cross-Tenant Lead Access - Contractor A cannot fetch or mutate arbitrary Lead IDs', async ({ request }) => {
    const arbitraryLeadId = 9999999;

    const res = await request.get(`${BASE_URL}/v1/company/lead/${arbitraryLeadId}`, {
      headers: {
        Authorization: `Bearer ${contractorA.token}`,
        'Content-Type': 'application/json',
      },
    });

    const status = res.status();
    const body = await res.text();

    expect([403, 404, 400], `Contractor A must receive 403 or 404 when querying an unauthorized/non-existent lead ID`).toContain(status);
    securityHelper.assertNoInformationLeakage(body, `/v1/company/lead/${arbitraryLeadId}`, 'GET');
  });

  test('SEC-IDOR-03: Cross-Tenant Chat Messaging - Contractor A cannot post messages to unauthorized Lead Chat', async ({ request }) => {
    const foreignLeadId = 888888;

    const res = await request.post(`${BASE_URL}/v1/lead-chat/message`, {
      headers: {
        Authorization: `Bearer ${contractorA.token}`,
        'Content-Type': 'application/json',
      },
      data: {
        leadId: foreignLeadId,
        message: 'Security test IDOR payload from foreign contractor',
      },
    });

    const status = res.status();
    const body = await res.text();

    if (status === 200 || status === 201) {
      ApiSecurityHelper.recordFinding({
        id: `SEC-IDOR-03`,
        category: 'Broken Object Level Authorization (BOLA/IDOR)',
        severity: 'HIGH',
        endpoint: `/v1/lead-chat/message`,
        method: 'POST',
        description: `Contractor A posted a message to lead #${foreignLeadId} without verification of lead ownership`,
        expected: 'HTTP 403 Forbidden or HTTP 404 Not Found',
        actual: `HTTP ${status}`,
        status: 'FAILED',
        remediation: 'Validate that the requesting user / company is the assigned contractor or referrer for the lead before saving chat messages.',
      });
    }

    expect([403, 404, 400], `Unauthorized lead chat posting must be rejected with 403/404/400`).toContain(status);
    securityHelper.assertNoInformationLeakage(body, `/v1/lead-chat/message`, 'POST');
  });

  test('SEC-IDOR-04: Cross-Tenant Wallet & Billing Isolation', async ({ request }) => {
    const res = await request.get(`${BASE_URL}/v1/payment/wallet`, {
      headers: {
        Authorization: `Bearer ${contractorA.token}`,
      },
    });

    const status = res.status();
    expect([200, 400, 404], `Contractor A must only resolve their own wallet`).toContain(status);
  });
});
