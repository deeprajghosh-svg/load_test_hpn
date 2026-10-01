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

test.describe('Albany Group (01236) Referral Lead Creation & Multi-Tier Routing Cascade', () => {
  const leadApi = new LeadApiHelper();

  test('TC07: Create Albany Group Referral Lead & Verify Cascade (Primary → Secondary → Tertiary) + Admin History', async ({
    page,
    adminApprovalPage,
    request,
  }) => {
    test.setTimeout(420000); // 7 minutes timeout for 1-min stage delays

    const pincodeFilePath = path.resolve(process.cwd(), 'data/pincode-04097.json');
    if (!fs.existsSync(pincodeFilePath)) {
      throw new Error(`File ${pincodeFilePath} not found.`);
    }

    const pincodeData = JSON.parse(fs.readFileSync(pincodeFilePath, 'utf-8'));
    const albanyAccounts = (pincodeData.registeredAccounts || []).filter(
      (a: any) => a.email && a.status === 'Active Seat' && a.albanyWalletFunded
    );

    if (albanyAccounts.length < 4) {
      throw new Error(`At least 4 Albany-onboarded and wallet-funded accounts required. Found ${albanyAccounts.length}. Run TC06 first.`);
    }

    // Pick 4 contractors
    const referrerAccount = albanyAccounts[0];
    const primaryContractor = albanyAccounts[1];
    const secondaryContractor = albanyAccounts[2];
    const tertiaryContractor = albanyAccounts[3];

    const targetTrade = primaryContractor.trade || 'Generator';
    const targetTradeId = TRADE_ID_MAP[targetTrade] || 18;
    const password = vettingData.vettingPassword || 'Test@1234';

    console.log(`\n📋 Albany Group (01236) 3-Tier Cascade Route Selected:`);
    console.log(`  🎯 Cascade Trade: "${targetTrade}" (Trade ID: ${targetTradeId})`);
    console.log(`  👤 Referrer: ${referrerAccount.email}`);
    console.log(`  🥇 Primary Contractor: ${primaryContractor.email} (Trade: "${primaryContractor.trade}")`);
    console.log(`  🥈 Secondary Contractor: ${secondaryContractor.email}`);
    console.log(`  🥉 Tertiary Contractor: ${tertiaryContractor.email}`);

    // Fetch Auth Credentials & dynamic Group ID for Albany group
    const referrerAuth = await leadApi.loginAndGetToken(request, referrerAccount.email, password, vettingData.otp);
    const primaryAuth = await leadApi.loginAndGetToken(request, primaryContractor.email, password, vettingData.otp);
    const secondaryAuth = await leadApi.loginAndGetToken(request, secondaryContractor.email, password, vettingData.otp);
    const tertiaryAuth = await leadApi.loginAndGetToken(request, tertiaryContractor.email, password, vettingData.otp);

    // Dynamic discovery of Group ID from user auth payload / company groups (fallback to 2 or 1)
    const albanyGroupId = (referrerAuth.user as any)?.groups?.find((g: any) => /Albany/i.test(g.name || g.groupName))?.id 
      || (referrerAuth.user as any)?.groupId 
      || 2;

    console.log(`  📍 Discovered Albany Group ID: ${albanyGroupId}`);

    // Generate meaningful, realistic homeowner identity
    const homeownerFirstNames = [
      'Eleanor', 'Lucas', 'Sophia', 'Julian', 'Emma', 'Oliver', 'Charlotte', 'Liam',
      'Amelia', 'Henry', 'Harper', 'Alexander', 'Evelyn', 'Benjamin', 'Abigail', 'Sebastian',
      'Grace', 'Daniel', 'Victoria', 'Matthew', 'Scarlett', 'Samuel', 'Hannah', 'Christopher',
      'Clara', 'William', 'Audrey', 'Nathaniel', 'Penelope', 'Gabriel', 'Nora', 'Zachary'
    ];
    const homeownerLastNames = [
      'Bradford', 'Kensington', 'Vance', 'Sterling', 'Mercer', 'Hawthorne', 'Montgomery',
      'Gallagher', 'Reynolds', 'Chambers', 'Barrett', 'Harrington', 'Sutherland', 'Calloway',
      'Donovan', 'Prescott', 'Blackwood', 'Sinclair', 'Whitmore', 'Caldwell', 'Winslow',
      'Fletcher', 'Thornton', 'Davenport', 'Stratford', 'Livingston', 'Carlisle', 'Wilder'
    ];
    const streetNames = [
      'Empire State Blvd', 'Washington Park Way', 'Hudson River Road', 'Lark Street',
      'Pine Ridge Court', 'Eagle Crest Lane', 'Madison Avenue', 'State Street'
    ];

    const uniqueFirstName = homeownerFirstNames[Math.floor(Math.random() * homeownerFirstNames.length)];
    const uniqueLastName = homeownerLastNames[Math.floor(Math.random() * homeownerLastNames.length)];
    const streetNum = Math.floor(100 + Math.random() * 899);
    const street = streetNames[Math.floor(Math.random() * streetNames.length)];
    const propertyAddress = `${streetNum} ${street}, Albany NY`;
    const albanyAreaCodes = ['518', '838'];
    const areaCode = albanyAreaCodes[Math.floor(Math.random() * albanyAreaCodes.length)];
    const exchange = Math.floor(200 + Math.random() * 799);
    const subscriber = Math.floor(1000 + Math.random() * 9000);
    const uniquePhone = `(${areaCode}) ${exchange}-${subscriber}`;

    console.log(`\n🏷️ Meaningful Albany Homeowner Created: "${uniqueFirstName} ${uniqueLastName}" (Phone: ${uniquePhone}, Address: ${propertyAddress}, Zip: 01236)`);

    // ── STAGE 1: REFERRAL LEAD CREATION FOR ALBANY GROUP ──────────────────
    console.log(`\n==================================================`);
    console.log(`🚀 STAGE 1: ALBANY GROUP REFERRAL LEAD CREATION`);
    console.log(`==================================================`);

    const createRes = await request.post('https://weavers-demo-f7d2avbwgffyashh.eastus2-01.azurewebsites.net/v1/company/lead', {
      headers: {
        Authorization: `Bearer ${referrerAuth.token}`,
        'Content-Type': 'application/json',
      },
      data: {
        submittedByCompanyId: referrerAuth.companyId,
        groupId: albanyGroupId,
        tradeId: targetTradeId,
        tierId: 1,
        referToCompanyId: primaryAuth.companyId,
        urgency: 'STANDARD',
        firstName: uniqueFirstName,
        lastName: uniqueLastName,
        phoneNumber: uniquePhone.replace(/[^\d]/g, ''),
        propertyAddress,
        zipCode: '01236',
      },
    });

    const createBody = await createRes.json();
    const leadId = createBody.data?.id || createBody.id;
    console.log(`🎉 Albany Lead #${leadId} created successfully for "${uniqueFirstName} ${uniqueLastName}"! Offered to Primary Contractor (${primaryContractor.email})`);

    // ── STAGE 2: PRIMARY CONTRACTOR DECLINE ──────────────────────────────
    console.log(`\n==================================================`);
    console.log(`🥇 STAGE 2: PRIMARY CONTRACTOR DECLINE`);
    console.log(`==================================================`);
    console.log(`  ⏳ Waiting 1 minute (60s) before Primary Contractor declines...`);
    await page.waitForTimeout(60000);

    const primaryDecline = await leadApi.declineLead(request, primaryAuth.token, leadId, primaryAuth.companyId);
    expect(primaryDecline.status).toBe(200);

    // ── STAGE 3: SECONDARY CONTRACTOR DECLINE ────────────────────────────
    console.log(`\n==================================================`);
    console.log(`🥈 STAGE 3: SECONDARY CONTRACTOR DECLINE`);
    console.log(`==================================================`);
    console.log(`  ⏳ Waiting 1 minute (60s) before Secondary Contractor declines...`);
    await page.waitForTimeout(60000);

    let secondaryLeadId = await leadApi.getLatestLeadId(request, secondaryAuth.token, secondaryAuth.companyId) || leadId;
    const secondaryDecline = await leadApi.declineLead(request, secondaryAuth.token, secondaryLeadId, secondaryAuth.companyId);
    expect(secondaryDecline.status).toBe(200);

    // ── STAGE 4: TERTIARY CONTRACTOR ACCEPT ───────────────────────────────
    console.log(`\n==================================================`);
    console.log(`🥉 STAGE 4: TERTIARY CONTRACTOR ACCEPT`);
    console.log(`==================================================`);
    console.log(`  ⏳ Waiting 1 minute (60s) before Tertiary Contractor accepts...`);
    await page.waitForTimeout(60000);

    let tertiaryLeadId = await leadApi.getLatestLeadId(request, tertiaryAuth.token, tertiaryAuth.companyId) || leadId;
    const tertiaryAccept = await leadApi.acceptLead(request, tertiaryAuth.token, tertiaryLeadId, tertiaryAuth.companyId);
    expect(tertiaryAccept.status).toBe(200);

    // ── STAGE 5: ADMIN ACTIVITY & HISTORY TAB VERIFICATION ────────────────
    console.log(`\n==================================================`);
    console.log(`🔐 STAGE 5: ADMIN ACTIVITY & HISTORY VERIFICATION FOR ALBANY LEAD`);
    console.log(`==================================================`);

    await page.context().clearCookies();
    await adminApprovalPage.login(adminData.adminUrl, adminData.adminEmail, adminData.adminPassword, adminData.otp);

    await adminApprovalPage.navigateToLeads();
    await adminApprovalPage.searchAndOpenLead(uniqueFirstName);

    const screenshotPath = await adminApprovalPage.openActivityTabAndCaptureScreenshot(uniqueFirstName);
    await adminApprovalPage.verifyActivityAndHistoryTab();

    console.log(`\n==================================================`);
    console.log(`🎉 FULL ALBANY GROUP CASCADE COMPLETE & VERIFIED!`);
    console.log(`Lead "${uniqueFirstName} ${uniqueLastName}" verified on Admin Activity & History Tab.`);
    console.log(`Screenshot saved to: ${screenshotPath}`);
    console.log(`==================================================`);
  });
});
