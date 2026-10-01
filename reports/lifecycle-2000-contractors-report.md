# 🚀 HPN Contractor Lifecycle Load Test Report: HPN 2000 Contractor Lifecycle Load Test (2s Pacing)

**Date:** 2026-10-01T14:40:06.489Z  
**Target Load:** 2 Concurrent Contractors  
**Verdict:** **✅ STABLE (Within SLA)**

---

## 🎯 Executive Summary & Targets vs Percentiles

| Metric | Target SLA | Observed Value | Status |
| :--- | :--- | :--- | :--- |
| **Peak Concurrency** | `2000 VUs` | **2 VUs** | ✅ Met |
| **Peak Throughput** | - | **3.6 req/sec** | ℹ️ Active |
| **Total Requests** | - | **118** | ℹ️ Total |
| **Failure Rate** | `< 2%` | **0.00%** (0 errors) | ✅ PASS |
| **Average Latency** | `< 1500 ms` | **359.7 ms** | ✅ PASS |
| **p(50) (Median)** | `< 1000 ms` | **304.4 ms** | ✅ PASS |
| **p(90) Latency** | `< 2000 ms` | **407.8 ms** | ✅ PASS |
| **p(95) Latency** | `< 3000 ms` | **610.9 ms** | ✅ PASS |
| **p(99) Latency** | `< 5000 ms` | **0.0 ms** | ✅ PASS |
| **Max Latency** | - | **1464.1 ms** | ℹ️ Peak |

---

## 📋 Per-Endpoint Performance Table

| Endpoint / Operation | Total Requests | Req/sec | Avg (ms) | p(50) (ms) | p(90) (ms) | p(95) (ms) | p(99) (ms) | Max (ms) | SLA Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `portal_wallet` | 6 | 0.2 | 307.9 | 308.3 | 318.0 | 318.8 | 0.0 | 319.6 | 🟢 PASS |
| `support_categories` | 6 | 0.2 | 319.6 | 295.1 | 377.7 | 414.2 | 0.0 | 450.8 | 🟢 PASS |
| `lead_received_list` | 6 | 0.2 | 348.5 | 324.7 | 415.7 | 450.2 | 0.0 | 484.8 | 🟢 PASS |
| `lead_dispute` | 6 | 0.2 | 371.1 | 329.4 | 486.8 | 561.0 | 0.0 | 635.2 | 🟢 PASS |
| `support_create_ticket` | 6 | 0.2 | 350.8 | 354.4 | 365.8 | 368.2 | 0.0 | 370.7 | 🟢 PASS |
| `lead_create` | 6 | 0.2 | 400.3 | 403.9 | 415.7 | 416.3 | 0.0 | 416.8 | 🟢 PASS |
| `support_faqs` | 6 | 0.2 | 298.2 | 300.5 | 310.3 | 312.4 | 0.0 | 314.6 | 🟢 PASS |
| `dispute_reasons` | 6 | 0.2 | 293.4 | 290.9 | 305.6 | 306.6 | 0.0 | 307.5 | 🟢 PASS |
| `onboard_simulate` | 4 | 0.1 | 1209.2 | 1382.4 | 1461.6 | 1462.8 | 0.0 | 1464.1 | 🟢 PASS |
| `lead_accept` | 3 | 0.1 | 323.4 | 317.9 | 336.3 | 338.5 | 0.0 | 340.8 | 🟢 PASS |
| `lead_decline` | 3 | 0.1 | 303.6 | 305.1 | 305.8 | 305.9 | 0.0 | 306.0 | 🟢 PASS |
| `wallet_recharge` | 2 | 0.1 | 286.2 | 286.2 | 288.3 | 288.5 | 0.0 | 288.8 | 🟢 PASS |
| `auth_login` | 2 | 0.1 | 603.4 | 603.4 | 623.2 | 625.7 | 0.0 | 628.2 | 🟢 PASS |

---

## 🔍 Infrastructure Notes (Server & Database Side)
> *Note: For comprehensive server and database analysis, cross-reference this test window with Azure Monitor / AWS CloudWatch during `2026-10-01T14:40:06.490Z`.*
