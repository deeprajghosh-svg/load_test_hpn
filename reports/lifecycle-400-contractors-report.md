# 🚀 HPN Contractor Lifecycle Load Test Report: HPN 400 Contractor Lifecycle Load Test (10s Pacing)

**Date:** 2026-10-01T14:06:51.969Z  
**Target Load:** 400 Concurrent Contractors  
**Verdict:** **✅ STABLE (Within SLA)**

---

## 🎯 Executive Summary & Targets vs Percentiles

| Metric | Target SLA | Observed Value | Status |
| :--- | :--- | :--- | :--- |
| **Peak Concurrency** | `400 VUs` | **400 VUs** | ✅ Met |
| **Peak Throughput** | - | **98.3 req/sec** | ℹ️ Active |
| **Total Requests** | - | **71736** | ℹ️ Total |
| **Failure Rate** | `< 2%` | **1.12%** (807 errors) | ✅ PASS |
| **Average Latency** | `< 1500 ms` | **607.4 ms** | ✅ PASS |
| **p(50) (Median)** | `< 1000 ms` | **318.8 ms** | ✅ PASS |
| **p(90) Latency** | `< 2000 ms` | **420.4 ms** | ✅ PASS |
| **p(95) Latency** | `< 3000 ms` | **1052.8 ms** | ✅ PASS |
| **p(99) Latency** | `< 5000 ms` | **0.0 ms** | ✅ PASS |
| **Max Latency** | - | **31243.9 ms** | ℹ️ Peak |

---

## 📋 Per-Endpoint Performance Table

| Endpoint / Operation | Total Requests | Req/sec | Avg (ms) | p(50) (ms) | p(90) (ms) | p(95) (ms) | p(99) (ms) | Max (ms) | SLA Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `lead_received_list` | 8082 | 11.1 | 541.7 | 324.8 | 393.4 | 957.6 | 0.0 | 29154.3 | 🟢 PASS |
| `support_categories` | 4828 | 6.6 | 391.2 | 307.9 | 345.9 | 500.5 | 0.0 | 10995.2 | 🟢 PASS |
| `support_faqs` | 4828 | 6.6 | 402.3 | 308.8 | 357.6 | 943.7 | 0.0 | 11372.7 | 🟢 PASS |
| `portal_wallet` | 3271 | 4.5 | 485.9 | 317.3 | 366.2 | 626.1 | 0.0 | 22067.1 | 🟢 PASS |
| `onboard_simulate` | 933 | 1.3 | 7045.7 | 3772.0 | 16411.3 | 30293.1 | 0.0 | 31243.9 | 🔴 FAIL |
| `auth_login` | 530 | 0.7 | 3894.5 | 1493.9 | 11550.9 | 15775.3 | 0.0 | 29421.2 | 🔴 FAIL |
| `wallet_recharge` | 530 | 0.7 | 2644.0 | 1004.8 | 7433.9 | 13753.3 | 0.0 | 19876.7 | 🔴 FAIL |

---

## 🔍 Infrastructure Notes (Server & Database Side)
> *Note: For comprehensive server and database analysis, cross-reference this test window with Azure Monitor / AWS CloudWatch during `2026-10-01T14:06:51.970Z`.*
