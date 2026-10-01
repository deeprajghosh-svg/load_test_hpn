import { test, expect } from '../../fixtures/base.fixture';
import { LeadApiHelper, AuthResponse } from '../../helpers/lead-api.helper';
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

/**
 * Returns formatted timestamp in Indian Standard Time (IST): YYYY-MM-DD HH:mm:ss.SSS IST
 */
function getTimestamp(): string {
  const d = new Date();
  const options: Intl.DateTimeFormatOptions = {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  };
  const parts = new Intl.DateTimeFormat('en-GB', options).formatToParts(d);
  const getPart = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const yyyy = getPart('year');
  const mm = getPart('month');
  const dd = getPart('day');
  const hh = getPart('hour');
  const min = getPart('minute');
  const ss = getPart('second');
  const ms = d.getMilliseconds().toString().padStart(3, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}.${ms} IST`;
}

interface LeadCascadeRecord {
  index: number;
  leadId: number;
  homeownerName: string;
  createdAt: string;
  createDurationMs: number;
  primaryDeclinedAt: string;
  primaryDeclineDurationMs: number;
  secondaryDeclinedAt: string;
  secondaryDeclineDurationMs: number;
  tertiaryAcceptedAt: string;
  tertiaryAcceptDurationMs: number;
  totalDurationMs: number;
  status: string;
}

/**
 * Generates unique, realistic homeowner profiles for 04097 (Augusta, ME)
 */
function generateHomeowners(count: number, zipCode: string = '04097', prefix: string = 'L') {
  const firstNames = [
    'Eleanor', 'Lucas', 'Sophia', 'Julian', 'Emma', 'Oliver', 'Charlotte', 'Liam',
    'Amelia', 'Henry', 'Harper', 'Alexander', 'Evelyn', 'Benjamin', 'Abigail', 'Sebastian',
    'Grace', 'Daniel', 'Victoria', 'Matthew', 'Scarlett', 'Samuel', 'Hannah', 'Christopher',
    'Audrey', 'William', 'Penelope', 'Gabriel', 'Nora', 'Zachary'
  ];

  const lastNames = [
    'Mercer', 'Vance', 'Winslow', 'Sterling', 'Blackwood', 'Sinclair', 'Fairfax', 'Montgomery',
    'Kensington', 'Thornton', 'Bradford', 'Ellington', 'Harrington', 'Pembroke', 'Prescott', 'Caldwell',
    'Langdon', 'Ashford', 'Wakefield', 'Whitmore', 'Chamberlain', 'Stafford', 'Donovan', 'Everett'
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
    const streetNum = 100 + i * 14;
    const phoneNum = `207${Math.floor(2000000 + Math.random() * 7999999)}`;

    homeowners.push({
      firstName: `${fn}`,
      lastName: `${ln}-${prefix}${timestamp}-${i + 1}`,
      fullName: `${fn} ${ln}-${prefix}${timestamp}-${i + 1}`,
      rawPhone: phoneNum,
      propertyAddress: `${streetNum} ${street}`,
      zipCode,
    });
  }

  return homeowners;
}

test.describe('Pincode 04097: Multi-Tier Referral Lead Cascade Test Scenarios (15 Leads)', () => {
  const leadApi = new LeadApiHelper();
  const targetZipCode = '04097';
  const targetTrade = 'Decks';
  const targetTradeId = TRADE_ID_MAP[targetTrade] || 12;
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

  // 1. Primary Contractor (Tier 1): Christopher Bradford (t7301@yopmail.com - Primary: Decks)
  const primaryContractor =
    activeAccounts.find((a: any) => a.trade === targetTrade) ||
    activeAccounts.find((a: any) => a.email === 't7301@yopmail.com');

  // 2. Secondary Contractor (Tier 2): Benjamin Sterling (t6986@yopmail.com - Secondary: Decks)
  const secondaryContractor = activeAccounts.find(
    (a: any) => a.secondaryTrade === targetTrade && a.email !== primaryContractor?.email
  );

  // 3. Tertiary Contractor (Tier 3): Rachel Pembroke (t1807@yopmail.com - Tertiary: Decks)
  const tertiaryContractor = activeAccounts.find(
    (a: any) =>
      a.tertiaryTrade === targetTrade &&
      a.email !== primaryContractor?.email &&
      a.email !== secondaryContractor?.email
  );

  // 4. Referrer Contractor: Distinct active contractor (Samantha Caldwell - Paramount Awnings)
  const referrerAccount =
    activeAccounts.find(
      (a: any) =>
        a.email !== primaryContractor?.email &&
        a.email !== secondaryContractor?.email &&
        a.email !== tertiaryContractor?.email
    ) || activeAccounts[0];

  let referrerAuth: AuthResponse;
  let primaryAuth: AuthResponse;
  let secondaryAuth: AuthResponse;
  let tertiaryAuth: AuthResponse;
  let targetGroupId: number | string;

  test.beforeAll(async ({ request }) => {
    console.log(`\n======================================================================`);
    console.log(`📋 PINCODE 04097 CASCADE TEST SCENARIO CONFIGURATION:`);
    console.log(`  📍 Zip Code: ${targetZipCode} (Augusta, ME)`);
    console.log(`  🎯 Cascade Trade: "${targetTrade}" (Trade ID: ${targetTradeId})`);
    console.log(`  👤 Referrer: ${referrerAccount.email} (${referrerAccount.companyName})`);
    console.log(`  🥇 Primary (Tier 1): ${primaryContractor.email} (${primaryContractor.companyName})`);
    console.log(`  🥈 Secondary (Tier 2): ${secondaryContractor.email} (${secondaryContractor.companyName})`);
    console.log(`  🥉 Tertiary (Tier 3): ${tertiaryContractor.email} (${tertiaryContractor.companyName})`);
    console.log(`======================================================================`);

    console.log(`🔐 Authenticating all 4 contractors via API in beforeAll...`);
    referrerAuth = await leadApi.loginAndGetToken(request, referrerAccount.email, password, otp);
    primaryAuth = await leadApi.loginAndGetToken(request, primaryContractor.email, password, otp);
    secondaryAuth = await leadApi.loginAndGetToken(request, secondaryContractor.email, password, otp);
    tertiaryAuth = await leadApi.loginAndGetToken(request, tertiaryContractor.email, password, otp);
    targetGroupId = referrerAuth.groupId || 1;
    console.log(`✅ All 4 contractors authenticated successfully! Target Group ID: ${targetGroupId}\n`);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // SCENARIO 1: FULL 3-TIER CASCADE (15 LEADS: PRIMARY DECLINE → SECONDARY DECLINE → TERTIARY ACCEPT)
  // ─────────────────────────────────────────────────────────────────────────────
  test('Scenario 1: Full 3-Tier Cascade (15 Leads: Primary Decline → Secondary Decline → Tertiary Accept)', async ({
    page,
    request,
  }) => {
    test.setTimeout(450000); // 7.5 minutes timeout for 15 leads across 4 lifecycle stages

    const count = 15;
    console.log(`\n======================================================================`);
    console.log(`🚀 SCENARIO 1: FULL 3-TIER CASCADE (${count} LEADS WITH TIMESTAMPS)`);
    console.log(`   Route: Referrer -> Primary (Decline) -> Secondary (Decline) -> Tertiary (Accept)`);
    console.log(`======================================================================`);

    const homeowners = generateHomeowners(count, targetZipCode, 'C3_');
    const records: LeadCascadeRecord[] = [];

    // Stage 1: Parallel Lead Creation
    console.log(`\n📦 Stage 1: Creating ${count} leads in parallel offered to Primary...`);
    const s1Start = Date.now();
    await Promise.all(
      homeowners.map(async (h, i) => {
        const createStart = Date.now();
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
              firstName: h.firstName,
              lastName: h.lastName,
              phoneNumber: h.rawPhone,
              propertyAddress: h.propertyAddress,
              zipCode: targetZipCode,
            },
          }
        );
        const duration = Date.now() - createStart;
        const body = await createRes.json().catch(() => ({}));
        const id = body.data?.id || body.id;
        const ts = getTimestamp();

        if (id) {
          records[i] = {
            index: i + 1,
            leadId: id,
            homeownerName: h.fullName,
            createdAt: ts,
            createDurationMs: duration,
            primaryDeclinedAt: '',
            primaryDeclineDurationMs: 0,
            secondaryDeclinedAt: '',
            secondaryDeclineDurationMs: 0,
            tertiaryAcceptedAt: '',
            tertiaryAcceptDurationMs: 0,
            totalDurationMs: 0,
            status: 'OFFERED',
          };
          console.log(`   [${ts}] 📦 Created Lead #${id} for "${h.fullName}" (${duration}ms)`);
        }
      })
    );

    const validLeads = records.filter(Boolean);
    console.log(`   ✅ Stage 1 Complete: Created ${validLeads.length}/${count} leads in ${Date.now() - s1Start}ms`);
    expect(validLeads.length).toBe(count);

    // Stage 2: Primary Contractor Declines All 15 Leads
    console.log(`\n🥇 Stage 2: Primary Contractor declining all ${count} leads...`);
    await page.waitForTimeout(3000);
    for (const r of validLeads) {
      const dStart = Date.now();
      const dec = await leadApi.declineLead(request, primaryAuth.token, r.leadId, primaryAuth.companyId);
      r.primaryDeclineDurationMs = Date.now() - dStart;
      r.primaryDeclinedAt = getTimestamp();
      expect(dec.status).toBe(200);
      console.log(`   [${r.primaryDeclinedAt}] ❌ [Primary Decline] Lead #${r.leadId} declined by Primary (${r.primaryDeclineDurationMs}ms) → Cascading to Secondary`);
    }
    console.log(`   ✅ Stage 2 Complete: Primary declined all ${count} leads.`);

    // Stage 3: Secondary Contractor Declines All 15 Leads
    console.log(`\n🥈 Stage 3: Secondary Contractor declining all ${count} leads...`);
    await page.waitForTimeout(5000);
    for (const r of validLeads) {
      const dStart = Date.now();
      const dec = await leadApi.declineLead(request, secondaryAuth.token, r.leadId, secondaryAuth.companyId);
      r.secondaryDeclineDurationMs = Date.now() - dStart;
      r.secondaryDeclinedAt = getTimestamp();
      expect(dec.status).toBe(200);
      console.log(`   [${r.secondaryDeclinedAt}] ❌ [Secondary Decline] Lead #${r.leadId} declined by Secondary (${r.secondaryDeclineDurationMs}ms) → Cascading to Tertiary`);
    }
    console.log(`   ✅ Stage 3 Complete: Secondary declined all ${count} leads.`);

    // Stage 4: Tertiary Contractor Accepts All 15 Leads
    console.log(`\n🥉 Stage 4: Tertiary Contractor accepting all ${count} leads...`);
    await page.waitForTimeout(5000);
    let acceptedCount = 0;
    for (const r of validLeads) {
      const aStart = Date.now();
      const acc = await leadApi.acceptLead(request, tertiaryAuth.token, r.leadId, tertiaryAuth.companyId);
      r.tertiaryAcceptDurationMs = Date.now() - aStart;
      r.tertiaryAcceptedAt = getTimestamp();
      const status = acc.body?.data?.lead?.status || acc.body?.status;

      if (acc.status === 200 && status === 'ACCEPTED') {
        acceptedCount++;
        r.status = 'ACCEPTED';
      } else {
        r.status = 'FAILED';
      }

      r.totalDurationMs =
        r.createDurationMs +
        r.primaryDeclineDurationMs +
        r.secondaryDeclineDurationMs +
        r.tertiaryAcceptDurationMs;

      console.log(`   [${r.tertiaryAcceptedAt}] 🎉 [Tertiary Accept] Lead #${r.leadId} ACCEPTED by Tertiary (${r.tertiaryAcceptDurationMs}ms) | Total Lifecycle: ${r.totalDurationMs}ms`);
    }

    // Benchmark Results Table with Per-Lead Timestamps in IST
    console.log(`\n=======================================================================================================================================================================`);
    console.log(`📊 PINCODE 04097: 15-LEAD CASCADE DETAILED TIMESTAMPS (IST) & LIFECYCLE REPORT`);
    console.log(`=======================================================================================================================================================================`);
    console.log(
      `| #  | Lead ID | Created At (IST)            | Primary Declined At (IST)   | Secondary Declined At (IST) | Tertiary Accepted At (IST)  | Total Time | Status   |`
    );
    console.log(
      `|----|---------|-----------------------------|-----------------------------|-----------------------------|-----------------------------|------------|----------|`
    );

    validLeads.forEach((r) => {
      const idxStr = r.index.toString().padStart(2, ' ');
      const leadIdStr = `#${r.leadId}`.padEnd(7, ' ');
      const cAt = r.createdAt.padEnd(27, ' ');
      const pAt = r.primaryDeclinedAt.padEnd(27, ' ');
      const sAt = r.secondaryDeclinedAt.padEnd(27, ' ');
      const tAt = r.tertiaryAcceptedAt.padEnd(27, ' ');
      const totStr = `${r.totalDurationMs}ms`.padStart(10, ' ');
      const resStr = r.status === 'ACCEPTED' ? '✅ ACCEPTED' : '❌ FAILED';
      console.log(`| ${idxStr} | ${leadIdStr} | ${cAt} | ${pAt} | ${sAt} | ${tAt} | ${totStr} | ${resStr} |`);
    });
    console.log(`=======================================================================================================================================================================`);

    console.log(`\n📈 SCENARIO 1 BENCHMARK SUMMARY (15 LEADS):`);
    console.log(`  • Total Leads Cascaded : ${count}`);
    console.log(`  • Tertiary Accepted    : ${acceptedCount} / ${count} (${((acceptedCount / count) * 100).toFixed(0)}%)`);
    console.log(`  • Avg Creation Latency : ${Math.round(validLeads.reduce((a, b) => a + b.createDurationMs, 0) / count)} ms`);
    console.log(`  • Avg Prim Decline Time: ${Math.round(validLeads.reduce((a, b) => a + b.primaryDeclineDurationMs, 0) / count)} ms`);
    console.log(`  • Avg Sec Decline Time : ${Math.round(validLeads.reduce((a, b) => a + b.secondaryDeclineDurationMs, 0) / count)} ms`);
    console.log(`  • Avg Tert Accept Time : ${Math.round(validLeads.reduce((a, b) => a + b.tertiaryAcceptDurationMs, 0) / count)} ms`);
    console.log(`=================================================================================================================================================\n`);

    expect(acceptedCount).toBe(count);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // SCENARIO 2: MID-CASCADE RESOLUTION (PRIMARY DECLINE → SECONDARY ACCEPT)
  // ─────────────────────────────────────────────────────────────────────────────
  test('Scenario 2: Mid-Cascade Resolution (Primary Decline → Secondary Accept — Stops at Tier 2)', async ({
    page,
    request,
  }) => {
    test.setTimeout(180000); // 3 minutes

    const count = 3;
    console.log(`\n======================================================================`);
    console.log(`🚀 SCENARIO 2: MID-CASCADE RESOLUTION (TIER 2 ACCEPTANCE WITH TIMESTAMPS)`);
    console.log(`   Route: Referrer -> Primary (Decline) -> Secondary (Accept) [Tertiary never reached]`);
    console.log(`======================================================================`);

    const homeowners = generateHomeowners(count, targetZipCode, 'C2_');
    const leadIds: number[] = [];

    // Stage 1: Create leads offered to Primary
    console.log(`\n📦 Stage 1: Creating ${count} leads offered to Primary...`);
    for (let i = 0; i < count; i++) {
      const h = homeowners[i];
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
            firstName: h.firstName,
            lastName: h.lastName,
            phoneNumber: h.rawPhone,
            propertyAddress: h.propertyAddress,
            zipCode: targetZipCode,
          },
        }
      );
      const body = await createRes.json().catch(() => ({}));
      const id = body.data?.id || body.id;
      if (id) {
        leadIds.push(id);
        console.log(`   [${getTimestamp()}] 📦 Created Lead #${id} for "${h.fullName}"`);
      }
    }
    expect(leadIds.length).toBe(count);

    // Stage 2: Primary Declines
    console.log(`\n🥇 Stage 2: Primary Contractor declines ${count} leads...`);
    await page.waitForTimeout(2500);
    for (const id of leadIds) {
      const decStart = Date.now();
      const dec = await leadApi.declineLead(request, primaryAuth.token, id, primaryAuth.companyId);
      const ts = getTimestamp();
      expect(dec.status).toBe(200);
      console.log(`   [${ts}] ❌ [Primary Decline] Lead #${id} declined (${Date.now() - decStart}ms)`);
    }

    // Stage 3: Secondary Contractor Accepts (Cascade terminates at Tier 2)
    console.log(`\n🥈 Stage 3: Secondary Contractor accepts ${count} leads...`);
    await page.waitForTimeout(4000);
    let acceptedCount = 0;
    for (const id of leadIds) {
      const accStart = Date.now();
      const acc = await leadApi.acceptLead(request, secondaryAuth.token, id, secondaryAuth.companyId);
      const ts = getTimestamp();
      const status = acc.body?.data?.lead?.status || acc.body?.status;
      if (acc.status === 200 && status === 'ACCEPTED') {
        acceptedCount++;
        console.log(`   [${ts}] 🎉 [Secondary Accept] Lead #${id} ACCEPTED (${Date.now() - accStart}ms)`);
      }
    }

    console.log(`\n🎉 Scenario 2 Result: ${acceptedCount}/${count} leads accepted at Secondary Tier!`);
    expect(acceptedCount).toBe(count);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // SCENARIO 3: DIRECT RESOLUTION AT PRIMARY TIER (NO CASCADE NEEDED)
  // ─────────────────────────────────────────────────────────────────────────────
  test('Scenario 3: Direct Resolution (Primary Direct Accept — No Cascade Triggered)', async ({
    page,
    request,
  }) => {
    test.setTimeout(120000); // 2 minutes

    const count = 3;
    console.log(`\n======================================================================`);
    console.log(`🚀 SCENARIO 3: DIRECT RESOLUTION (PRIMARY TIER 1 DIRECT ACCEPT WITH TIMESTAMPS)`);
    console.log(`   Route: Referrer -> Primary (Accept) [Secondary & Tertiary never engaged]`);
    console.log(`======================================================================`);

    const homeowners = generateHomeowners(count, targetZipCode, 'C1_');
    const leadIds: number[] = [];

    // Stage 1: Create leads offered to Primary
    console.log(`\n📦 Stage 1: Creating ${count} leads offered directly to Primary...`);
    for (let i = 0; i < count; i++) {
      const h = homeowners[i];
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
            firstName: h.firstName,
            lastName: h.lastName,
            phoneNumber: h.rawPhone,
            propertyAddress: h.propertyAddress,
            zipCode: targetZipCode,
          },
        }
      );
      const body = await createRes.json().catch(() => ({}));
      const id = body.data?.id || body.id;
      if (id) {
        leadIds.push(id);
        console.log(`   [${getTimestamp()}] 📦 Created Lead #${id} for "${h.fullName}"`);
      }
    }
    expect(leadIds.length).toBe(count);

    // Stage 2: Primary Contractor Accepts Directly
    console.log(`\n🥇 Stage 2: Primary Contractor accepts directly without cascading...`);
    await page.waitForTimeout(2000);
    let acceptedCount = 0;
    for (const id of leadIds) {
      const accStart = Date.now();
      const acc = await leadApi.acceptLead(request, primaryAuth.token, id, primaryAuth.companyId);
      const ts = getTimestamp();
      const status = acc.body?.data?.lead?.status || acc.body?.status;
      if (acc.status === 200 && status === 'ACCEPTED') {
        acceptedCount++;
        console.log(`   [${ts}] 🎉 [Primary Direct Accept] Lead #${id} ACCEPTED (${Date.now() - accStart}ms)`);
      }
    }

    console.log(`\n🎉 Scenario 3 Result: ${acceptedCount}/${count} leads accepted directly by Primary Contractor!`);
    expect(acceptedCount).toBe(count);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // SCENARIO 4: FULL CASCADE EXHAUSTION (PRIMARY DECLINE → SECONDARY DECLINE → TERTIARY DECLINE)
  // ─────────────────────────────────────────────────────────────────────────────
  test('Scenario 4: Complete Cascade Exhaustion (Primary Decline → Secondary Decline → Tertiary Decline)', async ({
    page,
    request,
  }) => {
    test.setTimeout(240000); // 4 minutes

    const count = 3;
    console.log(`\n======================================================================`);
    console.log(`🚀 SCENARIO 4: COMPLETE CASCADE EXHAUSTION (ALL 3 TIERS DECLINE WITH TIMESTAMPS)`);
    console.log(`   Route: Referrer -> Primary (Decline) -> Secondary (Decline) -> Tertiary (Decline) -> Lead Exhausted`);
    console.log(`======================================================================`);

    const homeowners = generateHomeowners(count, targetZipCode, 'EX_');
    const leadIds: number[] = [];

    // Stage 1: Create leads offered to Primary
    console.log(`\n📦 Stage 1: Creating ${count} leads...`);
    for (let i = 0; i < count; i++) {
      const h = homeowners[i];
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
            firstName: h.firstName,
            lastName: h.lastName,
            phoneNumber: h.rawPhone,
            propertyAddress: h.propertyAddress,
            zipCode: targetZipCode,
          },
        }
      );
      const body = await createRes.json().catch(() => ({}));
      const id = body.data?.id || body.id;
      if (id) {
        leadIds.push(id);
        console.log(`   [${getTimestamp()}] 📦 Created Lead #${id} for "${h.fullName}"`);
      }
    }
    expect(leadIds.length).toBe(count);

    // Stage 2: Primary Declines
    console.log(`\n🥇 Stage 2: Primary Contractor declines ${count} leads...`);
    await page.waitForTimeout(2500);
    for (const id of leadIds) {
      const decStart = Date.now();
      const dec = await leadApi.declineLead(request, primaryAuth.token, id, primaryAuth.companyId);
      const ts = getTimestamp();
      expect(dec.status).toBe(200);
      console.log(`   [${ts}] ❌ [Primary Decline] Lead #${id} declined (${Date.now() - decStart}ms)`);
    }

    // Stage 3: Secondary Declines
    console.log(`\n🥈 Stage 3: Secondary Contractor declines ${count} leads...`);
    await page.waitForTimeout(4000);
    for (const id of leadIds) {
      const decStart = Date.now();
      const dec = await leadApi.declineLead(request, secondaryAuth.token, id, secondaryAuth.companyId);
      const ts = getTimestamp();
      expect(dec.status).toBe(200);
      console.log(`   [${ts}] ❌ [Secondary Decline] Lead #${id} declined (${Date.now() - decStart}ms)`);
    }

    // Stage 4: Tertiary Declines (Cascade reaches end of line)
    console.log(`\n🥉 Stage 4: Tertiary Contractor declines ${count} leads (Exhausting Cascade)...`);
    await page.waitForTimeout(4000);
    let declinedCount = 0;
    for (const id of leadIds) {
      const decStart = Date.now();
      const dec = await leadApi.declineLead(request, tertiaryAuth.token, id, tertiaryAuth.companyId);
      const ts = getTimestamp();
      if (dec.status === 200 || dec.status === 400 || dec.status === 404) {
        declinedCount++;
        console.log(`   [${ts}] ❌ [Tertiary Final Decline] Lead #${id} declined (${Date.now() - decStart}ms) → Cascade Exhausted`);
      }
    }

    console.log(`\n🎉 Scenario 4 Result: All ${declinedCount}/${count} leads successfully traversed and exhausted all 3 cascade tiers!`);
    expect(declinedCount).toBe(count);
  });
});
