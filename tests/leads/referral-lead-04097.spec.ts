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

/**
 * Generates a realistic, meaningful homeowner profile (Full Name, Address, Phone)
 */
function generateMeaningfulHomeowner(zipCode: string = '04097') {
  const firstNames = [
    'Eleanor', 'Lucas', 'Sophia', 'Julian', 'Emma', 'Oliver', 'Charlotte', 'Liam',
    'Amelia', 'Henry', 'Harper', 'Alexander', 'Evelyn', 'Benjamin', 'Abigail', 'Sebastian',
    'Grace', 'Daniel', 'Victoria', 'Matthew', 'Scarlett', 'Samuel', 'Hannah', 'Christopher',
    'Clara', 'William', 'Audrey', 'Nathaniel', 'Penelope', 'Gabriel', 'Nora', 'Zachary'
  ];

  const lastNames = [
    'Mercer', 'Vance', 'Winslow', 'Sterling', 'Blackwood', 'Sinclair', 'Fairfax', 'Montgomery',
    'Kensington', 'Thornton', 'Bradford', 'Ellington', 'Harrington', 'Pembroke', 'Prescott', 'Caldwell',
    'Langdon', 'Ashford', 'Wakefield', 'Whitmore', 'Chamberlain', 'Stafford', 'Donovan', 'Everett'
  ];

  const streetNames = [
    'Oakridge Lane', 'Heritage Way', 'Maple Crest Drive', 'Pine Valley Court',
    'Meadowview Terrace', 'Cedar Ridge Circle', 'Highland Park Avenue', 'Willow Brook Path',
    'Sunset Ridge Road', 'Autumn Woods Way', 'Timberland Trail', 'Stonebridge Crossing'
  ];

  const firstName = firstNames[Math.floor(Math.random() * firstNames.length)];
  const lastName = lastNames[Math.floor(Math.random() * lastNames.length)];
  const street = streetNames[Math.floor(Math.random() * streetNames.length)];
  const streetNum = Math.floor(100 + Math.random() * 899);
  const propertyAddress = `${streetNum} ${street}`;
  const areaCode = '207'; // Maine standard area code
  const exchange = Math.floor(200 + Math.random() * 799);
  const subscriber = Math.floor(1000 + Math.random() * 9000);
  const phone = `(${areaCode}) ${exchange}-${subscriber}`;

  return {
    firstName,
    lastName,
    propertyAddress,
    phone,
    rawPhone: `${areaCode}${exchange}${subscriber}`,
    zipCode,
  };
}

