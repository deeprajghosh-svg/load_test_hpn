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
function generateMeaningfulHomeowner(zipCode: string = '10553') {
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
  const areaCode = '914'; // Westchester, NY standard area code
  const phone = `(${areaCode}) ${Math.floor(200 + Math.random() * 799)}-${Math.floor(1000 + Math.random() * 9000)}`;

  return {
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    propertyAddress,
    phone,
  };
}

test.describe('Pincode 10553 Referral Lead Creation & Multi-Tier Routing Cascade (Primary → Secondary → Tertiary)', () => {
  const leadApi = new LeadApiHelper();

  test('TC08: Create Referral Lead for Pincode 10553, Cascade API Routing & Admin Activity History Verification', async ({
    page,
    loginPage,
    referralLeadPage,
    adminApprovalPage,
    request,
  }) => {
    test.setTimeout(420000); // 7 minutes timeout for 1-min stage delays

    const pFile = path.resolve(process.cwd(), 'data/pincode-10553.json');
    if (!fs.existsSync(pFile)) {
      throw new Error(`File ${pFile} not found. Please ensure data/pincode-10553.json exists.`);
    }

    const pincodeData = JSON.parse(fs.readFileSync(pFile, 'utf-8'));
    const activeAccounts = (pincodeData.registeredAccounts || []).filter(
      (a: any) => a.email && a.status === 'Active Seat' && a.vettingCompleted
    );

    if (activeAccounts.length < 3) {
      throw new Error(`At least 3 active, vetted accounts required in data/pincode-10553.json. Found ${activeAccounts.length}.`);
    }

    const targetTrade = 'Basement Waterproofing';
    const primaryContractor = activeAccounts.find((a: any) => a.trade === targetTrade);
    const secondaryContractor = activeAccounts.find((a: any) => a.secondaryTrade === targetTrade && a.email !== primaryContractor?.email);
    const tertiaryContractor = activeAccounts.find(
      (a: any) => a.tertiaryTrade === targetTrade && a.email !== primaryContractor?.email && a.email !== secondaryContractor?.email
    );

    if (!primaryContractor || !secondaryContractor || !tertiaryContractor) {
      throw new Error(
        `Could not find 3-tier contractors for "${targetTrade}" in data/pincode-10553.json. Please ensure primary, secondary, and tertiary trades are configured.`
      );
    }

    // Pick Referrer Contractor (any active account distinct from Primary, Secondary, and Tertiary)
    const referrerAccount =
      activeAccounts.find(
        (a: any) => a.email !== primaryContractor.email && a.email !== secondaryContractor.email && a.email !== tertiaryContractor.email
      ) || activeAccounts[0];

    const targetTradeId = TRADE_ID_MAP[targetTrade] || 2;
    const targetZipCode = '10553';

    console.log(`\n📋 Pincode 10553 Dynamic 3-Tier Cascade Route Selected:`);
    console.log(`  🎯 Cascade Trade: "${targetTrade}" (Trade ID: ${targetTradeId})`);
    console.log(`  👤 Referrer: ${referrerAccount.email} (Primary Trade: "${referrerAccount.trade}")`);
    console.log(`  🥇 Primary Contractor: ${primaryContractor.email} (Primary Trade: "${primaryContractor.trade}")`);
    console.log(`  🥈 Secondary Contractor: ${secondaryContractor.email} (Secondary Trade: "${secondaryContractor.secondaryTrade}")`);
    console.log(`  🥉 Tertiary Contractor: ${tertiaryContractor.email} (Tertiary Trade: "${tertiaryContractor.tertiaryTrade}")`);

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

    const targetGroupId = referrerAuth.groupId || 2;

    // ── STAGE 1: SINGLE REFERRAL LEAD CREATION ─────────────────────────────
    console.log(`\n==================================================`);
    console.log(`🚀 STAGE 1: REFERRAL LEAD CREATION (PINCODE 10553)`);
    console.log(`==================================================`);
    console.log(`📋 Creating Referral Lead for homeowner: ${uniqueFirstName} ${uniqueLastName} (Trade: "${targetTrade}")`);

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
    console.log(`  📌 Target Lead ID for Primary Contractor: #${leadId}`);

    console.log(`  ⏳ Waiting 1 minute (60s) before Primary Contractor declines lead...`);
    await page.waitForTimeout(60000);

    const primaryDecline = await leadApi.declineLead(request, primaryAuth.token, leadId, primaryAuth.companyId);
    expect(primaryDecline.status, `Primary contractor decline API must return HTTP 200`).toBe(200);

    // ── STAGE 3: SECONDARY TRADE CONTRACTOR DECLINE ─────────────────────────
    console.log(`\n==================================================`);
    console.log(`🥈 STAGE 3: SECONDARY TRADE CONTRACTOR DECLINE`);
    console.log(`==================================================`);
    console.log(`👤 Secondary Contractor: ${secondaryContractor.email} (${secondaryContractor.companyName} - Company #${secondaryAuth.companyId})`);

    console.log(`  ⏳ Waiting 1 minute (60s) before Secondary Contractor declines lead...`);
    await page.waitForTimeout(60000);

    const secondaryTargetLeadId = (await leadApi.getLatestLeadId(request, secondaryAuth.token, secondaryAuth.companyId, leadInfo.firstName)) || leadId;
    const secondaryDecline = await leadApi.declineLead(request, secondaryAuth.token, secondaryTargetLeadId, secondaryAuth.companyId);
    expect(secondaryDecline.status, `Secondary contractor decline API must return HTTP 200`).toBe(200);

    // ── STAGE 4: TERTIARY TRADE CONTRACTOR ACCEPT ──────────────────────────
    console.log(`\n==================================================`);
    console.log(`🥉 STAGE 4: TERTIARY TRADE CONTRACTOR ACCEPT`);
    console.log(`==================================================`);
    console.log(`👤 Tertiary Contractor: ${tertiaryContractor.email} (${tertiaryContractor.companyName} - Company #${tertiaryAuth.companyId})`);

    console.log(`  ⏳ Waiting 1 minute (60s) before Tertiary Contractor accepts lead...`);
    await page.waitForTimeout(60000);

    const tertiaryTargetLeadId = (await leadApi.getLatestLeadId(request, tertiaryAuth.token, tertiaryAuth.companyId, leadInfo.firstName)) || leadId;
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

    // Navigate to Leads section
    await adminApprovalPage.navigateToLeads();

    // Search the created lead by unique homeowner first name in Admin Portal
    await adminApprovalPage.searchAndOpenLead(leadInfo.firstName);

    // Open Activity & History tab and capture screenshot
    const screenshotPath = await adminApprovalPage.openActivityTabAndCaptureScreenshot(leadInfo.firstName);

    // Verify Activity & History tab log items
    await adminApprovalPage.verifyActivityAndHistoryTab();

    console.log(`\n==================================================`);
    console.log(`🎉 FULL REFERRAL LEAD ROUTING CASCADE COMPLETE FOR PINCODE 10553!`);
    console.log(`Lead "${uniqueFirstName} ${uniqueLastName}" verified on Admin Activity & History Tab!`);
    console.log(`Screenshot saved to: ${screenshotPath}`);
    console.log(`==================================================`);
  });
});
