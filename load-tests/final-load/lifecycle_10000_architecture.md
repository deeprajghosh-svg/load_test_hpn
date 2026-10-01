# 🏗️ HPN 10,000 Contractor Lifecycle Load Test — Architecture

## The Story This Test Tells

> One major business day on the HPN platform. 5,000 contractors sign up during the morning rush.  
> They start working — accepting leads, topping up wallets, updating profiles.  
> By mid-morning, 2,500 of them go quiet while another 5,000 new contractors sign up simultaneously.  
> By 30 minutes in, **all 10,000 contractors are on the platform at once**:  
> - **5,000 contractors sit idle** (lightweight background polling for notifications/leads)  
> - **5,000 contractors perform active individual tasks** (accepting/declining leads, disputing, topping up wallets, creating leads)  
> This simulates extreme peak platform stress with 10,000 concurrent active & idle sessions.

---

## The Core Architecture Principle

> [!IMPORTANT]
> **One pool of 10,000 persistent VUs. One scenario. No separate scenario blocks.**
>
> VU #4,207 is contractor #4,207 from the moment it starts at t=0 until cooldown at t=55m.  
> Its token, company ID, group, and trade are stored in its own private memory and  
> reused across every phase — never wiped, never re-fetched from another scenario.

```
                   HPN 10,000 LOAD TEST
                            │
               Single ramping-vus scenario
                  10,000 persistent VUs
                            │
         ┌──────────────────┴──────────────────┐
         │                                     │
    VU 1–5000                             VU 5001–10000
    Wave 1                                Wave 2
         │                                     │
    Onboard t=0–10m                      Onboard t=20–30m
    (5,000 VUs ramp in)                  (5,000 VUs ramp in)
         │                                     │
    Active t=10–20m                            │
         │                                     │
    VU 1–2500: idle t=20–30m                   │
    VU 2501–5000: active t=20–30m              │
         │                                     │
         └──────────────────┬──────────────────┘
                            │
               PEAK STRESS PHASE t=30–50m
               10,000 Concurrent VUs
               ├── 5,000 Idle VUs (polling)
               └── 5,000 Active VUs (tasks)
                            │
                    Cooldown t=50–55m
```

---

## Why NOT Multiple Scenarios

```
❌ BROKEN — Multiple k6 scenarios:

  scenario "wave1_onboard" → k6 spawns VU pool A (5,000 goroutines) → finish → DESTROYED
  scenario "wave1_active"  → k6 spawns VU pool B (5,000 new goroutines)
                              myToken = null ← starts blank
                              must re-login, re-OTP
                              VU 427 in pool B ≠ VU 427 in pool A

✅ CORRECT — Single scenario, time-based branching:

  One pool of 10,000 VUs lives for 55 minutes.
  Each VU checks elapsed time + its own __VU number every iteration.
  VU 427 onboards at t=4m → stores token in private variable.
  VU 427 disputes a lead at t=38m → reads same token from same variable.
  No re-login. No re-OTP. Same contractor. Same memory.
```

---

## VU Identity: How Each VU Knows Its Role

Every iteration of `default function()`, each VU evaluates:

```
Each VU iteration:

  elapsed = how long since test started

  ── Who am I? ────────────────────────────────────────
  Wave 1 if __VU <= 5000
  Wave 2 if __VU >  5000

  ── Do I have a token? ───────────────────────────────
  if myToken == null → I haven't onboarded yet → ONBOARD NOW

  ── What time is it? ─────────────────────────────────
  if elapsed < 10m  AND Wave 1  → ONBOARD (5,000 VUs)
  if elapsed 10–20m AND Wave 1  → ACTIVE WORK (5,000 VUs)
  if elapsed 20–30m AND Wave 1  AND __VU <= 2500 → IDLE POLL
  if elapsed 20–30m AND Wave 1  AND __VU > 2500  → ACTIVE WORK
  if elapsed 20–30m AND Wave 2  → ONBOARD (5,000 VUs ramping in)

  ── PEAK PHASE (t=30–50m) — 10,000 Total VUs ────────
  if elapsed 30–50m AND __VU <= 5000 → IDLE POLL (5,000 VUs)
  if elapsed 30–50m AND __VU >  5000 → ACTIVE TASKS (5,000 VUs)

  if elapsed >= 50m             → COOLDOWN (reduce actions, longer sleep)
```

Each VU carries private variables persistent for the full 55 minutes:

| VU-local Variable | Set When | Used In |
|:---|:---|:---|
| `myToken` | End of onboarding (OTP verify) | Every authenticated API call |
| `myCompanyId` | End of onboarding | Lead, payment, dispute endpoints |
| `myGroupId` | End of onboarding | Lead creation, group management |
| `myEmail` | Before onboarding starts | Re-auth fallback on `401` |
| `myZipCode` | Before onboarding starts | Seat allocator output |
| `myTrade` | Before onboarding starts | Lead creation trade targeting |

---

## k6 Executor: Single `ramping-vus` for 10,000 VUs

