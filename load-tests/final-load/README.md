# HPN 10,000 Contractor Lifecycle Load Test — Final Plan & Architecture

This directory contains the finalized architecture specification and step-by-step implementation plan for the HPN 10,000 Contractor Lifecycle Load Test.

## Test Scripts

1. **[contractor-lifecycle-2000.js](file:///home/wadmin/Desktop/hpn%20automation%20test/load-tests/final-load/contractor-lifecycle-2000.js)** (also `contractor-lifecycle-1000.js` and `contractor-lifecycle-400.js`)
   - **Target:** 2,000 Concurrent Contractors (`TARGET_VUS=2000`)
   - **Pacing:** Strict **10-second delay (`USER_DELAY=10`)** between every user action and iteration to eliminate database lockouts and HTTP 408/500 connection timeouts.
   - **Actions Confirmed & Performed:**
     - **Create Lead (POST)**: `POST /v1/company/lead` (generates referral lead with `@yopmail.com`)
     - **Poll Received Leads (GET)**: `GET /v1/company/lead/received-list`
     - **Accept Lead (POST)**: `POST /v1/company/lead/{id}/accept`
     - **Decline Lead (POST)**: `POST /v1/company/lead/{id}/decline` with decline reason
     - **Poll Accepted Leads (GET)**: `GET /v1/company/lead/accepted-list`
     - **Dispute Reasons (GET)**: `GET /v1/dispute-reasons`
     - **Dispute Lead (PATCH)**: `PATCH /v1/company/lead/{id}/status` with `DISPUTED`
     - **Poll Created Leads (GET)**: `GET /v1/company/lead/created-list`
     - **Support GETs**: Categories, FAQs, FAQ Search, Unread Count, Tickets List
     - **Raise Ticket (POST)**: `POST /v1/company/support/tickets`
     - **Portal GETs ("And All")**: Wallet Balance, Saved Cards, Notifications, Contractor Profile, Business Hours
   - **Staged Waves (2,000 users):**
     - 0–2 min: 400 users ramp in smoothly (0.5s initial VU stagger)
     - 2–5 min: 1,000 users active
     - 5–9 min: 1,500 users active
     - 9–14 min: Reach 2,000 users
     - 14–20 min: Sustain 2,000 users (Peak stress)
     - 20–22 min: Graceful ramp down
   - **Command:** `USER_DELAY=10 TARGET_VUS=2000 k6 run load-tests/final-load/contractor-lifecycle-2000.js`
   - **npm script:** `npm run test:load:lifecycle:2000`

2. **[contractor-lifecycle-load.js](file:///home/wadmin/Desktop/hpn%20automation%20test/load-tests/final-load/contractor-lifecycle-load.js)**
   - Universal contractor lifecycle script supporting smoke (6 VUs) up to 5,000 VUs.
   - **Commands:**
     - Smoke test (6 VUs, 30s): `npm run test:load:lifecycle:smoke`
     - 500 VUs: `npm run test:load:lifecycle:500`
     - 1,000 VUs: `npm run test:load:lifecycle:1000`
     - 2,500 VUs: `npm run test:load:lifecycle:2500`
     - 5,000 VUs: `npm run test:load:lifecycle:5000`
     - Stepped Waves (500 -> 1000 -> 2500 -> 5000): `npm run test:load:lifecycle:waves`

3. **[enhanced-reporter.js](file:///home/wadmin/Desktop/hpn%20automation%20test/load-tests/final-load/enhanced-reporter.js)**
   - Generates executive HTML and Markdown reports under `reports/`.
   - Displays Average, `p50` (Median), `p90`, `p95`, `p99`, Max latency, RPS throughput, and per-endpoint pass/fail status.
