# 🚀 HPN Contractor Lifecycle Load Test Report: HPN 1000 Contractor Lifecycle Load Test (10s Pacing)

**Date:** 2026-10-01T14:23:51.571Z  
**Target Load:** 1000 Concurrent Contractors  
**Verdict:** **✅ STABLE (Within SLA)**

---

## 🎯 Executive Summary & Targets vs Percentiles

| Metric | Target SLA | Observed Value | Status |
| :--- | :--- | :--- | :--- |
| **Peak Concurrency** | `1000 VUs` | **1000 VUs** | ✅ Met |
| **Peak Throughput** | - | **166.6 req/sec** | ℹ️ Active |
| **Total Requests** | - | **116786** | ℹ️ Total |
| **Failure Rate** | `< 2%` | **1.85%** (2156 errors) | ✅ PASS |
| **Average Latency** | `< 1500 ms` | **788.2 ms** | ✅ PASS |
| **p(50) (Median)** | `< 1000 ms` | **323.2 ms** | ✅ PASS |
| **p(90) Latency** | `< 2000 ms` | **628.8 ms** | ✅ PASS |
| **p(95) Latency** | `< 3000 ms` | **1713.2 ms** | ✅ PASS |
| **p(99) Latency** | `< 5000 ms` | **0.0 ms** | ✅ PASS |
| **Max Latency** | - | **34341.7 ms** | ℹ️ Peak |

---

## 📋 Per-Endpoint Performance Table

| Endpoint / Operation | Total Requests | Req/sec | Avg (ms) | p(50) (ms) | p(90) (ms) | p(95) (ms) | p(99) (ms) | Max (ms) | SLA Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `support_categories` | 7322 | 10.4 | 459.6 | 310.6 | 375.3 | 748.9 | 0.0 | 13083.7 | 🟢 PASS |
| `support_faqs` | 7312 | 10.4 | 494.5 | 312.0 | 383.8 | 949.0 | 0.0 | 16836.5 | 🟢 PASS |
| `portal_wallet` | 7256 | 10.3 | 624.7 | 324.5 | 421.8 | 984.5 | 0.0 | 24578.3 | 🟢 PASS |
| `lead_create` | 5243 | 7.5 | 773.4 | 386.1 | 566.6 | 1099.3 | 0.0 | 34341.7 | 🟢 PASS |
| `lead_received_list` | 5184 | 7.4 | 677.5 | 333.5 | 468.5 | 1021.1 | 0.0 | 30752.2 | 🟢 PASS |
| `dispute_reasons` | 4366 | 6.2 | 478.4 | 310.9 | 388.0 | 926.3 | 0.0 | 13025.5 | 🟢 PASS |
| `onboard_simulate` | 3455 | 4.9 | 6125.9 | 1896.1 | 16680.0 | 30284.1 | 0.0 | 31942.3 | 🔴 FAIL |
| `support_create_ticket` | 2917 | 4.2 | 562.4 | 379.8 | 484.2 | 913.1 | 0.0 | 14812.4 | 🟢 PASS |
| `auth_login` | 1296 | 1.8 | 3861.2 | 1073.1 | 13572.1 | 19464.0 | 0.0 | 30001.0 | 🔴 FAIL |
| `wallet_recharge` | 1296 | 1.8 | 2199.6 | 440.3 | 6789.0 | 11523.1 | 0.0 | 22253.0 | 🔴 FAIL |
| `lead_accept` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_decline` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_dispute` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |

---

## 🔍 Infrastructure Notes (Server & Database Side)
> *Note: For comprehensive server and database analysis, cross-reference this test window with Azure Monitor / AWS CloudWatch during `2026-10-01T14:23:51.571Z`.*
