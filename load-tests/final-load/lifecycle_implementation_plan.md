# Implementation Plan: HPN 2,500 Contractor Lifecycle Load Test

## Goal

Build the full k6 load test for the HPN platform: 2,500 persistent VUs across a 55-minute lifecycle test — onboarding, active work, idle/Wave 2 overlap, full stress phase, and stepped cooldown. All VU state (token, companyId, groupId) is VU-local and persists across the entire test without re-authentication.

---

## User Review Required

> [!IMPORTANT]
> **JWT TTL / Refresh Token — Unresolved**
> The codebase has no refresh-token endpoint. The plan implements **Case A** (re-login + re-OTP on `401`). If the JWT TTL exceeds 55 minutes, no extra OTP calls will occur at all. If TTL < 55m, re-auth will trigger automatically. The implementation handles both cases transparently — no hardcoded estimate.

> [!WARNING]
> **`token-store.js` exists in the load-tests/utils directory but is currently empty (0 bytes — the file the user had open).** The plan does NOT use it as a shared module. The new lifecycle scenario stores all session state in VU-local variables inside the scenario file itself. The existing `token-store.js` file can remain empty and unused.

> [!CAUTION]
> **The existing `contractors.js` imports `token-store.js`**. The new lifecycle scenario does NOT use `contractors.js` or `token-store.js` — it generates contractor identities dynamically via `synthetic-contractor.js`. Existing tier1–tier5 scenarios are unaffected.

---

## Open Questions

> [!IMPORTANT]
> **Lead pre-seeding script**: The plan includes `lead-seeder.js` as a Node.js script to be run before Phase 4. It requires an **admin JWT token** to call `POST /v1/company/lead` for 7,000 lead records. Who should provide the admin credentials for the seeder? Should it be run in staging only?

---

## Codebase Research Summary

