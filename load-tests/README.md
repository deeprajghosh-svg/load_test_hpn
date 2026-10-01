# 🚀 K6 Load & Performance Testing Suite (Contractor-Focused)

This directory contains automated performance, load, stress, and spike test scripts using [Grafana k6](https://k6.io/).

It loads **real contractor accounts** dynamically from project data files (`pincode-04097.json`, `pincode-03282.json`, `pincode-10553.json`, and `cascade-contractors.json`) to simulate realistic multi-user contractor portal traffic.

---

## 📁 Directory Structure

```text
load-tests/
├── config.js                      # Base URLs, auth defaults & SLA thresholds
├── README.md                      # Documentation & execution guide
├── utils/
│   └── contractors.js             # Parses real JSON data & distributes accounts to VUs
└── scenarios/
    ├── contractor-portal-load.js  # Main contractor load test (login, profile, leads, notifs, cards)
    ├── contractor-stress-test.js  # High-concurrency stress test up to 200 contractors
    ├── contractor-spike-test.js   # Sudden surge of contractors accessing incoming leads
    ├── public-endpoints.js        # Health checks, OpenAPI spec, discovery endpoints
    ├── smoke-test.js              # Minimal sanity check (1 VU, 10s)
    └── api-auth-flow.js           # Generic single-user auth verification
```

---

## 🏃 Available Load Test Commands

### 1. High-Capacity Contractor Scale Test (10,000 Users) 🚀
Simulates massive traffic scaling up to **10,000 concurrent contractors** across multiple stages:
```bash
npm run test:k6:contractor:10000
# or directly:
k6 run load-tests/scenarios/contractor-scale-10000.js
```

### 2. High-Capacity Scale Test (2,000 Users)
```bash
npm run test:k6:contractor:2000
```

### 3. Contractor Portal Load Test (100 Users)
```bash
npm run test:k6:contractor
```

### 4. Contractor Stress Test (System Capacity & Breaking Point)
Ramps up beyond 100 up to **200 concurrent contractors** hitting the contractor backend to determine system capacity and breaking limits:
```bash
npm run test:k6:contractor:stress
# or directly:
k6 run load-tests/scenarios/contractor-stress-test.js
```

### 3. Contractor Lead Rush / Spike Test (100 Instant Surge)
Simulates sudden traffic surge when **100 contractors** simultaneously receive and inspect lead notifications:
```bash
npm run test:k6:contractor:spike
# or directly:
k6 run load-tests/scenarios/contractor-spike-test.js
```

### 4. Smoke & Public Endpoints Tests
```bash
npm run test:k6:smoke
npm run test:k6:public
```

---

## 👥 How Real Contractor Accounts are Distributed

`load-tests/utils/contractors.js` reads all active registered contractor accounts across:
- `data/pincode-04097.json`
- `data/pincode-03282.json`
- `data/pincode-10553.json`
- `data/cascade-contractors.json`
- `data/cascade-contractors-10553.json`

During execution:
- Each virtual user (`__VU`) is assigned a distinct real contractor email from the pool.
- Each iteration performs real contractor authentication (email + password + OTP) followed by authenticated contractor APIs (`/v1/company/profile/contractor-member-details`, `/v1/company/lead/list`, `/v1/notifications`, `/v1/payment/cards`, etc.).
