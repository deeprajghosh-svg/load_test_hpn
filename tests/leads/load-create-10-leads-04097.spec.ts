import { test, expect } from '../../fixtures/base.fixture';
import { LeadApiHelper } from '../../helpers/lead-api.helper';
import vettingData from '../../data/vetting-data.json';
import * as fs from 'fs';
import * as path from 'path';

// Trade name to API trade ID mapping
const TRADE_ID_MAP: Record<string, number> = {
  'Awnings & Pergolas': 1,
  'Basement Waterproofing': 2,
  'Bathroom Remodeling — Custom': 3,
  'Bathroom Remodeling — One Day': 4,
  'Cabinet Refacing': 5,
  'Carpet Cleaning': 6,
  'Cleaning': 7,
  'Closets': 8,
  'Concrete Raising & Pump Jack': 9,
  'Countertops — Marble, Granite, Solid Surface': 10,
  'Custom Remodeling': 11,
  'Decks': 12,
  'Electrical': 13,
  'Fence & Gate': 14,
  'Flooring — Carpet, Tile, Hardwood': 15,
  'Garage Doors': 16,
  'Garage Flooring & Finishing': 17,
  'Generator': 18,
  'Glass & Mirror': 19,
  'Handyman': 20,
};

interface LeadCreationMetric {
  index: number;
  homeownerName: string;
  phone: string;
  leadId: string | number;
  statusCode: number;
  durationMs: number;
  success: boolean;
  error?: string;
}

/**
 * Generates unique, realistic homeowner profiles for 04097 (Maine)
 */
function generateHomeowners(count: number, zipCode: string = '04097') {
  const firstNames = [
    'Eleanor', 'Lucas', 'Sophia', 'Julian', 'Emma', 'Oliver', 'Charlotte', 'Liam',
    'Amelia', 'Henry', 'Harper', 'Alexander', 'Evelyn', 'Benjamin', 'Abigail', 'Sebastian',
    'Grace', 'Daniel', 'Victoria', 'Matthew', 'Scarlett', 'Samuel', 'Hannah', 'Christopher',
  ];

  const lastNames = [
    'Mercer', 'Vance', 'Winslow', 'Sterling', 'Blackwood', 'Sinclair', 'Fairfax', 'Montgomery',
    'Kensington', 'Thornton', 'Bradford', 'Ellington', 'Harrington', 'Pembroke', 'Prescott', 'Caldwell',
  ];

  const streets = [
    'Oakridge Lane', 'Heritage Way', 'Maple Crest Drive', 'Pine Valley Court',
    'Meadowview Terrace', 'Cedar Ridge Circle', 'Highland Park Avenue', 'Willow Brook Path',
    'Sunset Ridge Road', 'Autumn Woods Way', 'Timberland Trail', 'Stonebridge Crossing',
  ];

  const timestamp = Date.now().toString().slice(-4);
  const homeowners = [];

  for (let i = 0; i < count; i++) {
    const fn = firstNames[i % firstNames.length];
    const ln = lastNames[i % lastNames.length];
    const street = streets[i % streets.length];
    const streetNum = 100 + i * 12;
    const phoneNum = `207${Math.floor(2000000 + Math.random() * 7999999)}`;

    homeowners.push({
      firstName: `${fn}`,
      lastName: `${ln}-${timestamp}-${i + 1}`,
      fullName: `${fn} ${ln}-${timestamp}-${i + 1}`,
      rawPhone: phoneNum,
      propertyAddress: `${streetNum} ${street}`,
      zipCode,
    });
  }

  return homeowners;
}