test.describe('Pincode 04097 Direct Referral Lead Tests (No Cascade — Accept, Decline, Dispute)', () => {
  const leadApi = new LeadApiHelper();
  const targetZipCode = '04097';
  const targetTrade = 'Countertops — Marble, Granite, Solid Surface';
  const targetTradeId = TRADE_ID_MAP[targetTrade] || 10;
  const password = vettingData.vettingPassword;

  // Load active accounts from data/pincode-04097.json
  const pFile = path.resolve(process.cwd(), 'data/pincode-04097.json');
  const pincodeData = JSON.parse(fs.readFileSync(pFile, 'utf-8'));
  const activeAccounts = (pincodeData.registeredAccounts || []).filter(
    (a: any) => a.email && a.status === 'Active Seat' && a.vettingCompleted
  );

  if (activeAccounts.length < 2) {
    throw new Error(`At least 2 active, vetted accounts required in ${path.basename(pFile)}. Found ${activeAccounts.length}.`);
  }

  // Primary Contractor: Contractor whose primary trade matches target trade
  const primaryContractor =
    activeAccounts.find((a: any) => a.trade === targetTrade) ||
    activeAccounts.find((a: any) => a.email === 't1807@yopmail.com') ||
    activeAccounts[1];

  // Referrer: Distinct active contractor in 04097
  const referrerAccount =
    activeAccounts.find((a: any) => a.email !== primaryContractor.email) ||
    activeAccounts[0];

  test.beforeAll(async () => {
    console.log(`\n==================================================`);
    console.log(`📋 Pincode 04097 Direct Referral Test Configuration:`);
    console.log(`  📍 Zip Code: ${targetZipCode}`);
    console.log(`  🎯 Target Trade: "${targetTrade}" (Trade ID: ${targetTradeId})`);
    console.log(`  👤 Referrer: ${referrerAccount.email} (${referrerAccount.companyName})`);
    console.log(`  🥇 Primary Contractor: ${primaryContractor.email} (${primaryContractor.companyName})`);
    console.log(`==================================================`);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST CASE 1: REFERRAL LEAD CREATION & DIRECT ACCEPTANCE
  // ─────────────────────────────────────────────────────────────────────────────
  test('TC01: Create & Accept Referral Lead for Pincode 04097', async ({ request }) => {
    test.setTimeout(120000);

    console.log(`\n==================================================`);
    console.log(`🚀 TC01: REFERRAL LEAD CREATION & ACCEPTANCE`);
    console.log(`==================================================`);

    // 1. Authenticate Referrer and Primary Contractor
    const refAuth = await leadApi.loginAndGetToken(request, referrerAccount.email, password, vettingData.otp);
    const primAuth = await leadApi.loginAndGetToken(request, primaryContractor.email, password, vettingData.otp);

    // 2. Generate homeowner
    const homeowner = generateMeaningfulHomeowner(targetZipCode);
    console.log(`🏷️ Homeowner: "${homeowner.firstName} ${homeowner.lastName}" (Phone: ${homeowner.phone}, Address: ${homeowner.propertyAddress})`);

    // 3. Referrer creates lead directly offered to Primary Contractor
    console.log(`📋 Referrer (${referrerAccount.email}) creating lead directly for Primary (${primaryContractor.email})...`);
    const createRes = await request.post('https://weavers-demo-f7d2avbwgffyashh.eastus2-01.azurewebsites.net/v1/company/lead', {
      headers: {
        Authorization: `Bearer ${refAuth.token}`,
        'Content-Type': 'application/json',
      },
      data: {
        submittedByCompanyId: refAuth.companyId,
        groupId: refAuth.groupId || 20,
        tradeId: targetTradeId,
        tierId: 1,
        referToCompanyId: primAuth.companyId,
        urgency: 'STANDARD',
        firstName: homeowner.firstName,
        lastName: homeowner.lastName,
        phoneNumber: homeowner.rawPhone,
        propertyAddress: homeowner.propertyAddress,
        zipCode: targetZipCode,
      },
    });

    const createBody = await createRes.json();
    if (!createRes.ok()) {
      console.error(`❌ Failed to create lead: HTTP ${createRes.status()} - ${JSON.stringify(createBody)}`);
    }
    expect(createRes.status(), `Lead create API must return HTTP 201/200`).toBeLessThan(300);

    const leadId = createBody.data?.id || createBody.id;
    expect(leadId, `Lead ID must be generated`).toBeDefined();
    console.log(`🎉 Lead #${leadId} created successfully and offered to Primary Contractor (${primaryContractor.companyName} - Company #${primAuth.companyId})`);

    // 4. Primary Contractor accepts the lead
    console.log(`\n🥇 Primary Contractor accepting lead #${leadId}...`);
    const acceptRes = await leadApi.acceptLead(request, primAuth.token, leadId, primAuth.companyId);
    expect(acceptRes.status, `Accept API must return HTTP 200`).toBe(200);
    expect(acceptRes.body.data?.lead?.status || acceptRes.body.status, `Lead status must be ACCEPTED`).toBe('ACCEPTED');

    console.log(`\n==================================================`);
    console.log(`✅ TC01 SUCCESS: Lead #${leadId} was created and accepted by Primary Contractor!`);
    console.log(`==================================================`);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST CASE 2: REFERRAL LEAD CREATION & DIRECT DECLINE
  // ─────────────────────────────────────────────────────────────────────────────
  test('TC02: Create & Decline Referral Lead for Pincode 04097', async ({ request }) => {
    test.setTimeout(120000);

    console.log(`\n==================================================`);
    console.log(`🚀 TC02: REFERRAL LEAD CREATION & DECLINE`);
    console.log(`==================================================`);

    // 1. Authenticate Referrer and Primary Contractor
    const refAuth = await leadApi.loginAndGetToken(request, referrerAccount.email, password, vettingData.otp);
    const primAuth = await leadApi.loginAndGetToken(request, primaryContractor.email, password, vettingData.otp);

    // 2. Generate homeowner
    const homeowner = generateMeaningfulHomeowner(targetZipCode);
    console.log(`🏷️ Homeowner: "${homeowner.firstName} ${homeowner.lastName}" (Phone: ${homeowner.phone}, Address: ${homeowner.propertyAddress})`);

    // 3. Referrer creates lead directly offered to Primary Contractor
    console.log(`📋 Referrer (${referrerAccount.email}) creating lead directly for Primary (${primaryContractor.email})...`);
    const createRes = await request.post('https://weavers-demo-f7d2avbwgffyashh.eastus2-01.azurewebsites.net/v1/company/lead', {
      headers: {
        Authorization: `Bearer ${refAuth.token}`,
        'Content-Type': 'application/json',
      },
      data: {
        submittedByCompanyId: refAuth.companyId,
        groupId: refAuth.groupId || 20,
        tradeId: targetTradeId,
        tierId: 1,
        referToCompanyId: primAuth.companyId,
        urgency: 'STANDARD',
        firstName: homeowner.firstName,
        lastName: homeowner.lastName,
        phoneNumber: homeowner.rawPhone,
        propertyAddress: homeowner.propertyAddress,
        zipCode: targetZipCode,
      },
    });

    const createBody = await createRes.json();
    if (!createRes.ok()) {
      console.error(`❌ Failed to create lead: HTTP ${createRes.status()} - ${JSON.stringify(createBody)}`);
    }
    expect(createRes.status(), `Lead create API must return HTTP 201/200`).toBeLessThan(300);

    const leadId = createBody.data?.id || createBody.id;
    expect(leadId, `Lead ID must be generated`).toBeDefined();
    console.log(`🎉 Lead #${leadId} created successfully and offered to Primary Contractor (${primaryContractor.companyName} - Company #${primAuth.companyId})`);

    // 4. Primary Contractor declines the lead
    console.log(`\n❌ Primary Contractor declining lead #${leadId}...`);
    const declineRes = await leadApi.declineLead(request, primAuth.token, leadId, primAuth.companyId);
    expect(declineRes.status, `Decline API must return HTTP 200`).toBe(200);

    console.log(`\n==================================================`);
    console.log(`✅ TC02 SUCCESS: Lead #${leadId} was created and declined by Primary Contractor!`);
    console.log(`==================================================`);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // TEST CASE 3: REFERRAL LEAD CREATION, ACCEPTANCE & CONTRACTOR DISPUTE
  // ─────────────────────────────────────────────────────────────────────────────
  test('TC03: Create, Accept & Contractor Dispute Referral Lead for Pincode 04097', async ({ request }) => {
    test.setTimeout(120000);

    console.log(`\n==================================================`);
    console.log(`🚀 TC03: REFERRAL LEAD CREATION, ACCEPTANCE & CONTRACTOR DISPUTE`);
    console.log(`==================================================`);

    // 1. Authenticate Referrer and Primary Contractor
    const refAuth = await leadApi.loginAndGetToken(request, referrerAccount.email, password, vettingData.otp);
    const primAuth = await leadApi.loginAndGetToken(request, primaryContractor.email, password, vettingData.otp);

    // 2. Fetch available dispute reasons
    const disputeReasons = await leadApi.getDisputeReasons(request, primAuth.token);
    const selectedReason = disputeReasons[0] || { id: 1, reason: 'UNABLE_TO_QUOTE' };
    console.log(`📋 Selected Dispute Reason: ID #${selectedReason.id} ("${selectedReason.reason || 'UNABLE_TO_QUOTE'}")`);

    // 3. Generate homeowner
    const homeowner = generateMeaningfulHomeowner(targetZipCode);
    console.log(`🏷️ Homeowner: "${homeowner.firstName} ${homeowner.lastName}" (Phone: ${homeowner.phone}, Address: ${homeowner.propertyAddress})`);

    // 4. Referrer creates lead directly offered to Primary Contractor
    console.log(`📋 Referrer (${referrerAccount.email}) creating lead directly for Primary (${primaryContractor.email})...`);
    const createRes = await request.post('https://weavers-demo-f7d2avbwgffyashh.eastus2-01.azurewebsites.net/v1/company/lead', {
      headers: {
        Authorization: `Bearer ${refAuth.token}`,
        'Content-Type': 'application/json',
      },
      data: {
        submittedByCompanyId: refAuth.companyId,
        groupId: refAuth.groupId || 20,
        tradeId: targetTradeId,
        tierId: 1,
        referToCompanyId: primAuth.companyId,
        urgency: 'STANDARD',
        firstName: homeowner.firstName,
        lastName: homeowner.lastName,
        phoneNumber: homeowner.rawPhone,
        propertyAddress: homeowner.propertyAddress,
        zipCode: targetZipCode,
      },
    });

    const createBody = await createRes.json();
    if (!createRes.ok()) {
      console.error(`❌ Failed to create lead: HTTP ${createRes.status()} - ${JSON.stringify(createBody)}`);
    }
    expect(createRes.status(), `Lead create API must return HTTP 201/200`).toBeLessThan(300);

    const leadId = createBody.data?.id || createBody.id;
    expect(leadId, `Lead ID must be generated`).toBeDefined();
    console.log(`🎉 Lead #${leadId} created successfully and offered to Primary Contractor (${primaryContractor.companyName} - Company #${primAuth.companyId})`);

    // 5. Primary Contractor accepts the lead
    console.log(`\n🥇 Primary Contractor accepting lead #${leadId}...`);
    const acceptRes = await leadApi.acceptLead(request, primAuth.token, leadId, primAuth.companyId);
    expect(acceptRes.status, `Accept API must return HTTP 200`).toBe(200);
    expect(acceptRes.body.data?.lead?.status || acceptRes.body.status, `Lead status must be ACCEPTED`).toBe('ACCEPTED');
    console.log(`  ✅ Lead #${leadId} is in ACCEPTED status`);

    // 6. Primary Contractor disputes the accepted lead
    console.log(`\n⚖️ Primary Contractor disputing lead #${leadId}...`);
    const disputeRes = await leadApi.disputeLeadAsContractor(
      request,
      primAuth.token,
      leadId,
      primAuth.companyId!,
      selectedReason.id,
      'Homeowner unreachable'
    );

    expect(disputeRes.status, `Contractor dispute API must return HTTP 200`).toBe(200);
    const updatedLead = disputeRes.body.data?.lead || disputeRes.body.data || disputeRes.body;
    expect(updatedLead.status, `Lead status must be DISPUTED`).toBe('DISPUTED');
    console.log(`  🎉 Lead #${leadId} status successfully transitioned to DISPUTED (Dispute ID: ${updatedLead.disputeId || 'N/A'})`);

    console.log(`\n==================================================`);
    console.log(`✅ TC03 SUCCESS: Lead #${leadId} was created, accepted, and successfully disputed by Primary Contractor!`);
    console.log(`==================================================`);
  });
});
