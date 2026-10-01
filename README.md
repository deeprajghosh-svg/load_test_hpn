# HPN Automation Test Suite — Command Cheat Sheet

This repository contains end-to-end Playwright automation tests for the Home Professional Network (HPN) Contractor Platform, Admin Portal, Security Audits, and Lead Routing.

---

## 📋 Quick Run Cheatsheet

### 1. Contractor Onboarding (Step 1 → Step 5)

| Scenario | Command |
| :--- | :--- |
| **Onboard by Specific ZIP Code** | `ZIP_CODE=03282 npx playwright test tests/auth/contractor-onboarding.spec.ts --headed` |
| **Onboard by Group Name (Auto-resolves ZIP from CSV)** | `GROUP_NAME="Augusta, ME" npx playwright test tests/auth/contractor-onboarding.spec.ts --headed` |
| **Onboard with Default Settings** | `npx playwright test tests/auth/contractor-onboarding.spec.ts --headed` |

---

### 2. Contractor Vetting, Admin Approval & Full Lifecycle

| Scenario | Command |
| :--- | :--- |
| **Full Lifecycle (Vetting → Admin Approval → Wallet $1000 → Trades → 3 Reps)** | `npx playwright test tests/auth/contractor-vetting.spec.ts --headed` |
| **Invite 1 Rep for Specific Contractor** | `CONTRACTOR_EMAIL=t7301@yopmail.com npx playwright test tests/auth/team-invite-rep.spec.ts --headed` |
| **Invite 1 Rep (Auto-picks latest active contractor from `trades.json`)** | `npx playwright test tests/auth/team-invite-rep.spec.ts --headed` |
| **Group Vetting Approval Flow** | `npx playwright test tests/auth/group-vetting-approval.spec.ts --headed` |
| **Step 1: Join Albany Group** | `npx playwright test tests/auth/step1-join-albany-group.spec.ts --headed` |
| **Step 2: Upload Vetting Docs** | `npx playwright test tests/auth/step2-upload-vetting-docs.spec.ts --headed` |
| **Step 3: Admin Approval for Albany Group** | `npx playwright test tests/auth/step3-admin-approval.spec.ts --headed` |

---

### 3. Referral Lead Tests (Direct & Multi-Tier Cascade)

| Scenario | Command |
| :--- | :--- |
| **Multi-Tier Cascade Routing (Primary Decline → Secondary Decline → Tertiary Accept — Pincode 04097)** | `npx playwright test tests/leads/referral-lead-cascade-04097.spec.ts --headed` |
| **Direct Lead Tests (Accept, Decline, Dispute — Pincode 04097)** | `npx playwright test tests/leads/referral-lead-04097.spec.ts --headed` |
| **Multi-Tier Cascade Routing (Primary → Secondary → Tertiary — Pincode 03282)** | `npx playwright test tests/leads/referral-lead-cascade.spec.ts --headed` |
| **Multi-Tier Cascade Routing (Pincode 10553)** | `npx playwright test tests/leads/referral-lead-cascade-10553.spec.ts --headed` |
| **Albany Group (01236) Lead Cascade & Admin History** | `npx playwright test tests/leads/albany-lead-cascade.spec.ts --headed` |
| **Lead Dispute Flow (Accepted Lead → Admin Dispute API → Admin UI)** | `npx playwright test tests/leads/dispute-accepted-lead.spec.ts --headed` |

---

### 4. Admin Content & Resources Management

| Scenario | Command |
| :--- | :--- |
| **Admin Create Resource & Contractor Portal Verification** | `npx playwright test tests/resources/add-resources.spec.ts -g "TC01" --headed` |
| **Admin Create Network Announcement & Contractor Verification** | `npx playwright test tests/resources/add-resources.spec.ts -g "TC02" --headed` |
| **Admin Create Group-Specific Announcement (Concord Only)** | `npx playwright test tests/resources/add-resources.spec.ts -g "TC03" --headed` |
| **Run All Resource & Announcement Tests** | `npx playwright test tests/resources/add-resources.spec.ts --headed` |

---

### 5. Utilities & Account Verification

| Scenario | Command |
| :--- | :--- |
| **Live Navigation & Active Membership Audit (All 9 Contractors in 04097)** | `npx playwright test tests/utils/check-04097-contractors-live.spec.ts --headed` |
| **Fund All Unfunded Active Wallets (04097)** | `npx playwright test tests/utils/fund-unfunded-wallets.spec.ts --headed` |
| **Refund Cascade Wallets** | `npx playwright test tests/utils/refund-cascade-wallets.spec.ts --headed` |
| **Configure Cascade Trades (Pincode 03282)** | `npx playwright test tests/utils/configure-cascade-trades.spec.ts --headed` |
| **Configure Cascade Trades (Pincode 10553)** | `npx playwright test tests/utils/configure-cascade-trades-10553.spec.ts --headed` |
| **Update Cleaning Secondary & Tertiary Trades** | `npx playwright test tests/utils/update-cleaning-trades.spec.ts --headed` |

---

### 6. Security, API & OWASP Tests

| Suite | Command |
| :--- | :--- |
| **10-User API Response Time & Latency Benchmark (Per-User Breakdown)** | `npx playwright test tests/security/multi-user-response-time.spec.ts` |
| **API Response Time & Latency Benchmarks (Swagger Spec)** | `npx playwright test tests/security/api-response-time.spec.ts` |
| **Authentication & Session Security (OWASP API2)** | `npx playwright test tests/security/auth-security.spec.ts` |
| **IDOR & Multi-Tenancy Isolation (OWASP API1)** | `npx playwright test tests/security/idor-tenant-isolation.spec.ts` |
| **Injection, XSS & Input Sanitization (OWASP API10)** | `npx playwright test tests/security/injection-input-sanitization.spec.ts` |
| **RBAC & Broken Function Authorization (OWASP API5)** | `npx playwright test tests/security/rbac-bfla-security.spec.ts` |
| **Security Headers & Information Disclosure (OWASP API7/8)** | `npx playwright test tests/security/security-headers-info-leak.spec.ts` |
| **Run Entire Security Test Suite** | `npx playwright test tests/security/` |

---

### 7. Playwright General Utilities

| Description | Command |
| :--- | :--- |
| **List All Registered Tests in the Suite** | `npx playwright test --list` |
| **Open Interactive Playwright UI Mode** | `npx playwright test --ui` |
| **Open Last Generated HTML Test Report** | `npx playwright show-report` |
| **Run Entire Test Suite Headless** | `npx playwright test` |
| **Run Entire Test Suite Headed** | `npx playwright test --headed` |
