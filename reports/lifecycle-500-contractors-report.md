# 🚀 HPN Contractor Lifecycle Load Test Report: HPN 500 Contractor Lifecycle Load Test (5s Pacing)

**Date:** 2026-10-01T14:08:20.172Z  
**Target Load:** 2 Concurrent Contractors  
**Verdict:** **✅ STABLE (Within SLA)**

---

## 🎯 Executive Summary & Targets vs Percentiles

| Metric | Target SLA | Observed Value | Status |
| :--- | :--- | :--- | :--- |
| **Peak Concurrency** | `500 VUs` | **2 VUs** | ✅ Met |
| **Peak Throughput** | - | **0.9 req/sec** | ℹ️ Active |
| **Total Requests** | - | **24** | ℹ️ Total |
| **Failure Rate** | `< 2%` | **0.00%** (0 errors) | ✅ PASS |
| **Average Latency** | `< 1500 ms` | **536.6 ms** | ✅ PASS |
| **p(50) (Median)** | `< 1000 ms` | **347.1 ms** | ✅ PASS |
| **p(90) Latency** | `< 2000 ms` | **1298.9 ms** | ✅ PASS |
| **p(95) Latency** | `< 3000 ms` | **1318.6 ms** | ✅ PASS |
| **p(99) Latency** | `< 5000 ms` | **0.0 ms** | ✅ PASS |
| **Max Latency** | - | **1484.3 ms** | ℹ️ Peak |

---

## 📋 Per-Endpoint Performance Table

| Endpoint / Operation | Total Requests | Req/sec | Avg (ms) | p(50) (ms) | p(90) (ms) | p(95) (ms) | p(99) (ms) | Max (ms) | SLA Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `onboard_simulate` | 4 | 0.1 | 1205.6 | 1293.3 | 1431.2 | 1457.8 | 0.0 | 1484.3 | 🟢 PASS |
| `auth_login` | 2 | 0.1 | 944.0 | 944.0 | 1245.2 | 1282.9 | 0.0 | 1320.5 | 🟢 PASS |
| `wallet_recharge` | 2 | 0.1 | 382.3 | 382.3 | 417.9 | 422.3 | 0.0 | 426.8 | 🟢 PASS |
| `lead_create` | 1 | 0.0 | 428.8 | 428.8 | 428.8 | 428.8 | 0.0 | 428.8 | 🟢 PASS |
| `support_faqs` | 1 | 0.0 | 348.1 | 348.1 | 348.1 | 348.1 | 0.0 | 348.1 | 🟢 PASS |
| `lead_received_list` | 1 | 0.0 | 415.0 | 415.0 | 415.0 | 415.0 | 0.0 | 415.0 | 🟢 PASS |
| `support_categories` | 1 | 0.0 | 304.8 | 304.8 | 304.8 | 304.8 | 0.0 | 304.8 | 🟢 PASS |
| `portal_wallet` | 1 | 0.0 | 322.2 | 322.2 | 322.2 | 322.2 | 0.0 | 322.2 | 🟢 PASS |
| `dispute_reasons` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_accept` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_decline` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `support_create_ticket` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_dispute` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |

---

## 🔍 Infrastructure Notes (Server & Database Side)
> *Note: For comprehensive server and database analysis, cross-reference this test window with Azure Monitor / AWS CloudWatch during `2026-10-01T14:08:20.172Z`.*
