import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

interface UserEndpointMetric {
  endpoint: string;
  method: string;
  status: number;
  durationMs: number;
}

interface UserPerformanceReport {
  userIndex: number;
  email: string;
  name: string;
  trade: string;
  endpoints: UserEndpointMetric[];
  avgDurationMs: number;
  totalDurationMs: number;
  maxDurationMs: number;
  minDurationMs: number;
  allPassed: boolean;
}

test.describe('10-User Concurrent API Response Time & Latency Benchmark Suite', () => {
  const BASE_URL = 'https://weavers-demo-f7d2avbwgffyashh.eastus2-01.azurewebsites.net';
  const PASSWORD = 'Test@1234';
  const OTP = '733702';
  const SLA_LIMIT_MS = 2000; // 2 seconds threshold

  test('Benchmark individual API response times for 10 users', async ({ request }) => {
    test.setTimeout(180000); // 3 minutes

    // 1. Gather 10 distinct contractor accounts from pincode and trades data
    const allAccounts: any[] = [];
    const filesToSearch = [
      path.resolve(process.cwd(), 'data/pincode-04097.json'),
      path.resolve(process.cwd(), 'data/trades.json'),
      path.resolve(process.cwd(), 'data/pincode-03282.json'),
      path.resolve(process.cwd(), 'data/pincode-10553.json'),
    ];

    for (const f of filesToSearch) {
      if (fs.existsSync(f)) {
        try {
          const raw = JSON.parse(fs.readFileSync(f, 'utf-8'));
          const accs = raw.registeredAccounts || [];
          for (const a of accs) {
            if (a.email && !allAccounts.some((x) => x.email === a.email)) {
              allAccounts.push(a);
            }
          }
        } catch (err) {
          // continue
        }
      }
    }

    const testUsers = allAccounts.slice(0, 10);
    if (testUsers.length < 10) {
      console.warn(`⚠️ Only found ${testUsers.length} saved accounts. Filling remaining slots with test emails.`);
      while (testUsers.length < 10) {
        testUsers.push({
          email: `t${Math.floor(1000 + Math.random() * 9000)}@yopmail.com`,
          fullName: `Simulated User ${testUsers.length + 1}`,
          trade: 'General',
        });
      }
    }

    console.log(`\n======================================================================`);
    console.log(`🚀 10-USER CONCURRENT API RESPONSE TIME BENCHMARK`);
    console.log(`🌐 Target Base URL: ${BASE_URL}`);
    console.log(`👥 Testing 10 Users Across Key Endpoints`);
    console.log(`======================================================================\n`);

    // Helper to measure a single API call with timing
    async function timedFetch(
      method: string,
      pathStr: string,
      token?: string,
      data?: any
    ): Promise<UserEndpointMetric> {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const start = performance.now();
      try {
        const res = await request.fetch(`${BASE_URL}${pathStr}`, {
          method,
          headers,
          data,
          timeout: 25000,
        });
        const durationMs = Math.round(performance.now() - start);
        return {
          endpoint: pathStr,
          method,
          status: res.status(),
          durationMs,
        };
      } catch (err: any) {
        const durationMs = Math.round(performance.now() - start);
        return {
          endpoint: pathStr,
          method,
          status: 0,
          durationMs,
        };
      }
    }

    // Run benchmark for all 10 users SIMULTANEOUSLY (in parallel) using Promise.all
    console.log(`⚡ Firing requests for all 10 users SIMULTANEOUSLY in parallel...`);
    
    const userReports = await Promise.all(
      testUsers.map(async (user, i) => {
        const metrics: UserEndpointMetric[] = [];

        // 1. Auth: Login
        const loginMetric = await timedFetch('POST', '/v1/auth/login', undefined, {
          email: user.email,
          password: PASSWORD,
        });
        metrics.push(loginMetric);

        // 2. Auth: Verify OTP to acquire Token
        const otpMetric = await timedFetch('POST', '/v1/auth/verify-otp', undefined, {
          email: user.email,
          otp: OTP,
        });
        metrics.push(otpMetric);

        // Fetch the actual token for authenticated calls
        let userToken = '';
        try {
          const authRes = await request.post(`${BASE_URL}/v1/auth/verify-otp`, {
            data: { email: user.email, otp: OTP },
            headers: { 'Content-Type': 'application/json' },
          });
          const authBody = await authRes.json().catch(() => ({}));
          userToken = authBody.data?.accessToken || authBody.accessToken || authBody.token || '';
        } catch (e) {}

        // Concurrent fetch for authenticated and public resources per user
        const [tradesMetric, groupsMetric, leadsMetric, walletMetric, disputeMetric] = await Promise.all([
          timedFetch('GET', '/v1/public/trades'),
          timedFetch('GET', '/v1/public/onboarding/groups?sdaId=1'),
          timedFetch('GET', '/v1/company/lead', userToken),
          timedFetch('GET', '/v1/company/wallet', userToken),
          timedFetch('GET', '/v1/company/dispute', userToken),
        ]);

        metrics.push(tradesMetric, groupsMetric, leadsMetric, walletMetric, disputeMetric);

        // Compute statistics for this specific user
        const durations = metrics.map((m) => m.durationMs);
        const totalDuration = durations.reduce((a, b) => a + b, 0);
        const avgDuration = Math.round(totalDuration / durations.length);
        const maxDuration = Math.max(...durations);
        const minDuration = Math.min(...durations);
        const allPassed = maxDuration <= SLA_LIMIT_MS;

        console.log(`👤 [User ${i + 1}/10] ${user.fullName || user.name || 'Contractor'} (${user.email}) → Avg: ${avgDuration}ms | Max: ${maxDuration}ms ${allPassed ? '✅' : '⚠️'}`);

        return {
          userIndex: i + 1,
          email: user.email,
          name: user.fullName || `User ${i + 1}`,
          trade: user.trade || 'General',
          endpoints: metrics,
          avgDurationMs: avgDuration,
          totalDurationMs: totalDuration,
          maxDurationMs: maxDuration,
          minDurationMs: minDuration,
          allPassed,
        };
      })
    );

    // ── SUMMARY REPORT ACROSS ALL 10 USERS ───────────────────────────────────
    console.log(`\n========================================================================================================`);
    console.log(`📊 10-USER API LATENCY BENCHMARK REPORT (PER-USER BREAKDOWN)`);
    console.log(`========================================================================================================`);

    console.table(
      userReports.map((r) => {
        const getM = (ep: string) => r.endpoints.find((e) => e.endpoint.includes(ep))?.durationMs + 'ms';
        return {
          '#': `User ${r.userIndex}`,
          'Email': r.email,
          'Login': getM('/auth/login'),
          'OTP': getM('/auth/verify-otp'),
          'Trades': getM('/public/trades'),
          'Groups': getM('/onboarding/groups'),
          'Leads': getM('/company/lead'),
          'Wallet': getM('/company/wallet'),
          'Avg Latency': `${r.avgDurationMs}ms`,
          'Max Latency': `${r.maxDurationMs}ms`,
          'Status': r.allPassed ? '✅ PASS (<2s)' : '⚠️ SLOW',
        };
      })
    );

    // Endpoint aggregate averages across all 10 users
    const endpointSummary: Record<string, number[]> = {};
    for (const r of userReports) {
      for (const ep of r.endpoints) {
        if (!endpointSummary[ep.endpoint]) endpointSummary[ep.endpoint] = [];
        endpointSummary[ep.endpoint].push(ep.durationMs);
      }
    }

    console.log(`\n========================================================================================================`);
    console.log(`📈 ENDPOINT LATENCY AGGREGATES ACROSS ALL 10 USERS:`);
    console.log(`========================================================================================================`);
    console.table(
      Object.keys(endpointSummary).map((ep) => {
        const vals = endpointSummary[ep];
        const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        return {
          'Endpoint': ep,
          'Requests': vals.length,
          'Min Latency': `${min}ms`,
          'Avg Latency': `${avg}ms`,
          'Max Latency': `${max}ms`,
          'SLA Threshold': `<${SLA_LIMIT_MS}ms`,
          'Overall': avg < SLA_LIMIT_MS ? '✅ OPTIMAL' : '⚠️ HIGH LATENCY',
        };
      })
    );

    // Assert that average latency across all users meets standard performance threshold
    const overallAvg = Math.round(
      userReports.reduce((sum, r) => sum + r.avgDurationMs, 0) / userReports.length
    );
    console.log(`\n🎯 OVERALL 10-USER SYSTEM AVERAGE LATENCY: ${overallAvg}ms (SLA: <${SLA_LIMIT_MS}ms)\n`);
    expect(overallAvg, `Overall system latency should be below ${SLA_LIMIT_MS}ms`).toBeLessThan(SLA_LIMIT_MS);
  });
});
