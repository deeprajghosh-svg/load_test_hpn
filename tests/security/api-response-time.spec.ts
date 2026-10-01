import { test, expect } from '../../fixtures/base.fixture';
import { ApiSecurityHelper } from '../../helpers/api-security.helper';
import adminData from '../../data/admin-data.json';
import vettingData from '../../data/vetting-data.json';

interface BenchmarkResult {
  endpoint: string;
  method: string;
  category: string;
  responseTimeMs: number;
  slaLimitMs: number;
  status: number;
  passedSla: boolean;
}

test.describe('API Response Time & Latency Benchmark Suite (Swagger / OpenAPI Endpoints)', () => {
  const securityHelper = new ApiSecurityHelper();
  const BASE_URL = securityHelper.baseUrl;

  let contractorToken = '';
  let adminToken = '';
  const benchmarkResults: BenchmarkResult[] = [];

  test.beforeAll(async ({ request }) => {
    // 1. Authenticate Contractor
    const accounts = securityHelper.loadContractorAccounts();
    const targetContractor = accounts[0] || { email: 'test_1788156151660@yopmail.com' };
    try {
      const contractorAuth = await securityHelper.loginAndGetToken(
        request,
        targetContractor.email,
        vettingData.vettingPassword || 'Test@1234',
        vettingData.otp || '733702'
      );
      contractorToken = contractorAuth.token;
    } catch (e) {
      console.warn('Contractor login fallback for latency tests');
    }

    // 2. Authenticate Admin
    try {
      const adminAuth = await securityHelper.loginAndGetToken(
        request,
        adminData.adminEmail || 'hpnadmin@yopmail.com',
        adminData.adminPassword || 'Test@1234',
        adminData.otp || '733702'
      );
      adminToken = adminAuth.token;
    } catch (e) {
      console.warn('Admin login fallback for latency tests');
    }
  });

  async function measureLatency(
    request: any,
    options: {
      category: string;
      method: string;
      path: string;
      token?: string;
      data?: any;
      slaLimitMs: number;
    }
  ): Promise<number> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`;
    }

    const start = performance.now();
    const res = await request.fetch(`${BASE_URL}${options.path}`, {
      method: options.method,
      headers,
      data: options.data,
    });
    const duration = Math.round(performance.now() - start);
    const status = res.status();

    const passedSla = duration <= options.slaLimitMs;
    benchmarkResults.push({
      category: options.category,
      endpoint: options.path,
      method: options.method,
      responseTimeMs: duration,
      slaLimitMs: options.slaLimitMs,
      status,
      passedSla,
    });

    console.log(
      `  ⏱️ [${options.method}] ${options.path.padEnd(45)} → ${duration.toString().padStart(4)}ms (SLA: <${options.slaLimitMs}ms) [HTTP ${status}] ${passedSla ? '✅' : '⚠️'}`
    );

    return duration;
  }

  test('PERF-01: Public & Core Spec Endpoints Latency', async ({ request }) => {
    console.log('\n--- 🌐 Public & Swagger Spec Latency Benchmarks ---');

    // 1. Swagger OpenAPI JSON Specification delivery
    const swaggerTime = await measureLatency(request, {
      category: 'Public / Spec',
      method: 'GET',
      path: '/docs-json',
      slaLimitMs: 3000,
    });
    expect(swaggerTime, 'Swagger /docs-json must respond within SLA limit').toBeLessThanOrEqual(3000);

    // 2. Health Live
    const healthLiveTime = await measureLatency(request, {
      category: 'Public / Spec',
      method: 'GET',
      path: '/v1/health/live',
      slaLimitMs: 1500,
    });
    expect(healthLiveTime, '/v1/health/live must respond within SLA limit').toBeLessThanOrEqual(1500);

    // 3. Health Ready
    const healthReadyTime = await measureLatency(request, {
      category: 'Public / Spec',
      method: 'GET',
      path: '/v1/health/ready',
      slaLimitMs: 1500,
    });
    expect(healthReadyTime, '/v1/health/ready must respond within SLA limit').toBeLessThanOrEqual(1500);
  });

  test('PERF-02: Public Onboarding & Reference Discovery Endpoints Latency', async ({ request }) => {
    console.log('\n--- 🔍 Public Onboarding & Discovery Latency Benchmarks ---');

    // Group availability check
    const groupAvailTime = await measureLatency(request, {
      category: 'Onboarding Discovery',
      method: 'POST',
      path: '/v1/company/onboarding/check-group-availability',
      data: { zipCode: '03282' },
      slaLimitMs: 2000,
    });
    expect(groupAvailTime, 'check-group-availability SLA').toBeLessThanOrEqual(2000);

    // Group lookup
    const groupLookupTime = await measureLatency(request, {
      category: 'Onboarding Discovery',
      method: 'POST',
      path: '/v1/company/onboarding/company-info-find-group',
      data: { zipCode: '03282', primaryTrade: 'Cabinet Refacing' },
      slaLimitMs: 2500,
    });
    expect(groupLookupTime, 'company-info-find-group SLA').toBeLessThanOrEqual(2500);

    // Common trades & tiers
    await measureLatency(request, {
      category: 'Common Reference Data',
      method: 'GET',
      path: '/v1/common/trades',
      slaLimitMs: 2000,
    });

    await measureLatency(request, {
      category: 'Common Reference Data',
      method: 'GET',
      path: '/v1/common/tiers',
      slaLimitMs: 1500,
    });
  });

  test('PERF-03: Contractor Authenticated Endpoints Latency', async ({ request }) => {
    if (!contractorToken) test.skip();
    console.log('\n--- 🏢 Contractor Authenticated Latency Benchmarks ---');

    // Member profile details
    const profileTime = await measureLatency(request, {
      category: 'Contractor Portal',
      method: 'GET',
      path: '/v1/company/profile/contractor-member-details',
      token: contractorToken,
      slaLimitMs: 2000,
    });
    expect(profileTime, 'contractor-member-details SLA').toBeLessThanOrEqual(2000);

    // Lead list
    const leadListTime = await measureLatency(request, {
      category: 'Contractor Portal',
      method: 'GET',
      path: '/v1/company/lead/list',
      token: contractorToken,
      slaLimitMs: 2500,
    });
    expect(leadListTime, 'lead/list SLA').toBeLessThanOrEqual(2500);

    // Settings business hours
    await measureLatency(request, {
      category: 'Contractor Portal',
      method: 'GET',
      path: '/v1/company/settings/business-hours',
      token: contractorToken,
      slaLimitMs: 1500,
    });

    // Notifications
    await measureLatency(request, {
      category: 'Contractor Portal',
      method: 'GET',
      path: '/v1/notifications',
      token: contractorToken,
      slaLimitMs: 1500,
    });

    // Payment Cards
    await measureLatency(request, {
      category: 'Contractor Portal',
      method: 'GET',
      path: '/v1/payment/cards',
      token: contractorToken,
      slaLimitMs: 2000,
    });
  });

  test('PERF-04: Admin Authenticated Aggregate & Analytics Endpoints Latency', async ({ request }) => {
    if (!adminToken) test.skip();
    console.log('\n--- 🛡️ Admin Dashboard & Analytics Latency Benchmarks ---');

    // Admin Trades
    await measureLatency(request, {
      category: 'Admin Portal',
      method: 'GET',
      path: '/v1/admin/trades',
      token: adminToken,
      slaLimitMs: 2000,
    });

    // Admin Dashboard Stats
    const dashboardStatsTime = await measureLatency(request, {
      category: 'Admin Portal',
      method: 'GET',
      path: '/v1/admin/dashboard/stats',
      token: adminToken,
      slaLimitMs: 3000,
    });
    expect(dashboardStatsTime, 'admin/dashboard/stats SLA').toBeLessThanOrEqual(3000);

    // Admin Financial Stats
    const financialStatsTime = await measureLatency(request, {
      category: 'Admin Portal',
      method: 'GET',
      path: '/v1/admin/financials/stats',
      token: adminToken,
      slaLimitMs: 3000,
    });
    expect(financialStatsTime, 'admin/financials/stats SLA').toBeLessThanOrEqual(3000);

    // Admin Audit Logs
    await measureLatency(request, {
      category: 'Admin Portal',
      method: 'GET',
      path: '/v1/admin/audit-logs',
      token: adminToken,
      slaLimitMs: 2500,
    });
  });

  test.afterAll(async () => {
    if (benchmarkResults.length === 0) return;

    console.log('\n========================================================================================');
    console.log('📊 SWAGGER / OPENAPI RESPONSE TIME BENCHMARK SUMMARY TABLE');
    console.log('========================================================================================');
    console.log(
      'Method'.padEnd(8) +
      'Endpoint'.padEnd(50) +
      'Response Time'.padEnd(16) +
      'SLA Target'.padEnd(14) +
      'Status'
    );
    console.log('-'.repeat(96));

    let totalTime = 0;
    let passedCount = 0;

    for (const b of benchmarkResults) {
      totalTime += b.responseTimeMs;
      if (b.passedSla) passedCount++;

      const methodStr = b.method.padEnd(8);
      const epStr = b.endpoint.padEnd(50);
      const timeStr = `${b.responseTimeMs} ms`.padEnd(16);
      const slaStr = `< ${b.slaLimitMs} ms`.padEnd(14);
      const statusStr = b.passedSla ? '🟢 PASSED' : '🔴 SLA BREACH';

      console.log(`${methodStr}${epStr}${timeStr}${slaStr}${statusStr}`);
    }

    const avgTime = Math.round(totalTime / benchmarkResults.length);
    console.log('-'.repeat(96));
    console.log(`📈 Total Endpoints Measured: ${benchmarkResults.length} | Average Latency: ${avgTime}ms | SLA Pass Rate: ${Math.round((passedCount / benchmarkResults.length) * 100)}%`);
    console.log('========================================================================================\n');
  });
});
