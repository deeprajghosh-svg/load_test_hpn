import { test, expect, request } from '@playwright/test';
import { LeadApiHelper } from '../../helpers/lead-api.helper';
import {
  ensureGroupsInitialized,
  getAllActiveContractors,
  getGroupIndex,
  getGroupData
} from '../../utils/group-allocator';

const BASE_URL = process.env.BASE_URL || 'https://backend-api-a5c3evhccbhqbsfj.a03.azurefd.net';
const CONTRACTOR_PASSWORD = process.env.TEST_PASSWORD || 'Test@1234';
const STATIC_OTP = process.env.TEST_OTP || '733702';

test.describe('Final Pipeline 2: Group-Wise Lead Lifecycle & Swagger Verification', () => {
  test.setTimeout(180000); // 3 minutes

  test('Execute Random Trade Lead Lifecycle (Accept / Decline / Dispute) & verify via Swagger endpoints', async () => {
    ensureGroupsInitialized();
    console.log(`\n===============================================================`);
    console.log(`🚀 STARTING FINAL PIPELINE 2: LEAD LIFECYCLE & SWAGGER VERIFY`);
    console.log(`===============================================================`);

    const apiContext = await request.newContext();
    const leadHelper = new LeadApiHelper(BASE_URL);

    // 1. Get active contractors from group data
    const activeContractors = getAllActiveContractors();
    console.log(`Found ${activeContractors.length} active contractors across all groups.`);

    if (activeContractors.length < 2) {
      throw new Error(`Found only ${activeContractors.length} active contractor(s) in data/groups/. Please run tests/final-tests/1-contractor-activation.spec.ts first to activate contractors on this new server environment.`);
    }

    // Pick Contractor A (Submitting Lead) and Contractor B (Receiving Lead)
    const contractorA = activeContractors[0].contractor;
    const contractorB = activeContractors[1].contractor;

    console.log(`\nContractor A (Creator):  ${contractorA.fullName} (${contractorA.email})`);
    console.log(`Contractor B (Receiver): ${contractorB.fullName} (${contractorB.email})`);

    // 2. Login Contractor A and Contractor B to get auth tokens
    console.log('\n🔐 Authenticating contractors via API...');
    const authA = await leadHelper.loginAndGetToken(apiContext, contractorA.email, CONTRACTOR_PASSWORD, STATIC_OTP);
    const authB = await leadHelper.loginAndGetToken(apiContext, contractorB.email, CONTRACTOR_PASSWORD, STATIC_OTP);

    const companyAId = Number(authA.companyId || 1);
    const companyBId = Number(authB.companyId || 2);
    const groupId = Number(authA.groupId || authB.groupId || 1);

    console.log(`  Contractor A Token OK (Company ID: ${companyAId}, Group ID: ${groupId})`);
    console.log(`  Contractor B Token OK (Company ID: ${companyBId})`);

    // Retrieve groupTradeId for Contractor B to query Swagger endpoints
    console.log('\n🔍 Fetching group trade info for Contractor B...');
    let groupTradeBId = 1;
    try {
      const groupMgmtB = await leadHelper.getGroupManagement(apiContext, authB.token);
      const trades = groupMgmtB?.trades || groupMgmtB?.groupTrades || groupMgmtB?.items || (Array.isArray(groupMgmtB) ? groupMgmtB : []);
      if (trades.length > 0 && (trades[0].id || trades[0].groupTradeId)) {
        groupTradeBId = trades[0].groupTradeId || trades[0].id;
      }
      console.log(`  Contractor B groupTradeId: ${groupTradeBId}`);
    } catch (e: any) {
      console.log(`  Note on groupTradeId fetch: ${e.message}, using default: ${groupTradeBId}`);
    }

    // 3. Create a Referral Lead with Random Trade (1 to 20)
    const randomTradeId = Math.floor(Math.random() * 20) + 1;
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const homeownerName = `Homeowner Test ${randomNum}`;

    console.log(`\n📝 Contractor A creating lead with Trade ID #${randomTradeId} targeted at Contractor B...`);
    const createRes = await leadHelper.createLead(apiContext, authA.token, {
      submittedByCompanyId: companyAId,
      groupId,
      tradeId: randomTradeId,
      referToCompanyId: companyBId,
      urgency: 'URGENT',
      firstName: 'Test',
      lastName: `Homeowner ${randomNum}`,
      phoneNumber: `555123${randomNum}`,
      propertyAddress: `${randomNum} Maple Avenue`,
      zipCode: contractorA.pincode || '04097',
      additionalDetails: 'Automated test referral lead for lifecycle verification'
    });

    const leadId = createRes.body?.data?.id || createRes.body?.id || createRes.body?.data?.leadId;
    console.log(`  Target Lead ID: ${leadId}`);

    // 4. Verify in Swagger endpoint: GET /v1/company/lead/created-list
    console.log('\n===============================================================');
    console.log('🔍 SWAGGER VERIFICATION: GET /v1/company/lead/created-list');
    console.log('===============================================================');
    const createdListRes = await leadHelper.getCreatedList(apiContext, authA.token, companyAId, groupTradeBId);
    console.log(`Created List API Status: ${createdListRes.status}`);
    expect([200, 201]).toContain(createdListRes.status);

    // 5. Verify in Swagger endpoint: GET /v1/company/lead/received-list
    console.log('\n===============================================================');
    console.log('🔍 SWAGGER VERIFICATION: GET /v1/company/lead/received-list');
    console.log('===============================================================');
    const receivedListRes = await leadHelper.getReceivedList(apiContext, authB.token, companyBId, groupTradeBId);
    console.log(`Received List API Status: ${receivedListRes.status}`);
    expect([200, 201]).toContain(receivedListRes.status);

    // 6. Execute Random Action: ACCEPT, DECLINE, or DISPUTE
    const actions = ['ACCEPT', 'DECLINE', 'DISPUTE'] as const;
    const chosenAction = actions[Math.floor(Math.random() * actions.length)];

    console.log(`\n===============================================================`);
    console.log(`⚡ EXECUTING RANDOM LIFECYCLE ACTION: "${chosenAction}"`);
    console.log(`===============================================================`);

    if (chosenAction === 'ACCEPT') {
      console.log(`Contractor B accepting lead #${leadId || 'latest'}...`);
      const targetId = leadId || await leadHelper.getLatestLeadId(apiContext, authB.token, companyBId);
      if (targetId) {
        const acceptRes = await leadHelper.acceptLead(apiContext, authB.token, targetId, companyBId);
        expect([200, 201]).toContain(acceptRes.status);

        // Verify in Swagger endpoint: GET /v1/company/lead/accepted-list
        console.log('\n===============================================================');
        console.log('🔍 SWAGGER VERIFICATION: GET /v1/company/lead/accepted-list');
        console.log('===============================================================');
        const acceptedListRes = await leadHelper.getAcceptedList(apiContext, authB.token, companyBId, groupTradeBId);
        console.log(`Accepted List API Status: ${acceptedListRes.status}`);
        expect([200, 201]).toContain(acceptedListRes.status);
      }
    } else if (chosenAction === 'DECLINE') {
      console.log(`Contractor B declining lead #${leadId || 'latest'}...`);
      const targetId = leadId || await leadHelper.getLatestLeadId(apiContext, authB.token, companyBId);
      if (targetId) {
        const declineRes = await leadHelper.declineLead(apiContext, authB.token, targetId, companyBId);
        expect([200, 201]).toContain(declineRes.status);
      }
    } else if (chosenAction === 'DISPUTE') {
      console.log(`Contractor B accepting lead #${leadId || 'latest'} then disputing it...`);
      const targetId = leadId || await leadHelper.getLatestLeadId(apiContext, authB.token, companyBId);
      if (targetId) {
        const acceptRes = await leadHelper.acceptLead(apiContext, authB.token, targetId, companyBId);
        expect([200, 201]).toContain(acceptRes.status);

        console.log(`Contractor B disputing lead #${targetId}...`);
        const disputeRes = await leadHelper.disputeLeadAsContractor(apiContext, authB.token, targetId, companyBId, 1, 'Invalid lead phone');
        expect([200, 201]).toContain(disputeRes.status);
      }
    }

    console.log(`\n===============================================================`);
    console.log(`🎉 LEAD LIFECYCLE PIPELINE COMPLETED SUCCESSFULLY!`);
    console.log(`   Action: ${chosenAction}, Verified via Swagger endpoints.`);
    console.log(`===============================================================`);
  });
});
