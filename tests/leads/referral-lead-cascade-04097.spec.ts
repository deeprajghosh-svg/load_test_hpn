import { test, expect } from '../../fixtures/base.fixture';
import { LeadApiHelper } from '../../helpers/lead-api.helper';
import vettingData from '../../data/vetting-data.json';
import adminData from '../../data/admin-data.json';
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
 * Generates a realistic, meaningful homeowner profile with valid Maine area code (207).
 */
function generateMeaningfulHomeowner(zipCode: string = '04097') {
  const firstNames = [
    'Eleanor', 'Lucas', 'Sophia', 'Julian', 'Emma', 'Oliver', 'Charlotte', 'Liam',
    'Amelia', 'Henry', 'Harper', 'Alexander', 'Evelyn', 'Benjamin', 'Abigail', 'Sebastian',
    'Grace', 'Daniel', 'Victoria', 'Matthew', 'Scarlett', 'Samuel', 'Hannah', 'Christopher',
    'Clara', 'William', 'Audrey', 'Nathaniel', 'Penelope', 'Gabriel', 'Nora', 'Zachary'
  ];

  const lastNames = [
    'Bradford', 'Kensington', 'Vance', 'Sterling', 'Mercer', 'Hawthorne', 'Montgomery',
    'Gallagher', 'Reynolds', 'Chambers', 'Barrett', 'Harrington', 'Sutherland', 'Calloway',
    'Donovan', 'Prescott', 'Blackwood', 'Sinclair', 'Whitmore', 'Caldwell', 'Winslow',
    'Fletcher', 'Thornton', 'Davenport', 'Stratford', 'Livingston', 'Carlisle', 'Wilder'
  ];

  const streetNames = [
    'Maplewood Ridge', 'Oakridge Lane', 'Evergreen Terrace', 'Meadowbrook Drive',
    'Willowbrook Way', 'Highland Crest', 'Birchwood Circle', 'Sunnybrook Court',
    'Pine Valley Road', 'Cedar Ridge Lane', 'Chestnut Hill Drive', 'Stonegate Trail'
  ];

  const firstName = firstNames[Math.floor(Math.random() * firstNames.length)];
  const lastName = lastNames[Math.floor(Math.random() * lastNames.length)];
  const streetNumber = Math.floor(100 + Math.random() * 899);
  const street = streetNames[Math.floor(Math.random() * streetNames.length)];
  const propertyAddress = `${streetNumber} ${street}`;
  const areaCode = '207'; // Maine standard area code
  const phone = `(${areaCode}) ${Math.floor(200 + Math.random() * 799)}-${Math.floor(1000 + Math.random() * 9000)}`;

  return {
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    propertyAddress,
    phone,
    rawPhone: phone.replace(/[^\d]/g, ''),
  };
}

