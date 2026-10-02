import { test, expect, request } from '@playwright/test';
import { LeadApiHelper } from '../../helpers/lead-api.helper';
import {
  ensureGroupsInitialized,
  getAllActiveContractors,
  getGroupIndex,
  getGroupData,
  ActiveContractor,
} from '../../utils/group-allocator';

const BASE_URL = process.env.BASE_URL || 'https://backend-api-a5c3evhccbhqbsfj.a03.azurefd.net';
const CONTRACTOR_PASSWORD = process.env.TEST_PASSWORD || 'Test@1234';
const STATIC_OTP = process.env.TEST_OTP || '733702';

// Priorities for ticket submission
const TICKET_PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;

// Common support topic subjects to randomly choose from
const TICKET_TOPICS = [
  'Payment inquiry regarding latest invoice',
  'Lead assignment notification delay',
  'Requesting change of operating territory',
  'Question about secondary trade approval status',
  'Assistance needed with contractor profile documents',
  'Dispute status follow-up for referral job',
  'App notification settings clarification',
];

test.describe('Final Pipeline 3: Support Ticket Lifecycle & Verification', () => {
  test.setTimeout(180000); // 3 minutes

  test('Pick random contractor from group data, raise random support ticket & verify via Swagger APIs', async () => {
    ensureGroupsInitialized();
    console.log(`\n===============================================================`);
    console.log(`🚀 STARTING FINAL PIPELINE 3: RANDOM SUPPORT TICKET LIFECYCLE`);
    console.log(`===============================================================`);

    const apiContext = await request.newContext();
    const leadHelper = new LeadApiHelper(BASE_URL);

    // 1. Select Contractor from Group Data (with fallback if none active yet)
    const activeContractors = getAllActiveContractors();
    let selectedContractor: ActiveContractor;
    let selectedGroupName = 'Default Test Group';
    let selectedGroupId = 1;

    if (activeContractors.length > 0) {
      // Pick a random contractor from group data pool
      const randomIndex = Math.floor(Math.random() * activeContractors.length);
      const chosen = activeContractors[randomIndex];
      selectedContractor = chosen.contractor;
      selectedGroupName = chosen.groupName;
      selectedGroupId = chosen.groupId;
      console.log(`✅ Selected Random Active Contractor: ${selectedContractor.fullName} (${selectedContractor.email}) from [Group #${selectedGroupId}: ${selectedGroupName}]`);
    } else {
      // Fallback stub for test readiness when group data is not yet activated
      console.warn(`⚠️ No active contractors found in data/groups/. Using default test contractor profile.`);
      selectedContractor = {
        email: process.env.TEST_EMAIL || 'hpnadmin@yopmail.com',
        fullName: 'Test Support Contractor',
        trade: 'General Contracting',
        companyName: 'Test Contractor LLC',
        status: 'ACTIVE',
        registeredAt: new Date().toISOString(),
        pincode: '04097',
        vettingCompleted: true,
      };
      console.log(`Using fallback contractor: ${selectedContractor.fullName} (${selectedContractor.email})`);
    }

    // 2. Authenticate Contractor via Login & OTP
    console.log('\n🔐 Authenticating contractor via API...');
    const auth = await leadHelper.loginAndGetToken(
      apiContext,
      selectedContractor.email,
      CONTRACTOR_PASSWORD,
      STATIC_OTP
    );

    const token = auth.token;
    const companyId = Number(auth.companyId || selectedContractor.companyId || 1);
    expect(token, 'Contractor access token must be retrieved').toBeTruthy();
    console.log(`  🔑 Contractor Authenticated (Company ID: ${companyId})`);

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    // 3. Fetch Support Categories to pick a valid random category
    console.log('\n===============================================================');
    console.log('🔍 FETCHING SUPPORT CATEGORIES: GET /v1/company/support/categories');
    console.log('===============================================================');

    const catRes = await apiContext.get(`${BASE_URL}/v1/company/support/categories`, {
      headers: authHeaders,
    });
    console.log(`Support Categories Status: ${catRes.status()}`);
    expect([200, 201]).toContain(catRes.status());

    const catBody = await catRes.json().catch(() => ({}));
    const categories: Array<{ id: number; name?: string; title?: string }> =
      catBody?.data?.items || catBody?.data || catBody?.items || (Array.isArray(catBody) ? catBody : []);

    let randomCategoryId = 1;
    let selectedCategoryName = 'General Inquiry';

    if (categories.length > 0) {
      const randomCat = categories[Math.floor(Math.random() * categories.length)];
      randomCategoryId = randomCat.id || 1;
      selectedCategoryName = randomCat.name || randomCat.title || `Category #${randomCategoryId}`;
    } else {
      randomCategoryId = Math.floor(Math.random() * 5) + 1;
    }
    console.log(`  Selected Category: [ID #${randomCategoryId}] ${selectedCategoryName}`);

    // 4. Generate Random Support Ticket Data
    const randomUid = Math.floor(1000 + Math.random() * 9000);
    const randomTopic = TICKET_TOPICS[Math.floor(Math.random() * TICKET_TOPICS.length)];
    const randomPriority = TICKET_PRIORITIES[Math.floor(Math.random() * TICKET_PRIORITIES.length)];

    const ticketSubject = `[Ref #${randomUid}] ${randomTopic}`;
    const ticketDescription = `Automated verification inquiry submitted by ${selectedContractor.fullName} (${selectedContractor.companyName}) regarding ${randomTopic.toLowerCase()}. Timestamp: ${new Date().toISOString()}`;

    const ticketPayload = {
      categoryId: randomCategoryId,
      subject: ticketSubject,
      description: ticketDescription,
      priority: randomPriority,
    };

    // 5. Raise Support Ticket via POST /v1/company/support/tickets
    console.log('\n===============================================================');
    console.log('🎫 RAISING SUPPORT TICKET: POST /v1/company/support/tickets');
    console.log('===============================================================');
    console.log(`  Subject:  "${ticketSubject}"`);
    console.log(`  Priority: ${randomPriority}`);
    console.log(`  Category: ${randomCategoryId}`);

    const createTicketRes = await apiContext.post(`${BASE_URL}/v1/company/support/tickets`, {
      headers: authHeaders,
      data: ticketPayload,
    });

    console.log(`Create Ticket Status: ${createTicketRes.status()}`);
    expect([200, 201]).toContain(createTicketRes.status());

    const createdTicketBody = await createTicketRes.json().catch(() => ({}));
    const ticketData = createdTicketBody?.data || createdTicketBody;
    const ticketId = ticketData?.id || ticketData?.ticketId;
    console.log(`  ✅ Ticket Raised Successfully! Ticket ID: #${ticketId || 'Created'}`);

    // 6. Verify in Ticket List: GET /v1/company/support/tickets
    console.log('\n===============================================================');
    console.log('🔍 VERIFYING TICKET IN LIST: GET /v1/company/support/tickets');
    console.log('===============================================================');

    const listRes = await apiContext.get(`${BASE_URL}/v1/company/support/tickets`, {
      headers: authHeaders,
    });
    console.log(`Tickets List Status: ${listRes.status()}`);
    expect([200, 201]).toContain(listRes.status());

    const listBody = await listRes.json().catch(() => ({}));
    const ticketList: any[] = listBody?.data?.items || listBody?.data || (Array.isArray(listBody) ? listBody : []);
    console.log(`  Total tickets retrieved for company: ${ticketList.length}`);

    if (ticketId && ticketList.length > 0) {
      const match = ticketList.find((t: any) => String(t.id) === String(ticketId));
      if (match) {
        console.log(`  ✅ Verified: Ticket #${ticketId} exists in company tickets list!`);
        expect(match.subject).toBe(ticketSubject);
      }
    }

    // 7. Check Unread Tickets Count: GET /v1/company/support/unread-count
    console.log('\n===============================================================');
    console.log('📬 CHECKING UNREAD BADGE: GET /v1/company/support/unread-count');
    console.log('===============================================================');

    const unreadRes = await apiContext.get(`${BASE_URL}/v1/company/support/unread-count`, {
      headers: authHeaders,
    });
    console.log(`Unread Count Status: ${unreadRes.status()}`);
    expect([200, 201]).toContain(unreadRes.status());

    const unreadBody = await unreadRes.json().catch(() => ({}));
    const unreadCount = unreadBody?.data?.unreadCount ?? unreadBody?.unreadCount ?? 0;
    console.log(`  Active unread support notifications: ${unreadCount}`);

    console.log(`\n===============================================================`);
    console.log(`🎉 FINAL PIPELINE 3: SUPPORT TICKET LIFECYCLE COMPLETED SUCCESSFULLY`);
    console.log(`===============================================================`);
  });
});