```javascript
export const options = {
  scenarios: {
    hpn_lifecycle_10k: {                   // ← ONE scenario only
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '5m',  target: 5000  }, // Wave 1 ramps in  (t=0–5m, 5k VUs)
        { duration: '5m',  target: 5000  }, // Wave 1 stabilises (t=5–10m)
        { duration: '10m', target: 5000  }, // Wave 1 works      (t=10–20m)
        { duration: '5m',  target: 10000 }, // Wave 2 ramps in   (t=20–25m, +5k VUs)
        { duration: '5m',  target: 10000 }, // Wave 2 stabilises (t=25–30m)
        { duration: '20m', target: 10000 }, // PEAK LOAD: 5k Active + 5k Idle (t=30–50m)
        { duration: '2m',  target: 6000  }, // Cooldown step 1   (t=50–52m)
        { duration: '1m',  target: 3000  }, // Cooldown step 2   (t=52–53m)
        { duration: '1m',  target: 1000  }, // Cooldown step 3   (t=53–54m)
        { duration: '1m',  target: 0     }, // Cooldown step 4   (t=54–55m)
      ],
      gracefulRampDown: '30s',
    },
  },

  thresholds: {
    // Onboarding SLAs
    'http_req_duration{type:onboard_step1}':   ['p(95)<3000', 'p(99)<6000'],
    'http_req_duration{type:onboard_payment}': ['p(95)<5000', 'p(99)<8000'],
    // Lead action SLAs
    'http_req_duration{type:lead_accept}':     ['p(95)<2000', 'p(99)<4000'],
    'http_req_duration{type:lead_decline}':    ['p(95)<2000', 'p(99)<4000'],
    'http_req_duration{type:lead_dispute}':    ['p(95)<2500', 'p(99)<5000'],
    'http_req_duration{type:lead_create}':     ['p(95)<3500', 'p(99)<7000'],
    // Profile & balance SLAs
    'http_req_duration{type:add_balance}':     ['p(95)<3500', 'p(99)<7000'],
    'http_req_duration{type:update_profile}':  ['p(95)<2500', 'p(99)<5000'],
    // Read SLAs
    'http_req_duration{type:browse_leads}':    ['p(95)<1500', 'p(99)<3000'],
    'http_req_duration{type:notifications}':   ['p(95)<800',  'p(99)<1500'],
    // Global gate
    http_req_failed:                           ['rate<0.05'],
  },
};
```

---

## Phase-by-Phase Breakdown (10,000 VUs)

### Phase 1 — Wave 1 Onboarding (t = 0 → 10 min, 5,000 VUs)
- VUs 1–5,000 arrive progressively via the ramp.
- Each VU performs the 6-step onboarding sequence.
- OTP is called **once per VU**. Token stored in VU local memory.

### Phase 2 — Wave 1 Active Work (t = 10 → 20 min, 5,000 VUs)
- All 5,000 Wave 1 VUs perform realistic contractor tasks (lead accept/decline, profile update, wallet topup, lead creation).

### Phase 3A & 3B — Overlap Phase (t = 20 → 30 min)
- **3A (Wave 1)**: VU 1–2,500 enter idle polling mode; VU 2501–5000 remain active.
- **3B (Wave 2)**: VU 5001–10000 ramp in (5,000 new VUs) and complete onboarding.

### Phase 4 — Peak Stress Phase (t = 30 → 50 min, 10,000 VUs Total)
- **5,000 Idle VUs** (VU 1–5000): Lightweight background polling (notification checks every ~30s, lead list refresh every ~60s).
- **5,000 Active VUs** (VU 5001–10000): Perform heavy individual contractor actions:
  - Lead Accept (15%)
  - Lead Decline (13%)
  - Browse Inbox (22%)
  - Dispute Lead (12%)
  - Create / Refer Lead (12%)
  - Add Wallet Balance (10%)
  - Update Profile / Settings (8%)
  - Group / Trade Dashboard (5%)
  - Notifications (3%)

---

## Seat Allocation Math for 10,000 Contractors

```
Groups used in this test   : 250 groups (out of 259 available in master CSV)
Trades per group            : 20 primary trades
Slots per trade per group   : 2 slots
Total unique capacity       : 250 groups × 20 trades × 2 slots = 10,000 seats
Contractors per group       : 10,000 / 250 = 40 contractors per group
```

> [!NOTE]
> **40 members per group is well under the 49-member group capacity limit!**  
> Every VU gets a unique `(group, trade, slot)` assignment. Zero waitlist collisions.

---

## OTP and Token Summary (10,000 VUs)

| Phase | OTP calls | Reason |
|:---|:---|:---|
| Phase 1 | 5,000 (1 per VU) | Wave 1 registration |
| Phase 2 | 0 | Token reused |
| Phase 3A | 0 | Token reused |
| Phase 3B | 5,000 (1 per VU) | Wave 2 registration |
| Phase 4 | ~200–500 (est.) | Only on 401 JWT expiry fallback |
| Phase 5 | 0 | Token reused |
| **Total** | **~10,200–10,500** | Across 55 minutes for 10,000 VUs |

---

## Three-Gate Execution Sequence

```bash
# Gate 1: Smoke — 10 VUs validate the full flow end-to-end
npm run test:k6:lifecycle:smoke

# Gate 2: 2,500 VU intermediate gate (2,500 active + 2,500 idle)
npm run test:k6:lifecycle:2500

# Gate 3: Full 10,000 VU production stress test (5,000 active + 5,000 idle)
npm run test:k6:lifecycle:10000
```