**Existing utilities:**
- [`load-tests/config.js`](file:///home/wadmin/Desktop/hpn%20automation%20test/load-tests/config.js) — `BASE_URL`, `TEST_OTP = '733702'`, `TEST_PASSWORD = 'Test@1234'`
- [`load-tests/utils/reporter.js`](file:///home/wadmin/Desktop/hpn%20automation%20test/load-tests/utils/reporter.js) — `generateLoadTestSummary(data, options)` → HTML/Markdown/console reports. **Will be reused.**
- [`load-tests/utils/contractors.js`](file:///home/wadmin/Desktop/hpn%20automation%20test/load-tests/utils/contractors.js) — reads pre-registered accounts from JSON data files. **NOT used by the new lifecycle scenario** (lifecycle creates synthetic identities).

**Existing onboarding API flow** (confirmed from [`tier4-public-onboarding.js`](file:///home/wadmin/Desktop/hpn%20automation%20test/load-tests/scenarios/tier4-public-onboarding.js) + [`contractor-onboarding.spec.ts`](file:///home/wadmin/Desktop/hpn%20automation%20test/tests/auth/contractor-onboarding.spec.ts)):
- `POST /v1/company/onboarding/check-group-availability` — `{ zipCode }`
- `POST /v1/company/onboarding/company-info-find-group` — `{ companyName, primaryContactName, email, phoneNumber, primaryTradeId, targetPincode }`
- `POST /v1/company/onboarding/company-details` — company info
- `POST /v1/company/onboarding/select-plan` — plan selection
- `POST /v1/payment/authorize` — test card
- `POST /v1/auth/verify-otp` — static OTP `733702` → `accessToken`

**CSV data**: 259 unique groups confirmed. First 125 extracted (see seat allocator plan below).

**npm scripts**: 15 existing k6 scripts. Three new `lifecycle` scripts will be added.

---

## Proposed Changes

### Component 1: Data File

---

#### [NEW] `load-tests/data/group-zips.json`

Generated from `HPN_SDA_Master_List_India_Team_v1.4.xlsx - ZIP Allocation.csv`.
Contains exactly 125 groups — one entry per group, providing the ZIP code used by the seat allocator.

```json
[
  { "groupName": "Augusta, ME",       "groupId": "1",  "state": "ME", "zipCode": "03901" },
  { "groupName": "Concord, NH",       "groupId": "2",  "state": "NH", "zipCode": "03031" },
  { "groupName": "Worcester County",  "groupId": "5",  "state": "MA", "zipCode": "01005" },
  ...
  { "groupName": "Group 125",         "groupId": "X",  "state": "XX", "zipCode": "XXXXX" }
]
```

**How generated**: `node load-tests/utils/group-zip-builder.js` (one-time setup script, reads CSV, writes this file).

---

### Component 2: Utility Modules

---

#### [NEW] `load-tests/utils/seat-allocator.js`

Maps `__VU` (1–2500) to a unique `{ groupIndex, groupName, groupId, zipCode, tradeId, tradeSlot }`.

**Core logic:**
```javascript
// 125 groups × 20 trade slots = 2,500 unique seats
// VU 1    → group index 0, trade slot 1  (Group "Augusta, ME", tradeId 1)
// VU 20   → group index 0, trade slot 20 (Group "Augusta, ME", tradeId 20)
// VU 21   → group index 1, trade slot 1  (Group "Concord, NH", tradeId 1)
// VU 1501 → group index 75, trade slot 1 (Wave 2 starts at group 76)
// VU 2500 → group index 124, trade slot 20

export function getSeatForVU(vuId) {
  const zeroIdx    = vuId - 1;              // 0-indexed
  const groupIdx   = Math.floor(zeroIdx / 20); // 0–124
  const tradeSlot  = (zeroIdx % 20) + 1;   // 1–20
  const group      = GROUPS[groupIdx];
  return {
    groupIndex: groupIdx,
    groupName:  group.groupName,
    groupId:    group.groupId,
    zipCode:    group.zipCode,
    tradeId:    tradeSlot,   // tradeId 1–20 maps to the 20 available primary trades
    tradeSlot,
  };
}
```

Used in the init section of the scenario file to pre-compute `myZipCode`, `myTradeId`, `myGroupId`.

---

#### [NEW] `load-tests/utils/synthetic-contractor.js`

Generates a **unique, deterministic** contractor identity per VU.

**Fields generated per VU:**
```javascript
export function generateContractorIdentity(vuId) {
  // Email: deterministic, unique per VU, valid for yopmail bypass
  const email = `hpnlt${vuId.toString().padStart(4,'0')}@yopmail.com`;

  // Name: deterministic from VU index into name lists
  const firstName = FIRST_NAMES[vuId % FIRST_NAMES.length];
  const lastName  = LAST_NAMES[(Math.floor(vuId / FIRST_NAMES.length)) % LAST_NAMES.length];
  const fullName  = `${firstName} ${lastName}`;

  // Company: unique per VU
  const prefix  = PREFIXES[vuId % PREFIXES.length];
  const suffix  = SUFFIXES[Math.floor(vuId / PREFIXES.length) % SUFFIXES.length];
  const companyName = `${prefix} Contracting ${suffix} ${vuId}`;
  const dbaName     = `${prefix} Pro ${vuId}`;

  // EIN: deterministic, 9-digit, non-colliding
  const einBase = (10000000 + vuId).toString().slice(0, 9);
  const ein     = `${einBase.slice(0,2)}-${einBase.slice(2)}`;

  // Phone: unique per VU
  const areaCode = 200 + (vuId % 800);
  const exchange = 200 + Math.floor(vuId / 800) % 800;
  const line     = (1000 + (vuId % 9000)).toString().slice(0,4);
  const phone    = `${areaCode}${exchange}${line}`;

  return { email, fullName, firstName, lastName, companyName, dbaName, ein, phone };
}
```

---

#### [NEW] `load-tests/utils/phase-clock.js`

Returns the current test phase based on elapsed seconds and `__VU`.

```javascript
// Returns one of:
// 'onboard'      → VU should perform onboarding
// 'active_wave1' → VU 1–1500, active work
// 'idle'         → VU 1–1000, idle polling
// 'settle'       → Wave 2 VUs that finished onboarding, t=25–30m
// 'full_active'  → All 2,500, t=30–50m
// 'cooldown'     → t=50–55m

export function getPhase(vuId, elapsedSec, hasToken) {
  if (!hasToken) return 'onboard';   // No token → always onboard first

  const isWave1 = vuId <= 1500;
  const isWave2 = vuId > 1500;

  if (elapsedSec >= 3000) return 'cooldown';    // t >= 50m
  if (elapsedSec >= 1800) return 'full_active'; // t >= 30m

  if (isWave1) {
    if (elapsedSec < 600)  return 'active_wave1'; // already onboarded, t < 10m shouldn't reach here
    if (elapsedSec < 1200) return 'active_wave1'; // t=10–20m: all Wave 1 active
    if (elapsedSec < 1800) {                       // t=20–30m
      return vuId <= 1000 ? 'idle' : 'active_wave1';
    }
  }

  if (isWave2) {
    // Wave 2 VUs won't reach this function until they have a token
    return elapsedSec < 1800 ? 'settle' : 'full_active';
  }

  return 'active_wave1';
}
```

---

#### [NEW] `load-tests/utils/group-zip-builder.js`

One-time Node.js setup script (not k6). Reads the CSV, extracts first 125 groups, writes `load-tests/data/group-zips.json`.

```javascript
// Run once: node load-tests/utils/group-zip-builder.js
// Input:  HPN_SDA_Master_List_India_Team_v1.4.xlsx - ZIP Allocation.csv
// Output: load-tests/data/group-zips.json  (125 entries)
```

---

### Component 3: Scenario Files

---

#### [NEW] `load-tests/scenarios/contractor-lifecycle-2500.js`

The main 55-minute production test. Single `ramping-vus` scenario, 2,500 persistent VUs.

**File structure:**

```
┌── imports ──────────────────────────────────────────────────────────────┐
│  import { CONFIG } from '../config.js'                                  │
│  import { getSeatForVU } from '../utils/seat-allocator.js'             │
│  import { generateContractorIdentity } from '../utils/synthetic-...js' │
│  import { getPhase } from '../utils/phase-clock.js'                     │
│  import { generateLoadTestSummary } from '../utils/reporter.js'         │
│  import { Counter, Trend } from 'k6/metrics'                           │
└─────────────────────────────────────────────────────────────────────────┘

┌── VU-local state (OUTSIDE default function) ────────────────────────────┐
│  // These persist for the full 55-minute lifetime of this VU            │
│  let myToken      = null;   // JWT access token                         │
│  let myCompanyId  = null;   // from OTP verify response                 │
│  let myGroupId    = null;   // from OTP verify response                 │
│  let myEmail      = null;   // set at test start from synthetic identity│
│  let myZipCode    = null;   // from seat allocator                      │
│  let myTradeId    = null;   // from seat allocator                      │
│  let myIdentity   = null;   // full synthetic identity object           │
│  let mySeat       = null;   // seat allocator output                    │
│  let initialized  = false;  // set true after first iteration setup     │
└─────────────────────────────────────────────────────────────────────────┘

┌── export const options ────────────────────────────────────────────────┐
│  Single scenario: hpn_lifecycle                                         │
│  executor: ramping-vus                                                  │
│  10 stages covering 55 minutes                                          │
│  thresholds: all SLAs from the architecture document                    │
└─────────────────────────────────────────────────────────────────────────┘

┌── export default function() ───────────────────────────────────────────┐
│  if (!initialized) → seed VU-local variables from seat allocator       │
│                                                                         │
│  const elapsed = ... (seconds since test start)                         │
│  const phase   = getPhase(__VU, elapsed, myToken)                       │
│                                                                         │
│  switch(phase):                                                         │
│    'onboard'      → runOnboarding()                                     │
│    'active_wave1' → runActiveWork()                                     │
│    'idle'         → runIdlePoll()                                       │
│    'settle'       → runIdlePoll()  (Wave 2 settle = same as idle)      │
│    'full_active'  → runFullActive()                                     │
│    'cooldown'     → runCooldown()                                       │
└─────────────────────────────────────────────────────────────────────────┘
```

**`runOnboarding()` — the 6-step flow:**

```javascript
function runOnboarding() {
  const headers = { 'Content-Type': 'application/json' };

  // Step 1: Check group availability
  const availRes = http.post(
    `${BASE_URL}/v1/company/onboarding/check-group-availability`,
    JSON.stringify({ zipCode: myZipCode }),
    { headers, tags: { type: 'onboard_step1' } }
  );
  if (![200, 201].includes(availRes.status)) return;

  // Step 2: Find group + submit first contact info
  const findGroupRes = http.post(
    `${BASE_URL}/v1/company/onboarding/company-info-find-group`,
    JSON.stringify({
      companyName:        myIdentity.companyName,
      primaryContactName: myIdentity.fullName,
      email:              myEmail,
      phoneNumber:        myIdentity.phone,
      primaryTradeId:     myTradeId,
      targetPincode:      myZipCode,
    }),
    { headers, tags: { type: 'onboard_step2' } }
  );
  const groupBody = findGroupRes.json();
  // Extract groupId from response if available
  const resolvedGroupId = groupBody?.data?.groupId || mySeat.groupId;

  // Step 3: Company details
  http.post(
    `${BASE_URL}/v1/company/onboarding/company-details`,
    JSON.stringify({
      companyName: myIdentity.companyName,
      dbaName:     myIdentity.dbaName,
      ein:         myIdentity.ein,
      website:     `https://www.hpntest${__VU}.com`,
      groupId:     resolvedGroupId,
    }),
    { headers, tags: { type: 'onboard_step3' } }
  );

  // Step 4: Select plan
  http.post(
    `${BASE_URL}/v1/company/onboarding/select-plan`,
    JSON.stringify({ planId: 1, groupId: resolvedGroupId }),
    { headers, tags: { type: 'onboard_step4' } }
  );

  // Step 5: Authorize payment (test card)
  http.post(
    `${BASE_URL}/v1/payment/authorize`,
    JSON.stringify({
      cardNumber: '4000002500003155',
      expMonth: 12, expYear: 2029,
      cvv: '123', zip: myZipCode,
    }),
    { headers, tags: { type: 'onboard_payment' } }
  );

  // Step 6: OTP verify → get JWT  ← ONLY OTP CALL FOR THIS VU
  const verifyRes = http.post(
    `${BASE_URL}/v1/auth/verify-otp`,
    JSON.stringify({ email: myEmail, otp: '733702' }),
    { headers, tags: { type: 'onboard_otp' } }
  );

  if ([200, 201].includes(verifyRes.status)) {
    const body = verifyRes.json();
    const data = body.data || body;
    myToken     = data.accessToken || data.token;
    myCompanyId = data.company?.[0]?.id || data.companyId;
    myGroupId   = data.groups?.[0]?.id  || resolvedGroupId;

    if (myToken) {
      businessOnboardsTotal.add(1);   // ← custom business counter
    }
  }

  sleep(randomBetween(3, 8));
}
```

**`runActiveWork()` — Phase 2 action dispatcher (30/20/15/15/10/10 weights):**

```javascript
function runActiveWork() {
  if (!myToken) return;
  const roll = (((__VU * 2053) + (__ITER * 37)) % 100);

  if      (roll < 30) { browseAndAcceptLead(); }
  else if (roll < 50) { viewAndUpdateProfile(); }
  else if (roll < 65) { createLead(); }
  else if (roll < 80) { browseAndDeclineLead(); }
  else if (roll < 90) { viewDashboardAndNotifications(); }
  else                { addWalletBalance(); }

  sleep(randomBetween(3, 8));
}
```

**`runFullActive()` — Phase 4 action dispatcher (15/13/22/12/12/10/8/5/3 weights):**

Same pattern as `runActiveWork()` with the Phase 4 weight distribution.

**`runIdlePoll()` — lightweight background activity:**

```javascript
function runIdlePoll() {
  if (!myToken) return;
  const authHeaders = { Authorization: `Bearer ${myToken}`, 'Content-Type': 'application/json' };

  http.get(`${BASE_URL}/v1/notifications/unread-count`,
    { headers: authHeaders, tags: { type: 'notifications' } });

  sleep(30);  // 30-second interval between notification checks

  http.get(`${BASE_URL}/v1/company/lead/list`,
    { headers: authHeaders, tags: { type: 'browse_leads' } });

  sleep(30);  // Total ~60s per idle cycle
}
```

**`runCooldown()` — reduced workload during Phase 5:**

```javascript
function runCooldown() {
  // Only light reads — no writes
  if (!myToken) return;
  const authHeaders = { Authorization: `Bearer ${myToken}` };
  http.get(`${BASE_URL}/v1/notifications/unread-count`,
    { headers: authHeaders, tags: { type: 'notifications' } });
  sleep(randomBetween(15, 30));   // Longer sleep = less requests per VU
}
```

**401 Re-auth helper** (called by all action functions before making API calls):

```javascript
function ensureValidToken() {
  // Called internally; if a request returns 401, this re-authenticates
  // POST /v1/auth/login → POST /v1/auth/verify-otp → update myToken
  // Returns true if token refreshed successfully, false if re-auth failed
}
```

**Business metric counters:**

```javascript
import { Counter } from 'k6/metrics';

const businessOnboardsTotal   = new Counter('business_onboards_total');
const businessLeadsAccepted   = new Counter('business_leads_accepted');
const businessLeadsDeclined   = new Counter('business_leads_declined');
const businessLeadsDisputed   = new Counter('business_leads_disputed');
const businessLeadsCreated    = new Counter('business_leads_created');
const businessWalletTopped    = new Counter('business_wallet_topped');
const businessProfileUpdated  = new Counter('business_profile_updated');
```

**`handleSummary`** — delegates to existing `generateLoadTestSummary()` from `reporter.js`.

---

#### [NEW] `load-tests/scenarios/contractor-lifecycle-smoke.js`

5 VUs, validates the full flow end-to-end (all 5 phases compressed into ~5 minutes using env overrides). No SLA thresholds — just confirms APIs respond.

```javascript
// Smoke test — 5 VUs, ~5 minutes
// Uses same single-scenario + time-branching pattern as the full test
// All phases trigger sequentially at 1/11th of the full time scale:
// t=0–30s  → onboard (5 VUs)
// t=30s–1m → active work
// t=1m–2m  → idle + active (VU 1–3 idle, VU 4–5 active)
// t=2m–4m  → full active (all 5)
// t=4m–5m  → cooldown
```

---

#### [NEW] `load-tests/scenarios/contractor-lifecycle-1000.js`

1,000-VU gate test — same proportional shape as the full test.

```javascript
// Same ramping-vus executor, same phase logic, 1,000 VU max
// Stages:
// { duration: '5m',  target: 1000 }   ramp
// { duration: '5m',  target: 1000 }   stabilise / complete onboarding window
// { duration: '10m', target: 1000 }   active work
// { duration: '5m',  target: 0 }      cooldown
//
// Uses groups 1–50 (1,000 seats: 50 groups × 20 trades)
// Catches: auth failures, seat collisions, DB pool exhaustion, lead-state errors
```

---

### Component 4: Lead Seeder (Pre-test Setup Script)

---

#### [NEW] `load-tests/utils/lead-seeder.js`

Node.js script (not k6) that pre-seeds 7,000 leads before Phase 4.

```javascript
// Run before starting the full test:
// ADMIN_TOKEN=xxx node load-tests/utils/lead-seeder.js

// For each of the 2,500 contractors:
//   POST /v1/company/lead  → creates 1 OFFERED lead assigned to that companyId
//   POST /v1/company/lead  → creates 1 ACCEPTED lead (then calls accept endpoint)
//
// Plus 1,000 COMPLETED + 500 DISPUTED (batched via admin endpoints)

// Requires:
//   - ADMIN_TOKEN env var (admin JWT from the backend team)
//   - contractor-registry.json (list of companyIds from the onboarding phase)
//
// Output: lead-seeder-report.json (confirmation of seeded counts by state)
```

> [!NOTE]
> The lead seeder runs **after** Gate 2 (1,000 VU gate) confirms that onboarding works correctly, and **before** Gate 3 (full 2,500 test). It reads `contractor-registry.json` which is written by the smoke test and 1k gate runs to record successfully onboarded companyIds.

---

### Component 5: package.json Scripts

---

#### [MODIFY] `package.json`

Add 3 new scripts:

```json
"test:k6:lifecycle:smoke":  "k6 run load-tests/scenarios/contractor-lifecycle-smoke.js",
"test:k6:lifecycle:1000":   "k6 run load-tests/scenarios/contractor-lifecycle-1000.js",
"test:k6:lifecycle:2500":   "k6 run load-tests/scenarios/contractor-lifecycle-2500.js",
"test:k6:lifecycle:influx": "k6 run --out influxdb=http://localhost:8086/k6 load-tests/scenarios/contractor-lifecycle-2500.js"
```

---

## File Delivery Summary

```
load-tests/
├── data/
│   └── group-zips.json                          [NEW] — 125 groups from CSV
├── utils/
│   ├── seat-allocator.js                        [NEW] — __VU → group/trade/zip
│   ├── synthetic-contractor.js                  [NEW] — deterministic identity per VU
│   ├── phase-clock.js                           [NEW] — elapsed time → phase name
│   ├── group-zip-builder.js                     [NEW] — one-time CSV→JSON generator
│   └── lead-seeder.js                           [NEW] — Node.js pre-test lead seeder
└── scenarios/
    ├── contractor-lifecycle-smoke.js             [NEW] — 5 VUs, all phases
    ├── contractor-lifecycle-1000.js              [NEW] — 1,000 VU gate
    └── contractor-lifecycle-2500.js              [NEW] — 55-minute production test
package.json                                     [MODIFY] — 4 new npm scripts
```

**Unchanged (no edits):**
- `load-tests/config.js` — already has correct `BASE_URL`, `TEST_OTP`, `TEST_PASSWORD`
- `load-tests/utils/reporter.js` — reused via import, no changes
- `load-tests/utils/contractors.js` — untouched, still used by existing tier1–tier5 tests
- All existing tier1–tier5 scenario files

---

## Verification Plan

### Gate 1 — Smoke

```bash
# Validates all phases work end-to-end with 5 VUs
npm run test:k6:lifecycle:smoke
```

**Pass criteria:**
- All 5 VUs complete onboarding (OTP returns `accessToken`)
- `business_onboards_total` counter = 5
- No HTTP 500 errors
- Active work phase executes at least 1 lead browse per VU

### Gate 2 — 1,000 VU Gate

```bash
npm run test:k6:lifecycle:1000
```

**Pass criteria:**
- `business_onboards_total` ≥ 950 (≥ 95% success rate)
- `http_req_failed` rate < 5%
- No seat collision errors (no two VUs get same group + trade)
- `onboard_step1` p95 < 2,500ms

### Gate 3 — Full 2,500 VU Test

```bash
# Pre-seeder must run first if testing Phase 4 dispute/accept flows
ADMIN_TOKEN=xxx node load-tests/utils/lead-seeder.js

# Then run the full test
npm run test:k6:lifecycle:2500
```

**Pass criteria (all thresholds from architecture document):**
- `http_req_failed` rate < 5%
- `lead_accept` p95 < 1,500ms
- `lead_dispute` p95 < 2,000ms
- `add_balance` p95 < 3,000ms
- `business_onboards_total` ≥ 2,375 (≥ 95% of 2,500)
- All business counters > 0 by Phase 4 end

### Manual Verification

- After smoke: check Azure SQL — confirm 5 new company records exist with status reflecting onboarding completion
- After Gate 2: check DB connection count stays below 250 at peak
- After Gate 3: confirm `business_leads_disputed` > 0 (proves dispute API was reached with valid ACCEPTED leads)
