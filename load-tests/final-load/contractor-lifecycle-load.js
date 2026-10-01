import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';
import { CONFIG } from '../config.js';
import { generateLifecycleSummary } from './enhanced-reporter.js';

// Configuration via Environment Variables
const VUS = parseInt(__ENV.VUS || '6');
const DURATION = __ENV.DURATION || '45s';
const STATIC_OTP = __ENV.TEST_OTP || CONFIG.TEST_OTP || '733702';
const DEFAULT_PASSWORD = __ENV.TEST_PASSWORD || CONFIG.TEST_PASSWORD || 'Test@1234';
const BASE_URL = CONFIG.BASE_URL;

// Global Request Counters
const counters = {
  onboard_simulate: new Counter('req_onboard_simulate'),
  wallet_recharge: new Counter('req_wallet_recharge'),
  auth_login: new Counter('req_auth_login'),
  auth_verify_otp: new Counter('req_auth_verify_otp'),
  lead_received_list: new Counter('req_lead_received_list'),
  lead_accept: new Counter('req_lead_accept'),
  lead_accepted_list: new Counter('req_lead_accepted_list'),
  lead_created_list: new Counter('req_lead_created_list'),
  lead_create: new Counter('req_lead_create'),
  support_categories: new Counter('req_support_categories'),
  support_faqs: new Counter('req_support_faqs'),
  support_faq_search: new Counter('req_support_faq_search'),
  support_unread_count: new Counter('req_support_unread_count'),
  support_tickets_list: new Counter('req_support_tickets_list'),
  support_create_ticket: new Counter('req_support_create_ticket'),
  portal_wallet: new Counter('req_portal_wallet'),
  portal_cards: new Counter('req_portal_cards'),
  portal_notifications: new Counter('req_portal_notifications'),
  portal_profile: new Counter('req_portal_profile'),
  portal_hours: new Counter('req_portal_hours'),
};

function hit(tag) {
  if (counters[tag]) counters[tag].add(1);
}

// Test Execution Mode:
// - Standard mode (default): VUS concurrent workers running for DURATION
// - Stages mode (STAGES_MODE=waves): Stepped wave ramp-up for 500, 1000, 2500, 5000 scale
export const options = __ENV.STAGES_MODE === 'waves'
  ? {
      stages: [
        { duration: '3m', target: 500 },    // Wave 1: 500 onboard & start work
        { duration: '5m', target: 1000 },   // Wave 2: 1,000 active (500 working + 500 onboarding)
        { duration: '7m', target: 2500 },   // Wave 3: 2,500 active
        { duration: '10m', target: 5000 },  // Wave 4: 5,000 peak stress
        { duration: '5m', target: 5000 },   // Sustained 5,000 stress
        { duration: '3m', target: 0 },      // Ramp down
      ],
      thresholds: getThresholds(),
    }
  : {
      vus: VUS,
      duration: DURATION,
      thresholds: getThresholds(),
    };

function getThresholds() {
  return {
    http_req_failed: ['rate<0.05'], // < 5% failure
    http_req_duration: ['p(95)<3500', 'p(99)<6000'],
    'http_req_duration{type:onboard_simulate}': ['p(95)<4500'],
    'http_req_duration{type:wallet_recharge}': ['p(95)<2500'],
    'http_req_duration{type:auth_login}': ['p(95)<2500'],
    'http_req_duration{type:lead_received_list}': ['p(95)<1500'],
    'http_req_duration{type:lead_accept}': ['p(95)<2000'],
    'http_req_duration{type:support_categories}': ['p(95)<1000'],
    'http_req_duration{type:support_faqs}': ['p(95)<1000'],
    'http_req_duration{type:support_create_ticket}': ['p(95)<2500'],
    'http_req_duration{type:portal_wallet}': ['p(95)<1000'],
  };
}

// Persistent VU Memory Map
const vuSessions = {};

