// load-tests/final-load/contractor-lifecycle-5300.js
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';
import exec from 'k6/execution';
import { CONFIG } from '../config.js';
import { generateLifecycleSummary } from './enhanced-reporter.js';
import { GROUP_ZIPS } from './group-zips.js';

const BASE_URL = CONFIG.BASE_URL;
const STATIC_OTP = __ENV.TEST_OTP || CONFIG.TEST_OTP || '733702';
const DEFAULT_PASSWORD = __ENV.TEST_PASSWORD || CONFIG.TEST_PASSWORD || 'Test@1234';

// 10-second delay between next user actions / iterations to eliminate database lockouts
const USER_DELAY_SEC = parseInt(__ENV.USER_DELAY || '10');
const TARGET_VUS = parseInt(__ENV.TARGET_VUS || '5300'); // 265 groups × 20 trades = 5,300 max unique seats
const BATCH_SIZE = parseInt(__ENV.BATCH_SIZE || '500');  // Onboard 500 contractors per wave
// Change EMAIL_PREFIX to any fresh value to avoid 409s without clearing DB
// e.g. --env EMAIL_PREFIX=verify  or  --env EMAIL_PREFIX=run2
const EMAIL_PREFIX = __ENV.EMAIL_PREFIX || 'loadtest_20k';
// RUN_SEED: unique per run so phone numbers never collide with previous runs
// Auto-derived from start time; override with --env RUN_SEED=XYZ if needed
const RUN_SEED = parseInt(__ENV.RUN_SEED || String(Date.now()).slice(-5));

// ============================================================================
// 5,300 Contractor Wave Strategy (265 groups × 20 trades = 5,300 max seats)
// - Onboard in 11 waves of ~500 contractors each
// - Each wave: ramp up 500 VUs in 1m, sustain 3m (onboard + start tasks)
// - After all waves land (5,300 VUs active), sustain peak for 10m, then ramp down
// - Total estimated duration: ~11 waves × 4m + 10m sustain + 3m ramp-down ≈ 57 minutes
// ============================================================================
export const options = {
  stages: [
    { duration: '1m', target: 500 },    // Wave 1:  500 contractors onboard
    { duration: '3m', target: 500 },    // Wave 1:  Sustain – batch 1 does tasks
    { duration: '1m', target: 1000 },   // Wave 2:  1,000 total
    { duration: '3m', target: 1000 },   // Wave 2:  Sustain
    { duration: '1m', target: 1500 },   // Wave 3:  1,500 total
    { duration: '3m', target: 1500 },   // Wave 3:  Sustain
    { duration: '1m', target: 2000 },   // Wave 4:  2,000 total
    { duration: '3m', target: 2000 },   // Wave 4:  Sustain
    { duration: '1m', target: 2500 },   // Wave 5:  2,500 total
    { duration: '3m', target: 2500 },   // Wave 5:  Sustain
    { duration: '1m', target: 3000 },   // Wave 6:  3,000 total
    { duration: '3m', target: 3000 },   // Wave 6:  Sustain
    { duration: '1m', target: 3500 },   // Wave 7:  3,500 total
    { duration: '3m', target: 3500 },   // Wave 7:  Sustain
    { duration: '1m', target: 4000 },   // Wave 8:  4,000 total
    { duration: '3m', target: 4000 },   // Wave 8:  Sustain
    { duration: '1m', target: 4500 },   // Wave 9:  4,500 total
    { duration: '3m', target: 4500 },   // Wave 9:  Sustain
    { duration: '1m', target: 5000 },   // Wave 10: 5,000 total
    { duration: '3m', target: 5000 },   // Wave 10: Sustain
    { duration: '1m', target: 5300 },   // Wave 11: All 5,300 contractors active!
    { duration: '10m', target: 5300 },  // Peak sustain: all 5,300 doing real tasks
    { duration: '3m', target: 0 },      // Graceful ramp down
  ],
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<5000', 'p(99)<9000'],
    'http_req_duration{type:onboard_simulate}': ['p(95)<8000'],
    'http_req_duration{type:wallet_recharge}': ['p(95)<5000'],
    'http_req_duration{type:auth_login}': ['p(95)<5000'],
    'http_req_duration{type:lead_create}': ['p(95)<4000'],
    'http_req_duration{type:lead_received_list}': ['p(95)<3000'],
    'http_req_duration{type:lead_accept}': ['p(95)<4000'],
    'http_req_duration{type:lead_decline}': ['p(95)<4000'],
    'http_req_duration{type:lead_dispute}': ['p(95)<4000'],
    'http_req_duration{type:dispute_reasons}': ['p(95)<2500'],
    'http_req_duration{type:support_create_ticket}': ['p(95)<4000'],
    'http_req_duration{type:support_categories}': ['p(95)<2500'],
    'http_req_duration{type:support_faqs}': ['p(95)<2500'],
    'http_req_duration{type:portal_wallet}': ['p(95)<2500'],
    'http_req_duration{type:onboard_waitlist}': ['p(95)<3000'],
    'http_req_duration{type:profile_update_trades}': ['p(95)<3000'],
  },
};

