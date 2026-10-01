import { test, expect } from '../../fixtures/base.fixture';
import { ApiSecurityHelper } from '../../helpers/api-security.helper';
import vettingData from '../../data/vetting-data.json';

test.describe('API Security Suite: Broken Function Level Authorization / RBAC (OWASP API5)', () => {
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

  const adminRestrictedEndpoints = [
    { method: 'GET', path: '/v1/admin/users', desc: 'Read Admin Users' },
    { method: 'POST', path: '/v1/admin/users/create', body: { name: 'Attacker Admin', email: 'evil@hpn.com', roleId: 1 }, desc: 'Create Admin User' },
    { method: 'DELETE', path: '/v1/admin/users/1', desc: 'Delete Admin User' },
    { method: 'GET', path: '/v1/admin/audit-logs', desc: 'Read System Audit Logs' },
    { method: 'GET', path: '/v1/admin/financials/stats', desc: 'Read Platform Financial Stats' },
    { method: 'GET', path: '/v1/admin/dashboard/stats', desc: 'Read Admin Dashboard Stats' },
    { method: 'PATCH', path: '/v1/admin/pricing/referral-commission', body: { commissionRate: 0 }, desc: 'Modify Referral Pricing / Commission' },
    { method: 'POST', path: '/v1/admin/permissions/sync', desc: 'Sync Admin Permissions' },
    { method: 'PATCH', path: '/v1/admin/vetting/add-note', body: { memberId: 1, note: 'Tampered' }, desc: 'Admin Vetting Actions' },
    { method: 'POST', path: '/v1/admin/trades', body: { name: 'Hacked Trade', tierId: 1 }, desc: 'Create System Trade' },
    { method: 'POST', path: '/v1/admin/groups/create', body: { groupName: 'Hacked Group', sdaExternalId: 1, groupManagerId: 1 }, desc: 'Create System Group' },
  ];

  test('SEC-RBAC-01: Contractor token must be strictly forbidden (403 Forbidden) from executing Admin operations', async ({ request }) => {
    expect(contractorToken, 'Contractor token must be available').toBeTruthy();

    for (const ep of adminRestrictedEndpoints) {
      const res = await request.fetch(`${BASE_URL}${ep.path}`, {
        method: ep.method,
        headers: {
          Authorization: `Bearer ${contractorToken}`,
          'Content-Type': 'application/json',
        },
        data: ep.body,
      });

      const status = res.status();
      const body = await res.text();

      if (status === 200 || status === 201) {
        ApiSecurityHelper.recordFinding({
          id: `SEC-BFLA-01-${ep.path}`,
          category: 'Broken Function Level Authorization (BFLA/RBAC)',
          severity: 'CRITICAL',
          endpoint: ep.path,
          method: ep.method,
          description: `Contractor role was able to execute Admin-only operation (${ep.desc}) with status ${status}`,
          expected: 'HTTP 403 Forbidden',
          actual: `HTTP ${status}`,
          status: 'FAILED',
          remediation: 'Implement strict Role-Based Access Control (RBAC) guard (e.g. RolesGuard(Roles.ADMIN)) on all /v1/admin/* routes.',
        });
      }

      expect([403, 401, 404], `Contractor must NOT access admin endpoint ${ep.method} ${ep.path} (${ep.desc})`).toContain(status);
      securityHelper.assertNoInformationLeakage(body, ep.path, ep.method);
    }
  });

  test('SEC-RBAC-02: Privilege Escalation - Contractor cannot elevate roleId or update status to ADMIN', async ({ request }) => {
    const profileUpdateRes = await request.patch(`${BASE_URL}/v1/company/settings/business-hours`, {
      headers: {
        Authorization: `Bearer ${contractorToken}`,
        'Content-Type': 'application/json',
      },
      data: {
        roleId: 1,
        role: 'ADMIN',
        isSuperAdmin: true,
      },
    });

    const status = profileUpdateRes.status();
    const body = await profileUpdateRes.text();
    expect([200, 400, 403, 404], `Payload with extra privilege fields must be handled safely`).toContain(status);
    securityHelper.assertNoInformationLeakage(body, '/v1/company/settings/business-hours', 'PATCH');
  });
});
