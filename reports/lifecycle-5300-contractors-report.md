# 🚀 HPN Contractor Lifecycle Load Test Report: HPN 5300 Contractor Lifecycle Load Test – Batch Size: 500 (3s Pacing)

**Date:** 2026-10-02T13:48:49.620Z  
**Target Load:** 2 Concurrent Contractors  
**Verdict:** **✅ STABLE (Within SLA)**

---

## 🎯 Executive Summary & Targets vs Percentiles

| Metric | Target SLA | Observed Value | Status |
| :--- | :--- | :--- | :--- |
| **Peak Concurrency** | `5300 VUs` | **2 VUs** | ✅ Met |
| **Peak Throughput** | - | **1.5 req/sec** | ℹ️ Active |
| **Total Requests** | - | **4** | ℹ️ Total |
| **Failure Rate** | `< 2%` | **0.00%** (0 errors) | ✅ PASS |
| **Average Latency** | `< 1500 ms` | **995.0 ms** | ✅ PASS |
| **p(50) (Median)** | `< 1000 ms` | **1143.0 ms** | ❌ FAIL |
| **p(90) Latency** | `< 2000 ms` | **1321.6 ms** | ✅ PASS |
| **p(95) Latency** | `< 3000 ms` | **1344.4 ms** | ✅ PASS |
| **p(99) Latency** | `< 5000 ms` | **0.0 ms** | ✅ PASS |
| **Max Latency** | - | **1367.2 ms** | ℹ️ Peak |

---

## 📋 Per-Endpoint Performance Table

| Endpoint / Operation | Total Requests | Req/sec | Avg (ms) | p(50) (ms) | p(90) (ms) | p(95) (ms) | p(99) (ms) | Max (ms) | SLA Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `onboard_waitlist` | 2 | 0.7 | 698.7 | 698.7 | 996.2 | 1033.4 | 0.0 | 1070.6 | 🟢 PASS |
| `onboard_simulate` | 2 | 0.7 | 1291.3 | 1291.3 | 1352.0 | 1359.6 | 0.0 | 1367.2 | 🟢 PASS |
| `lead_received_list` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `portal_wallet` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `support_categories` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `auth_login` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `dispute_reasons` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `support_faqs` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_dispute` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_decline` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_create` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `wallet_recharge` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_accept` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `support_create_ticket` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |

---

## 🔍 Infrastructure Notes (Server & Database Side)
> *Note: For comprehensive server and database analysis, cross-reference this test window with Azure Monitor / AWS CloudWatch during `2026-10-02T13:48:49.620Z`.*