export default function () {
  const jsonHeaders = { 'Content-Type': 'application/json' };

  let s = vuSessions[__VU];
  if (!s) {
    s = vuSessions[__VU] = {
      token: null,
      companyId: null,
      groupTradeId: null,
      groupId: null,
      walletId: null,
      userId: null,
      email: null,
      tradeId: null,
    };
  }

  // ===========================================================================
  // PHASE 1: ONBOARDING & AUTHENTICATION (Executed ONCE per VU)
  // ===========================================================================
  if (!s.token) {
    const timestamp = Date.now();
    const email = `loadtest_vu_${__VU}_${__ITER}_${timestamp}@yopmail.com`;

    // 1. Call simulated onboarding API with randomized target group/trade to minimize collisions
    const targetGroupId = Math.floor(Math.random() * 240) + 1;
    const targetTradeId = Math.floor(Math.random() * 20) + 1;

    const onboardPayload = JSON.stringify({
      email,
      name: `Contractor VU ${__VU}`,
      phoneNumber: `555-${String(__VU).padStart(4, '0').slice(-4)}`,
      password: DEFAULT_PASSWORD,
      hqZipCode: '04097',
      groupId: targetGroupId,
      tradeId: targetTradeId,
      legalName: `Load Test Company VU${__VU} LLC`,
      dba: `Pro Services VU${__VU}`,
      initialWalletBalance: 10000,
    });

    const onboardRes = http.post(`${BASE_URL}/v1/load-testing/onboarding`, onboardPayload, {
      headers: jsonHeaders,
      tags: { type: 'onboard_simulate' },
      responseCallback: http.expectedStatuses(200, 201, 409),
    });
    hit('onboard_simulate');

    // 409 Conflict means seat is already claimed (expected business logic, not a server failure)
    const isSuccess = [200, 201].includes(onboardRes.status);
    const isSeatBooked = onboardRes.status === 409;

    check(onboardRes, {
      'Onboard simulation successful or seat booked (200/201/409)': (r) => [200, 201, 409].includes(r.status),
    });

    if (isSeatBooked) {
      console.log(`ℹ️ [VU ${__VU}] Group #${targetGroupId} Trade #${targetTradeId} is already booked. Retrying next iteration with another slot...`);
      sleep(1);
      return;
    }

    if (!isSuccess) {
      console.error(`❌ [VU ${__VU}] Onboarding simulation failed: HTTP ${onboardRes.status} | ${onboardRes.body}`);
      sleep(2);
      return;
    }

    const onboardData = onboardRes.json()?.data?.data || onboardRes.json()?.data || {};
    s.companyId = onboardData.companyId;
    s.groupTradeId = onboardData.groupTradeId;
    s.walletId = onboardData.walletId;
    s.userId = onboardData.userId;
    s.groupId = onboardData.groupId || targetGroupId;
    s.tradeId = onboardData.tradeId || targetTradeId;
    s.email = email;

    // 2. Auto-Recharge Wallet (Simulated top-up of $5,000)
    if (s.walletId && s.userId) {
      const rechargePayload = JSON.stringify({
        walletId: s.walletId,
        userId: s.userId,
        email,
        groupTradeId: s.groupTradeId,
        amount: 5000,
        description: 'Simulated Auto-Reload for Load Testing ($5000)',
      });

      const rechargeRes = http.post(`${BASE_URL}/v1/load-testing/wallet/auto-recharge`, rechargePayload, {
        headers: jsonHeaders,
        tags: { type: 'wallet_recharge' },
      });
      hit('wallet_recharge');

      check(rechargeRes, {
        'Wallet recharge responded 200': (r) => r.status === 200,
      });
    }

    // 3. Authenticate via Login + OTP to obtain JWT token
    const loginPayload = JSON.stringify({ email, password: DEFAULT_PASSWORD });
    const loginRes = http.post(`${BASE_URL}/v1/auth/login`, loginPayload, {
      headers: jsonHeaders,
      tags: { type: 'auth_login' },
    });
    hit('auth_login');

    const loginOk = check(loginRes, {
      'Login responded 200/201': (r) => [200, 201].includes(r.status),
    });

    if (loginOk) {
      const otpPayload = JSON.stringify({ email, otp: STATIC_OTP });
      const otpRes = http.post(`${BASE_URL}/v1/auth/verify-otp`, otpPayload, {
        headers: jsonHeaders,
        tags: { type: 'auth_verify_otp' },
      });
      hit('auth_verify_otp');

      const otpOk = check(otpRes, {
        'OTP verified & token granted 200/201': (r) => [200, 201].includes(r.status),
      });

      if (otpOk) {
        const authBody = otpRes.json()?.data || otpRes.json() || {};
        s.token = authBody.accessToken || authBody.token;
        if (authBody.company && authBody.company[0]) {
          s.companyId = s.companyId || authBody.company[0].id;
        }
      } else {
        console.error(`❌ [VU ${__VU}] OTP verification failed: HTTP ${otpRes.status} | ${otpRes.body}`);
      }
    }

    sleep(1);
    return;
  }

  // ===========================================================================
  // PHASE 2: ACTIVE CONTRACTOR OPERATIONS (Natural User Workflow)
  // ===========================================================================
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${s.token}`,
  };

  const roll = Math.random();

  // ---------------------------------------------------------------------------
  // Workstream A: Lead Lifecycle Operations (50% probability)
  // ---------------------------------------------------------------------------
  if (roll < 0.50) {
    // 1. Create a Referral Lead (50% of the time, inject a new lead into the platform)
    if (Math.random() < 0.50) {
      const randomZip = '04097';
      const leadPayload = JSON.stringify({
        submittedByCompanyId: s.companyId,
        groupId: s.groupId,
        tradeId: s.tradeId,
        urgency: 'URGENT',
        firstName: 'LoadTest',
        lastName: `Customer-VU${__VU}-${Date.now() % 10000}`,
        email: `customer_vu${__VU}_${Date.now() % 10000}@yopmail.com`,
        phoneNumber: '5551234567',
        propertyAddress: '123 Main Street',
        zipCode: randomZip,
        additionalDetails: 'Automated referral lead generated during lifecycle load test',
        consent: true,
      });

      const createRes = http.post(`${BASE_URL}/v1/company/lead`, leadPayload, {
        headers: authHeaders,
        tags: { type: 'lead_create' },
      });
      hit('lead_create');

      const createOk = check(createRes, {
        'Create lead responded 200/201': (r) => [200, 201].includes(r.status),
      });

      if (createOk) {
        const leadId = createRes.json()?.data?.id || createRes.json()?.id;
        console.log(`📝 [VU ${__VU}] Created Lead #${leadId} (Group: ${s.groupId}, Trade: ${s.tradeId}) by Company #${s.companyId}`);
      }
    }

    // 2. Poll Received Leads
    const receivedRes = http.get(
      `${BASE_URL}/v1/company/lead/received-list?companyId=${s.companyId}&groupTradeId=${s.groupTradeId}`,
      { headers: authHeaders, tags: { type: 'lead_received_list' } }
    );
    hit('lead_received_list');
    check(receivedRes, {
      'Received leads responded 200': (r) => r.status === 200,
    });

    // 3. If a received lead is present, accept it
    const receivedItems = receivedRes.json()?.data?.items || receivedRes.json()?.data || [];
    if (Array.isArray(receivedItems) && receivedItems.length > 0) {
      const leadToAccept = receivedItems[0];
      const targetLeadId = leadToAccept.id || leadToAccept.leadId;
      if (targetLeadId) {
        const acceptRes = http.post(
          `${BASE_URL}/v1/company/lead/${targetLeadId}/accept`,
          JSON.stringify({ companyId: s.companyId }),
          { headers: authHeaders, tags: { type: 'lead_accept' } }
        );
        hit('lead_accept');
        check(acceptRes, {
          'Accept lead responded 200/201': (r) => [200, 201].includes(r.status),
        });
      }
    }

    // 4. View Accepted Leads
    http.get(
      `${BASE_URL}/v1/company/lead/accepted-list?companyId=${s.companyId}&groupTradeId=${s.groupTradeId}`,
      { headers: authHeaders, tags: { type: 'lead_accepted_list' } }
    );
    hit('lead_accepted_list');

    // 5. View Created Leads
    http.get(
      `${BASE_URL}/v1/company/lead/created-list?companyId=${s.companyId}&groupTradeId=${s.groupTradeId}`,
      { headers: authHeaders, tags: { type: 'lead_created_list' } }
    );
    hit('lead_created_list');
  }

  // ---------------------------------------------------------------------------
  // Workstream B: Support & Help Operations (30% probability)
  // ---------------------------------------------------------------------------
  else if (roll < 0.80) {
    // 1. Get Support Categories
    http.get(`${BASE_URL}/v1/company/support/categories`, {
      headers: authHeaders,
      tags: { type: 'support_categories' },
    });
    hit('support_categories');

    // 2. Get FAQs
    http.get(`${BASE_URL}/v1/company/support/faqs`, {
      headers: authHeaders,
      tags: { type: 'support_faqs' },
    });
    hit('support_faqs');

    // 3. Search FAQs
    http.get(`${BASE_URL}/v1/company/support/faqs/search?query=payment`, {
      headers: authHeaders,
      tags: { type: 'support_faq_search' },
    });
    hit('support_faq_search');

    // 4. Check Unread Ticket Count
    http.get(`${BASE_URL}/v1/company/support/unread-count`, {
      headers: authHeaders,
      tags: { type: 'support_unread_count' },
    });
    hit('support_unread_count');

    // 5. Get Tickets List
    http.get(`${BASE_URL}/v1/company/support/tickets`, {
      headers: authHeaders,
      tags: { type: 'support_tickets_list' },
    });
    hit('support_tickets_list');

    // 6. Occasional Ticket Creation (10% of support visits)
    if (Math.random() < 0.10) {
      const ticketPayload = JSON.stringify({
        categoryId: 1,
        subject: `Load Test Support Ticket VU ${__VU}`,
        description: 'Inquiry regarding billing policy during automated lifecycle load test',
        priority: 'NORMAL',
      });

      const ticketRes = http.post(`${BASE_URL}/v1/company/support/tickets`, ticketPayload, {
        headers: authHeaders,
        tags: { type: 'support_create_ticket' },
      });
      hit('support_create_ticket');
      check(ticketRes, {
        'Create support ticket responded 200/201': (r) => [200, 201].includes(r.status),
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Workstream C: Account & Portal Operations (20% probability)
  // ---------------------------------------------------------------------------
  else {
    // 1. Check Wallet Balance
    http.get(`${BASE_URL}/v1/payment/wallet?groupTradeId=${s.groupTradeId}`, {
      headers: authHeaders,
      tags: { type: 'portal_wallet' },
    });
    hit('portal_wallet');

    // 2. View Saved Cards
    http.get(`${BASE_URL}/v1/payment/cards?groupTradeId=${s.groupTradeId}`, {
      headers: authHeaders,
      tags: { type: 'portal_cards' },
    });
    hit('portal_cards');

    // 3. View Notifications
    http.get(`${BASE_URL}/v1/notifications`, {
      headers: authHeaders,
      tags: { type: 'portal_notifications' },
    });
    hit('portal_notifications');

    // 4. View Contractor Profile & Business Hours
    http.get(`${BASE_URL}/v1/company/profile/contractor-member-details`, {
      headers: authHeaders,
      tags: { type: 'portal_profile' },
    });
    hit('portal_profile');

    http.get(`${BASE_URL}/v1/company/settings/business-hours?companyId=${s.companyId}&groupId=${s.groupId}`, {
      headers: authHeaders,
      tags: { type: 'portal_hours' },
    });
    hit('portal_hours');
  }

  // Realistic human think-time (2 to 5 seconds) before next action
  sleep(Math.floor(Math.random() * 4) + 2);
}

// Generate Enterprise HTML & Markdown Summary Reports
export function handleSummary(data) {
  return generateLifecycleSummary(data, {
    scenarioName: `HPN Contractor Lifecycle Load Test (${VUS} VUs)`,
    targetVUs: VUS,
    reportPrefix: `lifecycle-${VUS}-contractors`,
  });
}
