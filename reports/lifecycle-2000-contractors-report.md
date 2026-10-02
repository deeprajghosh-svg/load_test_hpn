# 🚀 HPN Contractor Lifecycle Load Test Report: HPN 2000 Contractor Lifecycle Load Test (10s Pacing)

**Date:** 2026-10-02T12:13:16.021Z  
**Target Load:** 2000 Concurrent Contractors  
**Verdict:** **🚨 CRITICAL (SLA Breached / Breaking Point)**

---

## 🎯 Executive Summary & Targets vs Percentiles

| Metric | Target SLA | Observed Value | Status |
| :--- | :--- | :--- | :--- |
| **Peak Concurrency** | `2000 VUs` | **2000 VUs** | ✅ Met |
| **Peak Throughput** | - | **106.8 req/sec** | ℹ️ Active |
| **Total Requests** | - | **143727** | ℹ️ Total |
| **Failure Rate** | `< 2%` | **57.03%** (81968 errors) | ❌ FAIL |
| **Average Latency** | `< 1500 ms` | **9118.7 ms** | ❌ FAIL |
| **p(50) (Median)** | `< 1000 ms` | **2484.0 ms** | ❌ FAIL |
| **p(90) Latency** | `< 2000 ms` | **30461.8 ms** | ❌ FAIL |
| **p(95) Latency** | `< 3000 ms` | **30723.6 ms** | ❌ FAIL |
| **p(99) Latency** | `< 5000 ms` | **0.0 ms** | ✅ PASS |
| **Max Latency** | - | **60000.6 ms** | ℹ️ Peak |

---

## 📋 Per-Endpoint Performance Table

| Endpoint / Operation | Total Requests | Req/sec | Avg (ms) | p(50) (ms) | p(90) (ms) | p(95) (ms) | p(99) (ms) | Max (ms) | SLA Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `onboard_simulate` | 39426 | 29.3 | 24770.5 | 30392.5 | 31102.7 | 31287.8 | 0.0 | 45002.5 | 🔴 FAIL |
| `lead_create` | 5527 | 4.1 | 5514.6 | 2282.0 | 15258.0 | 22132.5 | 0.0 | 60000.1 | 🔴 FAIL |
| `lead_received_list` | 5525 | 4.1 | 4637.3 | 1197.1 | 13733.6 | 19674.1 | 0.0 | 60000.1 | 🔴 FAIL |
| `dispute_reasons` | 5521 | 4.1 | 1870.5 | 726.4 | 5436.6 | 6652.2 | 0.0 | 57034.9 | 🔴 FAIL |
| `lead_dispute` | 5516 | 4.1 | 2315.0 | 768.6 | 6856.9 | 8635.0 | 0.0 | 59380.5 | 🔴 FAIL |
| `support_categories` | 5512 | 4.1 | 1817.3 | 702.2 | 5382.8 | 6550.6 | 0.0 | 56742.2 | 🔴 FAIL |
| `support_faqs` | 5510 | 4.1 | 2341.3 | 736.3 | 6799.7 | 8704.7 | 0.0 | 60000.1 | 🔴 FAIL |
| `support_create_ticket` | 5506 | 4.1 | 2674.1 | 1318.7 | 6936.7 | 8718.7 | 0.0 | 54235.9 | 🔴 FAIL |
| `portal_wallet` | 5504 | 4.1 | 3295.4 | 878.9 | 10371.5 | 14327.2 | 0.0 | 60000.3 | 🔴 FAIL |
| `lead_accept` | 2767 | 2.1 | 2451.0 | 1095.3 | 6664.5 | 8233.4 | 0.0 | 53687.0 | 🔴 FAIL |
| `lead_decline` | 2754 | 2.0 | 2457.9 | 973.2 | 6739.2 | 8275.6 | 0.0 | 54002.0 | 🔴 FAIL |
| `wallet_recharge` | 2184 | 1.6 | 6306.8 | 5287.1 | 14837.3 | 16465.8 | 0.0 | 22187.8 | 🔴 FAIL |
| `auth_login` | 2184 | 1.6 | 14475.6 | 12717.1 | 30000.2 | 30000.4 | 0.0 | 30005.2 | 🔴 FAIL |

---

## 🔍 Infrastructure Notes (Server & Database Side)
> *Note: For comprehensive server and database analysis, cross-reference this test window with Azure Monitor / AWS CloudWatch during `2026-10-02T12:13:16.021Z`.*