// Global Request Counters
const counters = {
  onboard_simulate: new Counter('req_onboard_simulate'),
  onboard_waitlist: new Counter('req_onboard_waitlist'),
  wallet_recharge: new Counter('req_wallet_recharge'),
  auth_login: new Counter('req_auth_login'),
  auth_verify_otp: new Counter('req_auth_verify_otp'),
  lead_create: new Counter('req_lead_create'),
  lead_received_list: new Counter('req_lead_received_list'),
  lead_accept: new Counter('req_lead_accept'),
  lead_decline: new Counter('req_lead_decline'),
  lead_accepted_list: new Counter('req_lead_accepted_list'),
  lead_dispute: new Counter('req_lead_dispute'),
  dispute_reasons: new Counter('req_dispute_reasons'),
  lead_created_list: new Counter('req_lead_created_list'),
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
  profile_update_trades: new Counter('req_profile_update_trades'),
};

function hit(tag) {
  if (counters[tag]) counters[tag].add(1);
}

function extractList(res) {
  try {
    const b = res.json();
    if (!b) return [];
    if (Array.isArray(b)) return b;
    if (Array.isArray(b.data)) return b.data;
    if (Array.isArray(b.data?.data)) return b.data.data;
    if (Array.isArray(b.data?.items)) return b.data.items;
    if (Array.isArray(b.items)) return b.items;
    return [];
  } catch (_) {
    return [];
  }
}

// Persistent VU Memory Map
const vuSessions = {};

