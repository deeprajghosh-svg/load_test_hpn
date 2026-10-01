# 🏗️ HPN 2,500 Contractor Lifecycle Load Test — Architecture

## The Story This Test Tells

> One business day on the HPN platform. 1,500 contractors sign up in the morning rush.  
> They start working — accepting leads, topping up wallets, updating profiles.  
> By mid-morning, 1,000 of them go quiet. Another 1,000 new contractors sign up simultaneously.  
> By 30 minutes in, all 2,500 are fully active — the real platform stress begins.  
> This simulates a complete HPN business day lifecycle under realistic load.

---

## The Core Architecture Principle

> [!IMPORTANT]
> **One pool of 2,500 persistent VUs. One scenario. No separate scenario blocks.**
>
> VU #427 is contractor #427 from the moment it starts at t=0 until cooldown at t=55m.  
> Its token, company ID, group, and trade are stored in its own private memory and  
> reused across every phase — never wiped, never re-fetched from another scenario.

```
                    HPN LOAD TEST
                         │
              Single ramping-vus scenario
                 2,500 persistent VUs
                         │
        ┌────────────────┴────────────────┐
        │                                 │
    VU 1–1500                         VU 1501–2500
    Wave 1                            Wave 2
        │                                 │
   Onboard t=0–10m                  Onboard t=20–30m
   (arrive at ramp start)           (arrive at t=20m stage)
        │                                 │
   Active t=10–20m                        │
        │                                 │
   VU 1–1000: idle t=20–30m              │
   VU 1001–1500: active t=20–30m         │
        │                                 │
        └───────────────┬─────────────────┘
                        │
              All 2,500 active t=30–50m
                        │
                 Cooldown t=50–55m
```

---

## Why NOT Multiple Scenarios

```
❌ BROKEN — Multiple k6 scenarios:

  scenario "wave1_onboard" → k6 spawns VU pool A (1,500 goroutines) → they finish → DESTROYED
  scenario "wave1_active"  → k6 spawns VU pool B (1,500 new goroutines)
                              myToken = null ← starts blank, knows nothing about Pool A
                              must re-login, re-OTP, doesn't know companyId or groupId
                              VU 427 in pool B ≠ VU 427 in pool A

✅ CORRECT — Single scenario, time-based branching:

  One pool of 2,500 VUs lives for 55 minutes.
  Each VU checks elapsed time + its own __VU number every iteration.
  VU 427 onboards at t=4m → stores token in private variable.
  VU 427 disputes a lead at t=38m → reads same token from same variable.
  No re-login. No re-OTP. Same contractor. Same memory.
```

---

## VU Identity: How a Single VU Knows What to Do

Every iteration of `default function()`, each VU runs this decision tree:

```
Each VU iteration:

  elapsed = how long since test started

  ── Who am I? ────────────────────────────────────────
  Wave 1 if __VU <= 1500
  Wave 2 if __VU >  1500

  ── Do I have a token? ───────────────────────────────
  if myToken == null → I haven't onboarded yet → ONBOARD NOW

  ── What time is it? ─────────────────────────────────
  if elapsed < 10m  AND Wave 1  → ONBOARD
  if elapsed 10–20m AND Wave 1  → ACTIVE WORK
  if elapsed 20–30m AND Wave 1  AND __VU <= 1000 → IDLE POLL
  if elapsed 20–30m AND Wave 1  AND __VU > 1000  → ACTIVE WORK
  if elapsed 20–30m AND Wave 2  → ONBOARD (just arrived via ramp stage)
  if elapsed >= 30m             → FULL ACTIVE (all 2,500)
  if elapsed >= 50m             → COOLDOWN (reduce actions, longer sleep)
```

Each VU carries three private variables that persist for the full 55 minutes:

| VU-local Variable | Set When | Used In |
|:---|:---|:---|
| `myToken` | End of onboarding (OTP verify) | Every authenticated API call |
| `myCompanyId` | End of onboarding | Lead, payment, dispute endpoints |
| `myGroupId` | End of onboarding | Lead creation, group management |
| `myEmail` | Before onboarding starts | Re-auth fallback on `401` |
| `myZipCode` | Before onboarding starts | Seat allocator output |
| `myTrade` | Before onboarding starts | Lead creation trade targeting |

---

## k6 Executor: Single `ramping-vus` with Time Stages

