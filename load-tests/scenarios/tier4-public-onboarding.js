import http from 'k6/http';
import { check, group } from 'k6';
import { CONFIG } from '../config.js';
import { generateLoadTestSummary } from '../utils/reporter.js';

const VUS = parseInt(__ENV.VUS || '2');

export const options = {
  vus: VUS,
  duration: __ENV.DURATION || '10s',
  thresholds: {
    'http_req_duration{type:find_group}': ['p(95)<300'],
    'http_req_duration{type:common_reference}': ['p(95)<50'],
    http_req_failed: ['rate<0.05'],
  },
};

export default function () {
  const headers = { 'Content-Type': 'application/json' };

  group('Tier 4: Public Onboarding & Territory Search', function () {
    // 1. Step 1 - Show My Group (Find Group)
    const findGroupPayload = JSON.stringify({
      companyName: 'Test Load Contractor LLC',
      primaryContactName: 'Test Contact',
      email: `loadtest_${__VU}_${Math.floor(Math.random() * 10000)}@yopmail.com`,
      phoneNumber: '5551234567',
      primaryTradeId: 1,
      targetPincode: '04097',
    });

    const findGroupRes = http.post(
      `${CONFIG.BASE_URL}/v1/company/onboarding/company-info-find-group`,
      findGroupPayload,
      { headers, tags: { type: 'find_group' } }
    );
    check(findGroupRes, {
      'Find group responded (200/201/400)': (r) => [200, 201, 400].includes(r.status),
      'Find group under 300ms SLA': (r) => r.timings.duration < 300,
    });

    // 2. Common Trades reference list
    const tradesRes = http.get(`${CONFIG.BASE_URL}/v1/common/trades`, {
      headers,
      tags: { type: 'common_reference' },
    });
    check(tradesRes, {
      'Common trades responded (200)': (r) => r.status === 200,
    });

    // 3. Common Tiers reference list
    const tiersRes = http.get(`${CONFIG.BASE_URL}/v1/common/tiers`, {
      headers,
      tags: { type: 'common_reference' },
    });
    check(tiersRes, {
      'Common tiers responded (200)': (r) => r.status === 200,
    });
  });
}

export function handleSummary(data) {
  return generateLoadTestSummary(data, {
    scenarioName: 'Tier 4: Public Onboarding & Reference Data Test',
    targetVUs: VUS,
  });
}