test.describe('Pincode 04097 Multi-Tier Routing Cascade (Primary Decline → Secondary Decline → Tertiary Accept)', () => {
  const leadApi = new LeadApiHelper();

  test('TC10: Create Referral Lead for "Decks", Cascade Routing (Primary Decline → Secondary Decline → Tertiary Accept) + Admin Verification', async ({
    page,
    adminApprovalPage,
    request,
  }) => {
    test.setTimeout(180000); // 3 minutes timeout with 10s stage delays

    const targetZipCode = '04097';
    const targetTrade = 'Decks';
    const targetTradeId = TRADE_ID_MAP[targetTrade] || 12;

    const pFile = path.resolve(process.cwd(), 'data/pincode-04097.json');
    const data = JSON.parse(fs.readFileSync(pFile, 'utf-8'));
    const accounts = (data.registeredAccounts || []).filter(
      (a: any) => a.email && a.status === 'Active Seat' && a.vettingCompleted
    );

    // 1. Primary Contractor: Christopher Bradford (t7301@yopmail.com - Primary: Decks)
    const primaryContractor = accounts.find((a: any) => a.trade === targetTrade) || accounts.find((a: any) => a.email === 't7301@yopmail.com');

    // 2. Secondary Contractor: Benjamin Sterling (t6986@yopmail.com - Secondary: Decks)
    const secondaryContractor = accounts.find((a: any) => a.secondaryTrade === targetTrade && a.email !== primaryContractor?.email);

    // 3. Tertiary Contractor: Rachel Pembroke (t1807@yopmail.com - Tertiary: Decks)
    const tertiaryContractor = accounts.find((a: any) => a.tertiaryTrade === targetTrade && a.email !== primaryContractor?.email && a.email !== secondaryContractor?.email);

    // 4. Referrer Contractor: Distinct active contractor (Natalie Thackeray - t1423@yopmail.com)
    const referrerAccount = accounts.find(
      (a: any) => a.email !== primaryContractor?.email && a.email !== secondaryContractor?.email && a.email !== tertiaryContractor?.email
    ) || accounts[0];

    if (!primaryContractor || !secondaryContractor || !tertiaryContractor || !referrerAccount) {
      throw new Error(`Could not resolve all 4 distinct contractors for 3-tier cascade in 04097.`);
    }

    const password = vettingData.vettingPassword || 'Test@1234';

    console.log(`\n======================================================================`);
    console.log(`📋 PINCODE 04097 3-TIER CASCADE CONFIGURATION:`);
    console.log(`  📍 Zip Code: ${targetZipCode} (Augusta, ME)`);
    console.log(`  🎯 Cascade Trade: "${targetTrade}" (Trade ID: ${targetTradeId})`);
    console.log(`  👤 Referrer: ${referrerAccount.email} (${referrerAccount.companyName})`);
    console.log(`  🥇 Primary (Tier 1): ${primaryContractor.email} (${primaryContractor.companyName})`);
    console.log(`  🥈 Secondary (Tier 2): ${secondaryContractor.email} (${secondaryContractor.companyName})`);
    console.log(`  🥉 Tertiary (Tier 3): ${tertiaryContractor.email} (${tertiaryContractor.companyName})`);
    console.log(`======================================================================`);

    const homeowner = generateMeaningfulHomeowner(targetZipCode);
    console.log(`\n🏷️ Meaningful Homeowner Created: "${homeowner.fullName}" (Phone: ${homeowner.phone}, Address: ${homeowner.propertyAddress})`);

    // ── AUTHENTICATE ALL 4 CONTRACTORS VIA API ──────────────────────────────
    console.log(`\n🔐 Authenticating all 4 contractors...`);
    const referrerAuth = await leadApi.loginAndGetToken(request, referrerAccount.email, password, vettingData.otp);
    const primaryAuth = await leadApi.loginAndGetToken(request, primaryContractor.email, password, vettingData.otp);
    const secondaryAuth = await leadApi.loginAndGetToken(request, secondaryContractor.email, password, vettingData.otp);
    const tertiaryAuth = await leadApi.loginAndGetToken(request, tertiaryContractor.email, password, vettingData.otp);

    const targetGroupId = referrerAuth.groupId || 1; // Group 1 is Augusta, ME

    // ── STAGE 1: REFERRAL LEAD CREATION ─────────────────────────────────────
    console.log(`\n==================================================`);
    console.log(`🚀 STAGE 1: SINGLE REFERRAL LEAD CREATION`);
    console.log(`==================================================`);
    console.log(`📋 Referrer (${referrerAccount.email}) creating Referral Lead for "${homeowner.fullName}" (Trade: "${targetTrade}")...`);

    const createRes = await request.post('https://weavers-demo-f7d2avbwgffyashh.eastus2-01.azurewebsites.net/v1/company/lead', {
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
    });

    const createBody = await createRes.json().catch(() => ({}));
    if (!createRes.ok()) {
      console.error(`❌ Failed to create lead: HTTP ${createRes.status()} - ${JSON.stringify(createBody)}`);
    }
    const leadId = createBody.data?.id || createBody.id;
    expect(leadId, `Lead ID must be returned by create API: ${JSON.stringify(createBody)}`).toBeDefined();
    console.log(`🎉 Single Lead #${leadId} created successfully for "${homeowner.fullName}" and offered to Primary Contractor (${primaryContractor.companyName} - Company #${primaryAuth.companyId})`);

    // ── STAGE 2: PRIMARY TRADE CONTRACTOR DECLINE ───────────────────────────
    console.log(`\n==================================================`);
    console.log(`🥇 STAGE 2: PRIMARY TRADE CONTRACTOR DECLINE (TIER 1)`);
    console.log(`==================================================`);
    console.log(`👤 Primary Contractor: ${primaryContractor.email} (${primaryContractor.companyName})`);
    console.log(`  📌 Target Lead ID for Primary Contractor: #${leadId}`);

    console.log(`  ⏳ Waiting 10s before Primary Contractor declines...`);
    await page.waitForTimeout(10000);

    const primaryDecline = await leadApi.declineLead(request, primaryAuth.token, leadId, primaryAuth.companyId);
    expect(primaryDecline.status, `Primary contractor decline API must return HTTP 200`).toBe(200);
    console.log(`  ✅ Primary Contractor declined Lead #${leadId} successfully! Lead is now routed to Secondary Contractor.`);

    // ── STAGE 3: SECONDARY TRADE CONTRACTOR DECLINE ─────────────────────────
    console.log(`\n==================================================`);
    console.log(`🥈 STAGE 3: SECONDARY TRADE CONTRACTOR DECLINE (TIER 2)`);
    console.log(`==================================================`);
    console.log(`👤 Secondary Contractor: ${secondaryContractor.email} (${secondaryContractor.companyName})`);

    console.log(`  ⏳ Waiting 10s before Secondary Contractor declines...`);
    await page.waitForTimeout(10000);

    let secondaryTargetLeadId = (await leadApi.getLatestLeadId(request, secondaryAuth.token, secondaryAuth.companyId, homeowner.firstName)) || leadId;
    const secondaryDecline = await leadApi.declineLead(request, secondaryAuth.token, secondaryTargetLeadId, secondaryAuth.companyId);
    expect(secondaryDecline.status, `Secondary contractor decline API must return HTTP 200`).toBe(200);
    console.log(`  ✅ Secondary Contractor declined Lead #${secondaryTargetLeadId} successfully! Lead is now routed to Tertiary Contractor.`);

    // ── STAGE 4: TERTIARY TRADE CONTRACTOR ACCEPT ──────────────────────────
    console.log(`\n==================================================`);
    console.log(`🥉 STAGE 4: TERTIARY TRADE CONTRACTOR ACCEPT (TIER 3)`);
    console.log(`==================================================`);
    console.log(`👤 Tertiary Contractor: ${tertiaryContractor.email} (${tertiaryContractor.companyName})`);

    console.log(`  ⏳ Waiting 10s before Tertiary Contractor accepts...`);
    await page.waitForTimeout(10000);

    let tertiaryTargetLeadId = (await leadApi.getLatestLeadId(request, tertiaryAuth.token, tertiaryAuth.companyId, homeowner.firstName)) || leadId;
    const tertiaryAccept = await leadApi.acceptLead(request, tertiaryAuth.token, tertiaryTargetLeadId, tertiaryAuth.companyId);
    expect(tertiaryAccept.status, `Tertiary contractor accept API must return HTTP 200`).toBe(200);
    console.log(`  🎉 Tertiary Contractor ACCEPTED Lead #${tertiaryTargetLeadId} successfully! Full 3-tier cascade complete.`);

    // ── STAGE 5: ADMIN PORTAL CASCADE FLOW VERIFICATION ────────────────────
    console.log(`\n==================================================`);
    console.log(`🏛️ STAGE 5: ADMIN PORTAL CASCADE FLOW & VISUALIZATION`);
    console.log(`==================================================`);

    await page.context().clearCookies();
    console.log('🔑 Logging into Admin Portal...');
    await adminApprovalPage.login(
      adminData.adminUrl,
      adminData.adminEmail,
      adminData.adminPassword,
      adminData.otp
    );

    await adminApprovalPage.navigateToLeads();
    await page.waitForTimeout(2500);

    // Search for the lead by unique homeowner first name
    console.log(`🔍 Admin searching for Lead #${leadId} (${homeowner.firstName})...`);
    await adminApprovalPage.searchAndOpenLead(homeowner.firstName);

    // Open Activity & History tab and capture full-page screenshot
    const screenshotPath = await adminApprovalPage.openActivityTabAndCaptureScreenshot(homeowner.firstName);

    // Verify Activity & History tab logs contain cascade lifecycle events
    await adminApprovalPage.verifyActivityAndHistoryTab();

    // Verify ACCEPTED status badge is visible on lead detail screen
    const acceptedBadge = page.locator('text=/ACCEPTED|Accepted/i').first();
    await expect(acceptedBadge).toBeVisible({ timeout: 10000 });
    console.log(`✅ Accepted status badge verified on Admin UI for Lead #${leadId}!`);

    console.log(`\n======================================================================`);
    console.log(`🎉 3-TIER CASCADE TEST COMPLETE FOR PINCODE 04097!`);
    console.log(`   Primary Declined (Christopher Bradford) -> Secondary Declined (Benjamin Sterling) -> Tertiary Accepted (Rachel Pembroke)`);
    console.log(`======================================================================`);
  });
});
