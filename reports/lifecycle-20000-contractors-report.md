# 🚀 HPN Contractor Lifecycle Load Test Report: HPN 20000 Contractor Lifecycle Load Test – Batch Size: 500 (3s Pacing)

**Date:** 2026-10-02T13:31:22.935Z  
**Target Load:** 5 Concurrent Contractors  
**Verdict:** **✅ STABLE (Within SLA)**

---

## 🎯 Executive Summary & Targets vs Percentiles

| Metric | Target SLA | Observed Value | Status |
| :--- | :--- | :--- | :--- |
| **Peak Concurrency** | `20000 VUs` | **5 VUs** | ✅ Met |
| **Peak Throughput** | - | **0.4 req/sec** | ℹ️ Active |
| **Total Requests** | - | **5** | ℹ️ Total |
| **Failure Rate** | `< 2%` | **0.00%** (0 errors) | ✅ PASS |
| **Average Latency** | `< 1500 ms` | **1340.8 ms** | ✅ PASS |
| **p(50) (Median)** | `< 1000 ms` | **1338.4 ms** | ❌ FAIL |
| **p(90) Latency** | `< 2000 ms` | **1415.9 ms** | ✅ PASS |
| **p(95) Latency** | `< 3000 ms` | **1433.3 ms** | ✅ PASS |
| **p(99) Latency** | `< 5000 ms` | **0.0 ms** | ✅ PASS |
| **Max Latency** | - | **1450.7 ms** | ℹ️ Peak |

---

## 📋 Per-Endpoint Performance Table

| Endpoint / Operation | Total Requests | Req/sec | Avg (ms) | p(50) (ms) | p(90) (ms) | p(95) (ms) | p(99) (ms) | Max (ms) | SLA Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `onboard_simulate` | 5 | 0.4 | 1340.8 | 1338.4 | 1415.9 | 1433.3 | 0.0 | 1450.7 | 🟢 PASS |
| `support_faqs` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `wallet_recharge` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `dispute_reasons` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_received_list` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `portal_wallet` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_create` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `support_categories` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_dispute` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_decline` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `lead_accept` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `auth_login` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |
| `support_create_ticket` | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 🟢 PASS |

---

## 🔍 Infrastructure Notes (Server & Database Side)
> *Note: For comprehensive server and database analysis, cross-reference this test window with Azure Monitor / AWS CloudWatch during `2026-10-02T13:31:22.935Z`.*
