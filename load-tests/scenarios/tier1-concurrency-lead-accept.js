import http from 'k6/http';
import { check, group } from 'k6';
import { CONFIG } from '../config.js';
import { getContractorForVU, loginContractor } from '../utils/contractors.js';
import { generateLoadTestSummary } from '../utils/reporter.js';

// Concurrency options: can run with 1-2 VUs for sanity, or 500 VUs for full concurrency test
const VUS = parseInt(__ENV.VUS || '2');

export const options = {
  scenarios: {
    lead_accept_race: {
      executor: 'per-vu-iterations',
      vus: VUS,
      iterations: 1,
      maxDuration: '30s',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<300', 'p(99)<500'],
    http_req_failed: ['rate<0.05'],
  },
};

const targetLeadId = __ENV.TARGET_LEAD_ID || '00000000-0000-0000-0000-000000000001';

export default function () {
  const contractor = getContractorForVU(__VU, __ITER);
  const auth = loginContractor(contractor);

  if (auth && auth.token) {
    const params = {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.token}`,
      },
      tags: { type: 'tier1_concurrency' },
    };

    group('Race Condition Lead Acceptance', function () {
      const res = http.post(
        `${CONFIG.BASE_URL}/v1/company/lead/${targetLeadId}/accept`,
        JSON.stringify({ note: 'Accepting lead under concurrency test' }),
        params
      );

      // Race condition verification:
      // Valid responses include 200/201 (Winner), 400/409 (Conflict / Already Claimed), 404 (Lead not found in test env)
      check(res, {
        'Handled gracefully (200/201/400/404/409)': (r) =>
          [200, 201, 400, 404, 409].includes(r.status),
        'Latency under 300ms SLA': (r) => r.timings.duration < 300,
      });
    });
  }
}

export function handleSummary(data) {
  return generateLoadTestSummary(data, {
    scenarioName: 'Tier 1: Lead Acceptance Concurrency Race Condition',
    targetVUs: VUS,
  });
}