```javascript
export const options = {
  scenarios: {
    hpn_lifecycle: {                      // ← ONE scenario only
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '5m',  target: 1500 }, // Wave 1 ramps in  (t=0–5m)
        { duration: '5m',  target: 1500 }, // Wave 1 stabilises (t=5–10m)
        { duration: '10m', target: 1500 }, // Wave 1 works      (t=10–20m)
        { duration: '5m',  target: 2500 }, // Wave 2 ramps in   (t=20–25m)
        { duration: '5m',  target: 2500 }, // Wave 2 stabilises (t=25–30m)
        { duration: '20m', target: 2500 }, // All 2,500 active  (t=30–50m)
        { duration: '2m',  target: 1500 }, // Cooldown step 1   (t=50–52m)
        { duration: '1m',  target: 1000 }, // Cooldown step 2   (t=52–53m)
        { duration: '1m',  target: 500  }, // Cooldown step 3   (t=53–54m)
        { duration: '1m',  target: 0    }, // Cooldown step 4   (t=54–55m)
      ],
      gracefulRampDown: '30s',
    },
  },

  thresholds: {
    // Onboarding SLAs
    'http_req_duration{type:onboard_step1}':   ['p(95)<2500', 'p(99)<5000'],
    'http_req_duration{type:onboard_payment}': ['p(95)<5000', 'p(99)<8000'],
    // Lead action SLAs
    'http_req_duration{type:lead_accept}':     ['p(95)<1500', 'p(99)<3000'],
    'http_req_duration{type:lead_decline}':    ['p(95)<1500', 'p(99)<3000'],
    'http_req_duration{type:lead_dispute}':    ['p(95)<2000', 'p(99)<5000'],
    'http_req_duration{type:lead_create}':     ['p(95)<3000', 'p(99)<6000'],
    // Profile & balance SLAs
    'http_req_duration{type:add_balance}':     ['p(95)<3000', 'p(99)<6000'],
    'http_req_duration{type:update_profile}':  ['p(95)<2000', 'p(99)<4000'],
    // Read SLAs
    'http_req_duration{type:browse_leads}':    ['p(95)<1000', 'p(99)<2000'],
    'http_req_duration{type:notifications}':   ['p(95)<500',  'p(99)<1000'],
    // Global gate
    http_req_failed:                           ['rate<0.05'],
  },
};
```

---

## Phase-by-Phase Detail

### Phase 1 — Wave 1 Onboarding (t = 0 → 10 min, VU 1–1500)

VUs 1–1500 arrive progressively via the ramp. Every VU that arrives checks `myToken == null` → it's new → onboard now.

| Step | API Call | Tag |
|:---|:---|:---|
| 1 | `POST /v1/company/onboarding/check-group-availability` | `onboard_step1` |
| 2 | `POST /v1/company/onboarding/company-info-find-group` | `onboard_step2` |
| 3 | `POST /v1/company/onboarding/company-details` | `onboard_step3` |
| 4 | `POST /v1/company/onboarding/select-plan` | `onboard_step4` |
| 5 | `POST /v1/payment/authorize` | `onboard_payment` |
| 6 | `POST /v1/auth/verify-otp` | `onboard_otp` |

After step 6, the VU stores `accessToken`, `companyId`, `groupId` into its private variables. **OTP is called once. Never again (unless 401).**

---

### Phase 2 — Wave 1 Active Work (t = 10 → 20 min, VU 1–1500)

All 1,500 VUs now have tokens. They pull their token from private memory and perform real contractor work.

| Business Action | Weight | APIs Called |
|:---|:---|:---|
| Browse leads + Accept | 30% | `GET /lead/list`, `POST /lead/{id}/accept` |
| View profile + Update settings | 20% | `GET /contractor-member-details`, `PATCH /settings/business-hours` |
| Create / refer a lead | 15% | `POST /company/lead` |
| Browse + Decline | 15% | `GET /lead/list`, `POST /lead/{id}/decline` |
| Dashboard + Notifications | 10% | `GET /group-management`, `GET /notifications` |
| Add wallet balance | 10% | `POST /payment/deposit` |

Think time between actions: `sleep(random(3, 8) seconds)` — real human pacing.

---

### Phase 3A — Wave 1 Partial Idle (t = 20 → 30 min, VU 1–1000)

A deterministic subset — not random. VUs with `__VU <= 1000` enter idle mode. They still hold their token and perform lightweight background polling — exactly what a contractor does when they step away from their desk.

| Idle Action | Interval |
|:---|:---|
| `GET /v1/notifications/unread-count` | Every ~30 seconds |
| `GET /v1/company/lead/list` | Every ~60 seconds |

VUs 1001–1500 continue full active work from Phase 2.

---

### Phase 3B — Wave 2 Onboarding (t = 20 → 30 min, VU 1501–2500)