test.describe('Pincode 04097: 10-Lead Creation API Load & Stress Benchmark', () => {
  const leadApi = new LeadApiHelper();
  const targetZipCode = '04097';
  const targetTrade = 'Cleaning';
  const targetTradeId = TRADE_ID_MAP[targetTrade] || 7;
  const password = vettingData.vettingPassword || 'Test@1234';
  const otp = vettingData.otp || '733702';

  // Load account data from data/pincode-04097.json
  const pFile = path.resolve(process.cwd(), 'data/pincode-04097.json');
  if (!fs.existsSync(pFile)) {
    throw new Error(`Data file not found: ${pFile}`);
  }

  const pincodeData = JSON.parse(fs.readFileSync(pFile, 'utf-8'));
  const activeAccounts = (pincodeData.registeredAccounts || []).filter(
    (a: any) => a.email && a.status === 'Active Seat' && a.vettingCompleted
  );

  // Primary Contractor: Natalie Thackeray (t1423@yopmail.com - Trade: Cleaning)
  const primaryContractor =
    activeAccounts.find((a: any) => a.trade === targetTrade) ||
    activeAccounts.find((a: any) => a.email === 't1423@yopmail.com') ||
    activeAccounts[0];

  // Referrer Contractor: Distinct active vetted account in 04097 (e.g., Benjamin Sterling or Samantha Caldwell)
  const referrerAccount =
    activeAccounts.find((a: any) => a.email !== primaryContractor?.email) ||
    activeAccounts[1];

  test('Load Test: Create 10 Leads Concurrently for Pincode 04097 ("Cleaning")', async ({ request }) => {
    test.setTimeout(180000); // 3 minutes timeout

    console.log(`\n======================================================================`);
    console.log(`🚀 PINCODE 04097: 10-LEAD CONCURRENT LOAD TEST (CREATION ONLY)`);
    console.log(`======================================================================`);
    console.log(`  📍 Zip Code: ${targetZipCode} (Augusta, ME)`);
    console.log(`  🎯 Target Trade: "${targetTrade}" (Trade ID: ${targetTradeId})`);
    console.log(`  👤 Referrer: ${referrerAccount.email} (${referrerAccount.companyName})`);
    console.log(`  🥇 Primary Contractor: ${primaryContractor.email} (${primaryContractor.companyName})`);
    console.log(`  🔢 Volume: 10 Leads dispatched in parallel`);
    console.log(`======================================================================\n`);

    // 1. Authenticate Referrer & Primary Contractor
    console.log(`🔐 Authenticating Referrer (${referrerAccount.email}) & Primary (${primaryContractor.email})...`);
    const referrerAuth = await leadApi.loginAndGetToken(request, referrerAccount.email, password, otp);
    const primaryAuth = await leadApi.loginAndGetToken(request, primaryContractor.email, password, otp);

    const targetGroupId = referrerAuth.groupId || 1; // Group 1 for Augusta, ME (04097)
    const homeowners = generateHomeowners(10, targetZipCode);

    console.log(`\n📦 Prepared 10 unique homeowner identities in Zip ${targetZipCode}:`);
    homeowners.forEach((h, idx) => {
      console.log(`   [${idx + 1}] ${h.fullName} | ${h.propertyAddress} | Phone: ${h.rawPhone}`);
    });

    console.log(`\n⚡ Firing 10 concurrent HTTP POST requests to /v1/company/lead...`);
    const startTime = Date.now();

    // 2. Dispatch all 10 lead creation requests concurrently
    const leadCreationPromises = homeowners.map(async (homeowner, idx) => {
      const reqStart = Date.now();
      const metric: LeadCreationMetric = {
        index: idx + 1,
        homeownerName: homeowner.fullName,
        phone: homeowner.rawPhone,
        leadId: 'N/A',
        statusCode: 0,
        durationMs: 0,
        success: false,
      };

      try {
        const createRes = await request.post(
          'https://weavers-demo-f7d2avbwgffyashh.eastus2-01.azurewebsites.net/v1/company/lead',
          {
            headers: {
              Authorization: `Bearer ${referrerAuth.token}`,
              'Content-Type': 'application/json',
            },
            data: {
              submittedByCompanyId: referrerAuth.companyId,
              groupId: targetGroupId,
              tradeId: targetTradeId,
              tierId: 1,
              referToCompanyId: primaryAuth.companyId,
              urgency: 'STANDARD',
              firstName: homeowner.firstName,
              lastName: homeowner.lastName,
              phoneNumber: homeowner.rawPhone,
              propertyAddress: homeowner.propertyAddress,
              zipCode: targetZipCode,
            },
          }
        );

        metric.durationMs = Date.now() - reqStart;
        metric.statusCode = createRes.status();

        const body = await createRes.json().catch(() => ({}));
        metric.leadId = body.data?.id || body.id || 'N/A';
        metric.success = createRes.ok() && metric.leadId !== 'N/A';

        if (!metric.success) {
          metric.error = JSON.stringify(body);
        }
      } catch (err: any) {
        metric.durationMs = Date.now() - reqStart;
        metric.statusCode = 500;
        metric.error = err.message || String(err);
      }

      return metric;
    });

    const metrics: LeadCreationMetric[] = await Promise.all(leadCreationPromises);
    const totalDurationMs = Date.now() - startTime;

    // 3. Print Results Benchmark Table
    console.log(`\n======================================================================`);
    console.log(`📊 PINCODE 04097: 10-LEAD CREATION LOAD TEST RESULTS`);
    console.log(`======================================================================`);
    console.log(
      `| #  | Status | Latency  | Lead ID     | Homeowner Name                           | Result  |`
    );
    console.log(
      `|----|--------|----------|-------------|------------------------------------------|---------|`
    );

    metrics.forEach((m) => {
      const idxStr = m.index.toString().padStart(2, ' ');
      const statusStr = m.statusCode.toString().padEnd(6, ' ');
      const latencyStr = `${m.durationMs}ms`.padStart(8, ' ');
      const leadIdStr = m.leadId.toString().padEnd(11, ' ');
      const nameStr = m.homeownerName.padEnd(40, ' ').slice(0, 40);
      const resStr = m.success ? '✅ PASSED' : '❌ FAILED';
      console.log(`| ${idxStr} | ${statusStr} | ${latencyStr} | ${leadIdStr} | ${nameStr} | ${resStr} |`);
    });
    console.log(`======================================================================`);

    // 4. Calculate Aggregate Statistics
    const successfulCount = metrics.filter((m) => m.success).length;
    const failedCount = metrics.filter((m) => !m.success).length;
    const durations = metrics.map((m) => m.durationMs);
    const avgDuration = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
    const minDuration = Math.min(...durations);
    const maxDuration = Math.max(...durations);
    const sortedDurations = [...durations].sort((a, b) => a - b);
    const p95Duration = sortedDurations[Math.floor(sortedDurations.length * 0.95)] || maxDuration;
    const throughput = ((10 / (totalDurationMs / 1000))).toFixed(2);

    console.log(`\n📈 BENCHMARK SUMMARY:`);
    console.log(`  • Total Time Elapsed : ${totalDurationMs} ms`);
    console.log(`  • Total Leads Dispatched : 10`);
    console.log(`  • Successfully Created : ${successfulCount} / 10 (${((successfulCount / 10) * 100).toFixed(0)}%)`);
    console.log(`  • Failed Requests     : ${failedCount}`);
    console.log(`  • Average Latency     : ${avgDuration} ms`);
    console.log(`  • Minimum Latency     : ${minDuration} ms`);
    console.log(`  • Maximum Latency     : ${maxDuration} ms`);
    console.log(`  • 95th Percentile (P95) : ${p95Duration} ms`);
    console.log(`  • Effective Throughput: ${throughput} leads/sec`);
    console.log(`======================================================================\n`);

    if (failedCount > 0) {
      console.error(`⚠️ Failures encountered:`);
      metrics
        .filter((m) => !m.success)
        .forEach((m) => console.error(`   Lead #${m.index}: HTTP ${m.statusCode} - ${m.error}`));
    }

    // 5. Assertions
    expect(successfulCount, `All 10 leads should be created successfully`).toBe(10);
    expect(p95Duration, `P95 latency should be within acceptable SLA (under 5000ms)`).toBeLessThan(5000);
  });
});