function getActiveUsers() {
  try {
    return exec.instance.vusActive || Object.keys(vuSessions).length || 1;
  } catch (_) {
    return Object.keys(vuSessions).length || 1;
  }
}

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
      lastCreatedLeadId: null,
      lastAcceptedLeadId: null,
      onboardDone: false, // Ensures each VU onboards EXACTLY once — no retries
    };
  }

  // VU already attempted onboarding but failed permanently — skip entirely
  if (s.onboardDone && !s.token) {
    sleep(USER_DELAY_SEC);
    return;
  }

  // ===========================================================================
  // PHASE 1: ONBOARDING & AUTHENTICATION (Executed ONCE per VU)
  // ===========================================================================
  if (!s.token) {
    // Stagger arrival smoothly: spreads out initial VU onboarding by 0.5s intervals
    // so at most 2 VUs initiate database setup per second (prevents 408 / 500 lockouts)
    const stagger = ((__VU - 1) % 180) * 0.5;
    if (__ITER === 0 && stagger > 0) {
      sleep(stagger);
    }

    const timestamp = Date.now();
    const email = `${EMAIL_PREFIX}_vu_${__VU}_${timestamp}@yopmail.com`;

    // Deterministic group/trade per VU — eliminates same-run 409 collisions
    // 265 groups × 20 trades = 5,300 max unique seats (system maximum)
    // Use --env VU_OFFSET=N to skip past slots occupied by previous runs
    const VU_OFFSET = parseInt(__ENV.VU_OFFSET || '0');
    const vuIndex = ((__VU - 1 + VU_OFFSET) % (265 * 20));
    const targetGroupId = (vuIndex % 265) + 1;
    const targetTradeId = (Math.floor(vuIndex / 265) % 20) + 1;
    const targetZip = GROUP_ZIPS[targetGroupId] || '04097';

    const onboardPayload = JSON.stringify({
      email,
      name: `Contractor VU ${__VU}`,
      phoneNumber: `${String(RUN_SEED).padStart(5, '0')}${String(__VU % 99999).padStart(5, '0')}`,
      password: DEFAULT_PASSWORD,
      hqZipCode: targetZip,
      groupId: targetGroupId,
      tradeId: targetTradeId,
      legalName: `Company ${EMAIL_PREFIX} VU${__VU} LLC`,
      dba: `Pro ${EMAIL_PREFIX} VU${__VU}`,
      websiteLink: `https://${EMAIL_PREFIX}-vu${__VU}.com`,
      initialWalletBalance: 10000,
    });

    const onboardRes = http.post(`${BASE_URL}/v1/load-testing/onboarding`, onboardPayload, {
      headers: jsonHeaders,
      tags: { type: 'onboard_simulate' },
      timeout: '45s',
      responseCallback: http.expectedStatuses(200, 201, 409),
    });
    hit('onboard_simulate');

    const isSuccess = [200, 201].includes(onboardRes.status);

    check(onboardRes, {
      'Onboard simulation 200/201': (r) => [200, 201].includes(r.status),
    });

    // Mark onboard as attempted — no retries regardless of outcome
    s.onboardDone = true;

    if (onboardRes.status === 409) {
      // Real production flow: seat taken → contractor joins the waitlist
      console.warn(`⚠️ [VU ${__VU}] Seat taken (Group #${targetGroupId} Trade #${targetTradeId}) — joining waitlist...`);

      const waitlistPayload = JSON.stringify({
        email,
        name: `Contractor VU ${__VU}`,
        groupId: targetGroupId,
        tradeId: targetTradeId,
        phoneNumber: `${String(RUN_SEED).padStart(5, '0')}${String(__VU % 99999).padStart(5, '0')}`,
      });

      const waitlistRes = http.post(`${BASE_URL}/v1/company/onboarding/waitlist`, waitlistPayload, {
        headers: jsonHeaders,
        tags: { type: 'onboard_waitlist' },
        timeout: '15s',
        responseCallback: http.expectedStatuses(200, 201, 409),
      });
      hit('onboard_waitlist');

      check(waitlistRes, {
        'Waitlist join responded 200/201': (r) => [200, 201].includes(r.status),
      });

      const waitlistId = waitlistRes.json()?.data?.id;
      if ([200, 201].includes(waitlistRes.status)) {
        console.log(`📋 [VU ${__VU}] Joined waitlist (ID: ${waitlistId}) for Group #${targetGroupId} Trade #${targetTradeId}`);
      } else {
        console.warn(`⚠️ [VU ${__VU}] Waitlist join returned HTTP ${waitlistRes.status}`);
      }
      return; // VU exits — no seat, no platform access
    }

    if (!isSuccess) {
      console.warn(`⚠️ [VU ${__VU}] Onboarding failed (HTTP ${onboardRes.status}). This VU will NOT retry.`);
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
    s.zipCode = targetZip;

    sleep(1 + Math.random()); // ~1–2s: contractor reads the welcome screen

    // 2. Auto-Recharge Wallet ($5,000 top-up)
    if (s.walletId && s.userId) {
      const rechargePayload = JSON.stringify({
        walletId: s.walletId,
        userId: s.userId,
        email,
        groupTradeId: s.groupTradeId,
        amount: 5000,
        description: 'Auto-Reload for 5300 Load Test ($5000)',
      });

      const rechargeRes = http.post(`${BASE_URL}/v1/load-testing/wallet/auto-recharge`, rechargePayload, {
        headers: jsonHeaders,
        tags: { type: 'wallet_recharge' },
        timeout: '30s',
      });
      hit('wallet_recharge');

      check(rechargeRes, {
        'Wallet recharge responded 200': (r) => r.status === 200,
      });

      sleep(1 + Math.random()); // ~1–2s: contractor sees wallet funded confirmation
    }

    // 3. Authenticate via Login + OTP to obtain JWT token
    const loginPayload = JSON.stringify({ email, password: DEFAULT_PASSWORD });
    const loginRes = http.post(`${BASE_URL}/v1/auth/login`, loginPayload, {
      headers: jsonHeaders,
      tags: { type: 'auth_login' },
      timeout: '30s',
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
        timeout: '30s',
      });
      hit('auth_verify_otp');

      const otpOk = check(otpRes, {
        'OTP verified 200/201': (r) => [200, 201].includes(r.status),
      });

      if (otpOk) {
        const authBody = otpRes.json()?.data || otpRes.json() || {};
        s.token = authBody.accessToken || authBody.token;
        if (authBody.company && authBody.company[0]) {
          s.companyId = s.companyId || authBody.company[0].id;
        }

        // 4. Update Secondary & Tertiary Trades so leads can cascade properly
        if (s.token && s.companyId) {
          const secondaryTradeId = (s.tradeId % 20) + 1;
          const tertiaryTradeId = ((s.tradeId + 1) % 20) + 1;
          const tradesPayload = JSON.stringify({
            companyId: s.companyId,
            secondaryTradeId,
            tertiaryTradeId,
          });

          const tradesRes = http.patch(
            `${BASE_URL}/v1/company/profile/update-secondary-tertiary-trade`,
            tradesPayload,
            {
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${s.token}`,
              },
              tags: { type: 'profile_update_trades' },
              timeout: '30s',
            }
          );
          hit('profile_update_trades');
          check(tradesRes, {
            'Update secondary/tertiary trades responded 200': (r) => r.status === 200,
          });
          console.log(`🛠️ [Active: ${getActiveUsers()}] [VU ${__VU}] Set Trades: Primary #${s.tradeId}, Sec #${secondaryTradeId}, Tert #${tertiaryTradeId}`);
        }
      }
    }

    // Short pause — contractor redirected to dashboard after OTP
    sleep(1 + Math.random()); // ~1–2s
    return;
  }



  // ─────────────────────────────────────────────────────────────────────────
  // PHASE 2: REALISTIC DAILY CONTRACTOR OPERATIONS
  //
  // Real-world action frequencies (modelled as probabilities per iteration):
  //   Check received leads   → 100%  (every session, contractors always check)
  //   Create a lead          → 40%   (occasional — a few leads per day)
  //   Accept / Decline lead  → 80%   (when leads exist)
  //   Check accepted list    → 100%  (always — dashboard default view)
  //   Dispute accepted lead  → 10%   (rare — only problem leads)
  //   Check created list     → 60%   (moderately frequent)
  //   Support categories     → 30%   (browse help centre occasionally)
  //   Support FAQs           → 20%   (self-serve help — infrequent)
  //   Raise support ticket   →  5%   (rare — only real problems)
  //   Wallet check           → 60%   (check balance regularly)
  //   Notifications          → 70%   (check notifications most sessions)
  //   Profile view           → 20%   (occasional profile review)
  //   Business hours         → 15%   (rarely update hours)
  //
  // Think-time between actions: 2–8s (human reading/deciding pace)
  // ─────────────────────────────────────────────────────────────────────────

  const rand = () => Math.random(); // shorthand
  const think = (min, max) => sleep(min + rand() * (max - min)); // variable human delay

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${s.token}`,
  };
  const randomZip = s.zipCode || '04097';
  const targetReferCompanyId = (s.companyId && s.companyId > 1) ? s.companyId - 1 : (s.companyId ? s.companyId + 1 : 2);

  // ── 1. ALWAYS: Check received leads (every contractor checks their dashboard) ──
  const receivedRes = http.get(
    `${BASE_URL}/v1/company/lead/received-list?companyId=${s.companyId}&groupTradeId=${s.groupTradeId}`,
    { headers: authHeaders, tags: { type: 'lead_received_list' } }
  );
  hit('lead_received_list');
  check(receivedRes, { 'GET Received leads list responded 200': (r) => r.status === 200 });

  const receivedItems = extractList(receivedRes);
  const hasReceivedLeads = receivedItems.length > 0;
  const leadToProcessId = hasReceivedLeads ? (receivedItems[0].id || receivedItems[0].leadId) : null;
  if (hasReceivedLeads) s.lastReceivedLeadId = leadToProcessId;
  console.log(`📥 [Active: ${getActiveUsers()}] [VU ${__VU}] Received Leads: ${receivedItems.length} | ${hasReceivedLeads ? 'will act on #' + leadToProcessId : 'none yet'}`);
  think(1, 3);

  // ── 2. OCCASIONAL (40%): Create a new referral lead ──
  if (rand() < 0.40) {
    const leadPayload = JSON.stringify({
      submittedByCompanyId: s.companyId,
      groupId: s.groupId,
      tradeId: s.tradeId,
      referToCompanyId: targetReferCompanyId,
      urgency: rand() < 0.3 ? 'URGENT' : 'STANDARD',
      firstName: 'LoadTest',
      lastName: `Customer-VU${__VU}-${Date.now() % 10000}`,
      email: `customer_5300_${__VU}_${Date.now() % 10000}@yopmail.com`,
      phoneNumber: '5551234567',
      propertyAddress: '123 Main Street',
      zipCode: randomZip,
      additionalDetails: 'Referral lead generated during 5300 contractor load test',
      consent: true,
    });
    const createRes = http.post(`${BASE_URL}/v1/company/lead`, leadPayload, {
      headers: authHeaders,
      tags: { type: 'lead_create' },
      responseCallback: http.expectedStatuses(200, 201),
    });
    hit('lead_create');
    check(createRes, { 'Create lead responded 200/201': (r) => [200, 201].includes(r.status) });
    const createdId = createRes.json()?.data?.id || createRes.json()?.id;
    if (createdId) {
      s.lastCreatedLeadId = createdId;
      console.log(`📝 [Active: ${getActiveUsers()}] [VU ${__VU}] Created Lead #${createdId} → Company #${targetReferCompanyId}`);
    }
    think(2, 5);
  }

  // ── 3. FREQUENT (80% when leads exist): Accept OR Decline a received lead ──
  if (leadToProcessId && rand() < 0.80) {
    const shouldAccept = (__VU + __ITER) % 2 === 0;
    if (shouldAccept) {
      const acceptRes = http.post(
        `${BASE_URL}/v1/company/lead/${leadToProcessId}/accept`,
        JSON.stringify({ companyId: s.companyId }),
        { headers: authHeaders, tags: { type: 'lead_accept' }, responseCallback: http.expectedStatuses(200, 201, 400, 403, 404, 409) }
      );
      hit('lead_accept');
      check(acceptRes, { 'Accept lead responded (200/201/4xx)': (r) => [200, 201, 400, 403, 404, 409].includes(r.status) });
      if ([200, 201].includes(acceptRes.status)) {
        s.lastAcceptedLeadId = leadToProcessId;
        console.log(`🤝 [Active: ${getActiveUsers()}] [VU ${__VU}] ACCEPTED Lead #${leadToProcessId} (HTTP ${acceptRes.status})`);
      } else {
        console.log(`🤝 [Active: ${getActiveUsers()}] [VU ${__VU}] Accept #${leadToProcessId}: HTTP ${acceptRes.status}`);
      }
    } else {
      const declineRes = http.post(
        `${BASE_URL}/v1/company/lead/${leadToProcessId}/decline`,
        JSON.stringify({ companyId: s.companyId, reason: 'Not available for this job right now' }),
        { headers: authHeaders, tags: { type: 'lead_decline' }, responseCallback: http.expectedStatuses(200, 201, 400, 403, 404, 409) }
      );
      hit('lead_decline');
      check(declineRes, { 'Decline lead responded (200/201/4xx)': (r) => [200, 201, 400, 403, 404, 409].includes(r.status) });
      if ([200, 201].includes(declineRes.status))
        console.log(`❌ [Active: ${getActiveUsers()}] [VU ${__VU}] DECLINED Lead #${leadToProcessId} (HTTP ${declineRes.status})`);
    }
    think(2, 6);
  }

  // ── 4. ALWAYS: Check accepted leads list (dashboard default) ──
  const acceptedRes = http.get(
    `${BASE_URL}/v1/company/lead/accepted-list?companyId=${s.companyId}&groupTradeId=${s.groupTradeId}`,
    { headers: authHeaders, tags: { type: 'lead_accepted_list' } }
  );
  hit('lead_accepted_list');
  check(acceptedRes, { 'GET Accepted leads list responded 200': (r) => r.status === 200 });
  const acceptedItems = extractList(acceptedRes);
  console.log(`📋 [Active: ${getActiveUsers()}] [VU ${__VU}] Accepted Leads: ${acceptedItems.length}`);
  think(1, 3);

  // ── 5. RARE (10%): Dispute a previously accepted lead ──
  const leadToDisputeId = s.lastAcceptedLeadId ||
    (acceptedItems.length > 0 ? (acceptedItems[0].id || acceptedItems[0].leadId) : null);

  if (leadToDisputeId && rand() < 0.10) {
    // Fetch dispute reasons first (realistic UX — user reads reasons before disputing)
    const disputeReasonsRes = http.get(`${BASE_URL}/v1/dispute-reasons`, { headers: authHeaders, tags: { type: 'dispute_reasons' } });
    hit('dispute_reasons');
    check(disputeReasonsRes, { 'GET Dispute reasons responded 200': (r) => r.status === 200 });
    think(3, 8); // User reads the reasons

    const disputeRes = http.patch(
      `${BASE_URL}/v1/company/lead/${leadToDisputeId}/status`,
      JSON.stringify({ companyId: s.companyId, status: 'DISPUTED', description: 'Invalid phone', reasonId: 1 }),
      { headers: authHeaders, tags: { type: 'lead_dispute' }, responseCallback: http.expectedStatuses(200, 201, 400, 403, 404, 409) }
    );
    hit('lead_dispute');
    check(disputeRes, { 'Dispute lead handled (200/201/4xx)': (r) => [200, 201, 400, 403, 404, 409].includes(r.status) });
    if ([200, 201].includes(disputeRes.status)) {
      console.log(`⚖️ [Active: ${getActiveUsers()}] [VU ${__VU}] DISPUTED Lead #${leadToDisputeId} (HTTP ${disputeRes.status})`);
      s.lastAcceptedLeadId = null;
    }
    think(2, 5);
  }

  // ── 6. MODERATE (60%): Check created leads list ──
  if (rand() < 0.60) {
    const createdRes = http.get(
      `${BASE_URL}/v1/company/lead/created-list?companyId=${s.companyId}&groupTradeId=${s.groupTradeId}`,
      { headers: authHeaders, tags: { type: 'lead_created_list' } }
    );
    hit('lead_created_list');
    check(createdRes, { 'GET Created leads list responded 200': (r) => r.status === 200 });
    const createdItems = extractList(createdRes);
    think(1, 3);
  }

  // ── 7. OCCASIONAL (30%): Browse support help centre ──
  if (rand() < 0.30) {
    const catRes = http.get(`${BASE_URL}/v1/company/support/categories`, { headers: authHeaders, tags: { type: 'support_categories' } });
    hit('support_categories');
    check(catRes, { 'GET Support categories responded 200': (r) => r.status === 200 });
    think(1, 4);

    // 20% also browse FAQs after seeing categories
    if (rand() < 0.20) {
      const faqsRes = http.get(`${BASE_URL}/v1/company/support/faqs`, { headers: authHeaders, tags: { type: 'support_faqs' } });
      hit('support_faqs');
      check(faqsRes, { 'GET Support FAQs responded 200': (r) => r.status === 200 });
      http.get(`${BASE_URL}/v1/company/support/faqs/search?query=payment`, { headers: authHeaders, tags: { type: 'support_faq_search' } });
      hit('support_faq_search');
      think(2, 6);
    }
  }

  // ── 8. RARE (5%): Raise a support ticket (only real problems) ──
  if (rand() < 0.05) {
    http.get(`${BASE_URL}/v1/company/support/unread-count`, { headers: authHeaders, tags: { type: 'support_unread_count' } });
    hit('support_unread_count');
    http.get(`${BASE_URL}/v1/company/support/tickets`, { headers: authHeaders, tags: { type: 'support_tickets_list' } });
    hit('support_tickets_list');
    think(3, 8); // User types their issue

    const ticketRes = http.post(`${BASE_URL}/v1/company/support/tickets`,
      JSON.stringify({
        categoryId: 1,
        subject: `Issue from VU ${__VU} - ${Date.now() % 10000}`,
        description: `Support inquiry during 5300 contractor load test by VU ${__VU}`,
        priority: 'NORMAL',
      }),
      { headers: authHeaders, tags: { type: 'support_create_ticket' } }
    );
    hit('support_create_ticket');
    check(ticketRes, { 'POST Raise support ticket responded 200/201': (r) => [200, 201].includes(r.status) });
    if ([200, 201].includes(ticketRes.status))
      console.log(`🎫 [Active: ${getActiveUsers()}] [VU ${__VU}] Raised Ticket by Company #${s.companyId}`);
    think(1, 3);
  }

  // ── 9. MODERATE (60%): Check wallet balance ──
  if (rand() < 0.60) {
    const walletRes = http.get(`${BASE_URL}/v1/payment/wallet?groupTradeId=${s.groupTradeId}`, { headers: authHeaders, tags: { type: 'portal_wallet' } });
    hit('portal_wallet');
    check(walletRes, { 'GET Wallet responded 200': (r) => r.status === 200 });
    http.get(`${BASE_URL}/v1/payment/cards?groupTradeId=${s.groupTradeId}`, { headers: authHeaders, tags: { type: 'portal_cards' } });
    hit('portal_cards');
    think(1, 3);
  }

  // ── 10. FREQUENT (70%): Check notifications ──
  if (rand() < 0.70) {
    const notifRes = http.get(`${BASE_URL}/v1/notifications`, { headers: authHeaders, tags: { type: 'portal_notifications' } });
    hit('portal_notifications');
    check(notifRes, { 'GET Notifications responded 200': (r) => r.status === 200 });
    think(1, 2);
  }

  // ── 11. OCCASIONAL (20%): View profile ──
  if (rand() < 0.20) {
    const profileRes = http.get(`${BASE_URL}/v1/company/profile/contractor-member-details`, { headers: authHeaders, tags: { type: 'portal_profile' } });
    hit('portal_profile');
    check(profileRes, { 'GET Profile responded 200': (r) => r.status === 200 });
    think(1, 3);
  }

  // ── 12. RARE (15%): Check business hours settings ──
  if (rand() < 0.15) {
    const hoursRes = http.get(`${BASE_URL}/v1/company/settings/business-hours?companyId=${s.companyId}&groupId=${s.groupId}`, { headers: authHeaders, tags: { type: 'portal_hours' } });
    hit('portal_hours');
    check(hoursRes, { 'GET Business hours responded 200': (r) => r.status === 200 });
    think(1, 2);
  }

  // Final think-time: simulates contractor closing browser / going idle between sessions
  // Minimum 5s, up to USER_DELAY_SEC (default 10s)
  sleep(5 + rand() * Math.max(0, USER_DELAY_SEC - 5));
}

// Generate Enterprise HTML & Markdown Summary Reports
export function handleSummary(data) {
  return generateLifecycleSummary(data, {
    scenarioName: `HPN ${TARGET_VUS} Contractor Lifecycle Load Test – Batch Size: ${BATCH_SIZE} (${USER_DELAY_SEC}s Pacing)`,
    targetVUs: TARGET_VUS,
    reportPrefix: `lifecycle-${TARGET_VUS}-contractors`,
  });
}