VUs 1501–2500 enter via the t=20m ramp stage. They arrive with `myToken == null` — they know they need to onboard. They go through the identical 6-step registration sequence as Wave 1, using the seat allocator offset at VU index 1501+ (Groups 76–125, same 20 trades).

By t=30m:
- VU 1–1500: all have tokens from Phase 1 (saved ≥20 minutes ago)
- VU 1501–2500: all have tokens just obtained

---

### Phase 4 — Full 2,500 Active Together (t = 30 → 50 min)

The main stress phase. All 2,500 VUs use their VU-local tokens with no re-authentication.

| Business Action | Weight | APIs Called |
|:---|:---|:---|
| Accept lead | 15% | `GET /lead/list`, `POST /lead/{id}/accept` |
| Decline lead | 13% | `GET /lead/list`, `POST /lead/{id}/decline` |
| Browse lead inbox | 22% | `GET /lead/list`, `GET /lead/accepted-list` |
| Dispute lead | 12% | `GET /lead/accepted-list`, `PATCH /lead/{id}/status` |
| Create / refer lead | 12% | `POST /company/lead` |
| Add wallet balance | 10% | `POST /payment/deposit` |
| Update profile / business hours | 8% | `PATCH /settings/business-hours` |
| Dashboard + group management | 5% | `GET /group-management`, `GET /common/trades` |
| Notification polling | 3% | `GET /notifications/unread-count` |

> [!NOTE]
> The accept/decline split (15%/13%) should be tuned to match expected real-world business behaviour. The values above are starting points — adjust based on your product team's data.

Action selection is **deterministic per VU per iteration** using a stable hash of `__VU × prime + __ITER`. This ensures reproducible results between test runs rather than random selection that produces different distributions every time.

---

### Phase 5 — Stepped Cooldown (t = 50 → 55 min)

A stepped ramp-down — not an instant kill. This lets you observe how the platform recovers:

```
t=50m  2,500 VUs → each reduces action frequency, increases sleep time
t=52m  1,500 VUs → stop wallet and lead-create actions (expensive writes only)
t=53m  1,000 VUs → notifications polling only
t=54m    500 VUs → health check reads only
t=55m      0 VUs → test ends
```

What to observe during cooldown:
- API error rate returning to baseline
- DB connection pool draining below 50 active connections
- Queue latency returning to < 100ms
- CPU on App Service dropping below 30%

---

## OTP and Token Lifecycle

### The Rule: OTP Is Called Once Per VU, Per Session

```
VU #427 full timeline — OTP call count:

  t=+4m  Onboards → POST /auth/verify-otp → receives JWT_A         [OTP call #1]
         Saves: myToken = JWT_A, myCompanyId = 8832, myEmail = "..."

  t=+12m Accepts a lead using JWT_A                                 [No OTP]
  t=+18m Creates a lead using JWT_A                                 [No OTP]
  t=+24m Idle poll using JWT_A                                      [No OTP]
  t=+33m Disputes a lead using JWT_A                                [No OTP]
  t=+41m API returns 401 → JWT_A expired
         → POST /auth/login + POST /auth/verify-otp → JWT_B        [OTP call #2]
         → Retries dispute with JWT_B
  t=+44m Adds balance using JWT_B                                   [No OTP]
  t=+52m Idle poll using JWT_B                                      [No OTP]

  Total OTP calls for VU 427 across 55 minutes: 2
```

### OTP Call Count Across the Full Test

| Phase | OTP calls | Reason |
|:---|:---|:---|
| Phase 1 | ~1,500 (1 per VU) | Wave 1 registration |
| Phase 2 | 0 | All tokens valid from Phase 1 |
| Phase 3A | 0 | Idle VUs already have tokens |
| Phase 3B | ~1,000 (1 per VU) | Wave 2 registration |
| Phase 4 | ~50–125 (estimated) | Only on JWT expiry (401 fallback) |
| Phase 5 | 0 | All tokens refreshed in Phase 4 if needed |
| **Total** | **~2,550–2,625** | Across 55 minutes, all 2,500 VUs |

---

## Data Strategy

### Seat Allocation: Exact Capacity Math

```
Groups used in this test  : 125  (out of 259 available in master CSV)
Trades per group           : 20
Total unique slots         : 125 × 20 = 2,500   ← exactly covers the test
```

The seat allocator maps `__VU` to a unique `(group, trade, zip)` triple:

```
VU 1    → Group 1  (Augusta, ME   / 03901) + Trade slot 1
VU 20   → Group 1  (Augusta, ME   / 03901) + Trade slot 20
VU 21   → Group 2  (Concord, NH   / 03031) + Trade slot 1  ← ZIP rotates
VU 1500 → Group 75 (...)                   + Trade slot 20
VU 1501 → Group 76 (...)                   + Trade slot 1  ← Wave 2 begins
VU 2500 → Group 125(...)                   + Trade slot 20
```

No two VUs share the same `(group, trade)` — zero seat collisions, zero waitlists.

### Lead State Pools (Pre-seeded Before Phase 4)

> [!IMPORTANT]
> Do not have all 2,500 contractors creating fresh leads to generate work. Pre-seed leads in the correct states before the test starts, so contractors immediately have something to act on.

| Lead Pool | Count | State | Used For |
|:---|:---|:---|:---|
| Available leads | 2,500 | `OFFERED` | Accept / Decline testing in Phase 4 |
| Accepted leads | 1,500 | `ACCEPTED` | Dispute testing in Phase 4 |
| Referral leads | 1,000 | `COMPLETED` | Browse / history view |
| Historical leads | 500 | `DISPUTED` | Dashboard history browsing |

Total pre-seeded: **~5,500 leads** in correct states, distributed across the 2,500 contractor companies.

---

## File Structure

```
load-tests/
├── data/
│   └── group-zips.json                       ← 125 groups, 1 ZIP each (generated once)
├── utils/
│   ├── seat-allocator.js                     ← __VU → { group, trade, zipCode }
│   ├── synthetic-contractor.js               ← generates unique email, EIN, company per VU
│   └── phase-clock.js                        ← returns current phase based on elapsed time
└── scenarios/
    ├── contractor-lifecycle-smoke.js          ← 5 VUs, validates all phases end-to-end
    ├── contractor-lifecycle-1000.js           ← Gate: 1,000 VUs, Phase 1 + Phase 2 only
    └── contractor-lifecycle-2500.js           ← Full 55-minute production test
```

> [!NOTE]
> There is no `token-store.js` as a shared module. Tokens live in VU-local variables  
> (`let myToken = null`) declared outside `export default function()` in the scenario file.  
> Each VU has its own isolated copy — this is correct k6 behaviour.

---

## Metrics: Track Business Actions, Not Just HTTP

k6 `Counters` and `Trends` track both levels:

**Business action counters (custom):**

| Metric Name | Incremented When |
|:---|:---|
| `business_onboards_total` | VU completes full 6-step registration |
| `business_leads_accepted` | `POST /lead/{id}/accept` returns 200 |
| `business_leads_declined` | `POST /lead/{id}/decline` returns 200 |
| `business_leads_disputed` | `PATCH /lead/{id}/status` → `DISPUTED` returns 200 |
| `business_leads_created` | `POST /company/lead` returns 201 |
| `business_wallet_topped` | `POST /payment/deposit` returns 200/201 |
| `business_profile_updated` | `PATCH /settings/business-hours` returns 200 |

**HTTP metrics (per type tag):** p50 / p90 / p95 / p99 / error rate / 4xx / 5xx / 429 / timeouts per endpoint.

---

## Three-Gate Execution Sequence

```bash
# Gate 1: Smoke — 5 VUs validate the full flow end-to-end
# Confirms: onboarding works, token reuse works, all lead actions respond
npm run test:k6:lifecycle:smoke

# Gate 2: 1,000-contractor intermediate run
# Catches: auth problems, seat collisions, DB pool exhaustion, lead-state errors
# Only Phase 1 (0–5m onboarding) + Phase 2 (5–20m active work)
npm run test:k6:lifecycle:1000

# Gate 3: Full 55-minute production test — only after Gate 2 is clean
npm run test:k6:lifecycle:2500

# Optional: Live Grafana dashboard via InfluxDB output
npm run test:k6:lifecycle:influx
```

---

## Infrastructure Monitoring Checklist (Phase 4, t=30–50m)

| Layer | Metric | Target | Alert At |
|:---|:---|:---|:---|
| **API** | p95 response time (all endpoints) | < 2,000ms | > 5,000ms |
| **API** | HTTP error rate (4xx+5xx) | < 5% | > 10% |
| **API** | HTTP 429 (rate-limit) rate | < 5% | > 15% |
| **DB** | Active connections | < 250 | > 280 |
| **DB** | Lock wait time | < 100ms | > 500ms |
| **DB** | CPU | < 70% | > 85% |
| **App Service** | CPU | < 80% | > 90% |
| **App Service** | Memory | < 75% | > 90% |
| **Background workers** | Queue latency | < 2s | > 10s |
| **Recovery (cooldown)** | Error rate returning to baseline | < 1% by t=55m | — |
