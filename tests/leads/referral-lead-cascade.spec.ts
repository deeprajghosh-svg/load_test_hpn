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
 * Generates a realistic, meaningful homeowner profile (Full Name, Address, Phone)
 */
function generateMeaningfulHomeowner(zipCode: string = '03282') {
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
  const areaCode = '603'; // New Hampshire standard area code
  const phone = `(${areaCode}) ${Math.floor(200 + Math.random() * 799)}-${Math.floor(1000 + Math.random() * 9000)}`;

  return {
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    propertyAddress,
    phone,
  };
}

test.describe('Referral Lead Creation & Multi-Tier Routing Cascade (Primary → Secondary → Tertiary)', () => {
  const leadApi = new LeadApiHelper();

  test('TC05: Create Referral Lead with Unique Names, Cascade API Routing & Admin Cascade Visualization Verification', async ({
    page,
    loginPage,
    referralLeadPage,
    adminApprovalPage,
    request,
  }) => {
    test.setTimeout(420000); // 7 minutes timeout for 1-min stage delays

    // Load active accounts from available pincode files (03282, 04097, 10553, etc.)
    const pincodeFiles = [
      path.resolve(process.cwd(), 'data/pincode-03282.json'),
      path.resolve(process.cwd(), 'data/pincode-04097.json'),
      path.resolve(process.cwd(), 'data/pincode-10553.json'),
    ];

    let pincodeData: any = {};
    let activeAccounts: any[] = [];
    let targetTrade = '';
    let primaryContractor: any = null;
    let secondaryContractor: any = null;
    let tertiaryContractor: any = null;

    for (const pFile of pincodeFiles) {
      if (!fs.existsSync(pFile)) continue;
      const data = JSON.parse(fs.readFileSync(pFile, 'utf-8'));
      const accounts = (data.registeredAccounts || []).filter(
        (a: any) => a.email && a.status === 'Active Seat' && a.vettingCompleted
      );
      if (accounts.length < 3) continue;

      const availableTrades: string[] = data.registeredTrades || [];
      const allTradeNames = new Set<string>(availableTrades);
      accounts.forEach((a: any) => {
        if (a.trade) allTradeNames.add(a.trade);
        if (a.secondaryTrade) allTradeNames.add(a.secondaryTrade);
        if (a.tertiaryTrade) allTradeNames.add(a.tertiaryTrade);
      });

      for (const tradeName of Array.from(allTradeNames)) {
        const pCand = accounts.find((a: any) => a.trade === tradeName);
        const sCand = accounts.find((a: any) => a.secondaryTrade === tradeName && a.email !== pCand?.email);
        const tCand = accounts.find((a: any) => a.tertiaryTrade === tradeName && a.email !== pCand?.email && a.email !== sCand?.email);

        if (pCand && sCand && tCand) {
          targetTrade = tradeName;
          primaryContractor = pCand;
          secondaryContractor = sCand;
          tertiaryContractor = tCand;
          pincodeData = data;
          activeAccounts = accounts;
          console.log(`📍 Found 3-tier cascade coverage in ${path.basename(pFile)} for trade: "${tradeName}"`);
          break;
        }
      }
      if (targetTrade) break;
    }

    if (!targetTrade || !primaryContractor || !secondaryContractor || !tertiaryContractor) {
      throw new Error(
        `No trade across pincode files has full 3-tier coverage (Primary, Secondary, and Tertiary). Please ensure at least one trade is configured across primary, secondary, and tertiary account fields in data/pincode-*.json.`
      );
    }

    // Pick Referrer Contractor (any active account distinct from Primary, Secondary, and Tertiary)
    const referrerAccount = activeAccounts.find(
      (a: any) => a.email !== primaryContractor.email && a.email !== secondaryContractor.email && a.email !== tertiaryContractor.email
    ) || activeAccounts[activeAccounts.length - 1];

    const targetTradeId = TRADE_ID_MAP[targetTrade] || 9;

    console.log(`\n📋 Dynamic 3-Tier Cascade Route Selected:`);
    console.log(`  🎯 Cascade Trade: "${targetTrade}" (Trade ID: ${targetTradeId})`);
    console.log(`  👤 Referrer: ${referrerAccount.email} (Primary Trade: "${referrerAccount.trade}")`);
    console.log(`  🥇 Primary Contractor: ${primaryContractor.email} (Primary Trade: "${primaryContractor.trade}")`);
    console.log(`  🥈 Secondary Contractor: ${secondaryContractor.email} (Secondary Trade: "${secondaryContractor.secondaryTrade}")`);
    console.log(`  🥉 Tertiary Contractor: ${tertiaryContractor.email} (Tertiary Trade: "${tertiaryContractor.tertiaryTrade}")`);

    const targetZipCode = pincodeData.pincode || '03282';
    // Generate meaningful, realistic homeowner identity
    const homeowner = generateMeaningfulHomeowner(targetZipCode);
    const uniqueFirstName = homeowner.firstName;
    const uniqueLastName = homeowner.lastName;
    const uniquePhone = homeowner.phone;
    const propertyAddress = `${homeowner.propertyAddress}, Zip ${targetZipCode}`;

    console.log(`\n🏷️ Meaningful Homeowner Created: "${uniqueFirstName} ${uniqueLastName}" (Phone: ${uniquePhone}, Address: ${propertyAddress})`);

    const password = vettingData.vettingPassword;

    // Fetch Auth Credentials (Tokens & Company IDs) via API for all roles
    const referrerAuth = await leadApi.loginAndGetToken(request, referrerAccount.email, password, vettingData.otp);
    const primaryAuth = await leadApi.loginAndGetToken(request, primaryContractor.email, password, vettingData.otp);
    const secondaryAuth = await leadApi.loginAndGetToken(request, secondaryContractor.email, password, vettingData.otp);
    const tertiaryAuth = await leadApi.loginAndGetToken(request, tertiaryContractor.email, password, vettingData.otp);

    // ── STAGE 1: SINGLE REFERRAL LEAD CREATION ─────────────────────────────
    console.log(`\n==================================================`);
    console.log(`🚀 STAGE 1: SINGLE REFERRAL LEAD CREATION`);
    console.log(`==================================================`);
    console.log(`📋 Creating single Referral Lead for homeowner: ${uniqueFirstName} ${uniqueLastName} (Trade: "${targetTrade}")`);

    const targetGroupId = referrerAuth.groupId || (targetZipCode === '04097' ? 1 : 2);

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
        firstName: uniqueFirstName,
        lastName: uniqueLastName,
        phoneNumber: uniquePhone.replace(/[^\d]/g, ''),
        propertyAddress,
        zipCode: targetZipCode,
      },
    });
    const createBody = await createRes.json().catch(() => ({}));
    if (!createRes.ok()) {
      console.error(`❌ Failed to create lead: HTTP ${createRes.status()} - ${JSON.stringify(createBody)}`);
    }
    const leadId = createBody.data?.id || createBody.id;
    expect(leadId, `Lead ID must be returned by create API: ${JSON.stringify(createBody)}`).toBeDefined();
    const leadInfo = { firstName: uniqueFirstName, lastName: uniqueLastName, phone: uniquePhone };
    console.log(`🎉 Single Lead #${leadId} created successfully for "${uniqueFirstName} ${uniqueLastName}" and offered to Primary Contractor (${primaryContractor.companyName} - Company #${primaryAuth.companyId})`);

    // ── STAGE 2: PRIMARY TRADE CONTRACTOR DECLINE ───────────────────────────
    console.log(`\n==================================================`);
    console.log(`🥇 STAGE 2: PRIMARY TRADE CONTRACTOR DECLINE`);
    console.log(`==================================================`);
    console.log(`👤 Primary Contractor: ${primaryContractor.email} (${primaryContractor.companyName} - Company #${primaryAuth.companyId})`);

    const primaryTargetLeadId = leadId;
    console.log(`  📌 Target Lead ID for Primary Contractor: #${primaryTargetLeadId}`);

    console.log(`  ⏳ Waiting 1 minute (60s) before Primary Contractor declines lead...`);
    await page.waitForTimeout(60000);

    const primaryDecline = await leadApi.declineLead(request, primaryAuth.token, primaryTargetLeadId, primaryAuth.companyId);
    expect(primaryDecline.status, `Primary contractor decline API must return HTTP 200`).toBe(200);

    // ── STAGE 3: SECONDARY TRADE CONTRACTOR DECLINE ─────────────────────────
    console.log(`\n==================================================`);
    console.log(`🥈 STAGE 3: SECONDARY TRADE CONTRACTOR DECLINE`);
    console.log(`==================================================`);
    console.log(`👤 Secondary Contractor: ${secondaryContractor.email} (${secondaryContractor.companyName} - Company #${secondaryAuth.companyId})`);

    console.log(`  ⏳ Waiting 1 minute (60s) before Secondary Contractor declines lead...`);
    await page.waitForTimeout(60000);

    let secondaryTargetLeadId = (await leadApi.getLatestLeadId(request, secondaryAuth.token, secondaryAuth.companyId, leadInfo.firstName)) || leadId;

    const secondaryDecline = await leadApi.declineLead(request, secondaryAuth.token, secondaryTargetLeadId, secondaryAuth.companyId);
    expect(secondaryDecline.status, `Secondary contractor decline API must return HTTP 200`).toBe(200);

    // ── STAGE 4: TERTIARY TRADE CONTRACTOR ACCEPT ──────────────────────────
    console.log(`\n==================================================`);
    console.log(`🥉 STAGE 4: TERTIARY TRADE CONTRACTOR ACCEPT`);
    console.log(`==================================================`);
    console.log(`👤 Tertiary Contractor: ${tertiaryContractor.email} (${tertiaryContractor.companyName} - Company #${tertiaryAuth.companyId})`);

    console.log(`  ⏳ Waiting 1 minute (60s) before Tertiary Contractor accepts lead...`);
    await page.waitForTimeout(60000);

    let tertiaryTargetLeadId = (await leadApi.getLatestLeadId(request, tertiaryAuth.token, tertiaryAuth.companyId, leadInfo.firstName)) || leadId;

    const tertiaryAccept = await leadApi.acceptLead(request, tertiaryAuth.token, tertiaryTargetLeadId, tertiaryAuth.companyId);
    expect(tertiaryAccept.status, `Tertiary contractor accept API must return HTTP 200`).toBe(200);

    // ── STAGE 5: ADMIN ACTIVITY & HISTORY TAB VERIFICATION ───────────────────
    console.log(`\n==================================================`);
    console.log(`🔐 STAGE 5: ADMIN ACTIVITY & HISTORY TAB VERIFICATION`);
    console.log(`==================================================`);

    await page.context().clearCookies();
    console.log('🔑 Logging into Admin Portal...');
    await adminApprovalPage.login(
      adminData.adminUrl,
      adminData.adminEmail,
      adminData.adminPassword,
      adminData.otp
    );

    // Navigate to Leads section using //span[normalize-space()='Leads']
    await adminApprovalPage.navigateToLeads();

    // Search the created lead by unique homeowner first name in Admin Portal
    await adminApprovalPage.searchAndOpenLead(leadInfo.firstName);

    // Open tab //span[contains(text(),'Activity & History')] and capture screenshot
    const screenshotPath = await adminApprovalPage.openActivityTabAndCaptureScreenshot(leadInfo.firstName);

    // Verify Activity & History tab log items
    await adminApprovalPage.verifyActivityAndHistoryTab();

    console.log(`\n==================================================`);
    console.log(`🎉 FULL REFERRAL LEAD ROUTING CASCADE COMPLETE & ACTIVITY HISTORY VERIFIED!`);
    console.log(`Lead "${uniqueFirstName} ${uniqueLastName}" verified on Admin Activity & History Tab!`);
    console.log(`Screenshot saved to: ${screenshotPath}`);
    console.log(`==================================================`);
  });
});
