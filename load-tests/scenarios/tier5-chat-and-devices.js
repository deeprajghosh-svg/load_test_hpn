import http from 'k6/http';
import { check, group } from 'k6';
import { CONFIG } from '../config.js';
import { getContractorForVU, loginContractor } from '../utils/contractors.js';
import { generateLoadTestSummary } from '../utils/reporter.js';

const VUS = parseInt(__ENV.VUS || '2');

export const options = {
  vus: VUS,
  duration: __ENV.DURATION || '10s',
  thresholds: {
    'http_req_duration{type:chat_api}': ['p(95)<200'],
    'http_req_duration{type:device_api}': ['p(95)<200'],
    http_req_failed: ['rate<0.05'],
  },
};

export default function () {
  const contractor = getContractorForVU(__VU, __ITER);
  const auth = loginContractor(contractor);
  const authHeaders = {
    'Content-Type': 'application/json',
  };

  if (auth && auth.token) {
    authHeaders['Authorization'] = `Bearer ${auth.token}`;

    group('Tier 5: Real-Time Chat & Device Registration', function () {
      // 1. Register Mobile Device Token
      const devicePayload = JSON.stringify({
        fcmToken: `fcm_token_loadtest_${__VU}_${Math.random().toString(36).substring(2, 10)}`,
        platform: 'android',
        deviceModel: 'Test Device 1.0',
      });

      const deviceRes = http.post(
        `${CONFIG.BASE_URL}/v1/devices/register`,
        devicePayload,
        { headers: authHeaders, tags: { type: 'device_api' } }
      );
      check(deviceRes, {
        'Device register responded (200/201/400)': (r) => [200, 201, 400].includes(r.status),
      });

      // 2. Query Lead Chat Messages
      const chatRes = http.get(
        `${CONFIG.BASE_URL}/v1/lead-chat?leadId=00000000-0000-0000-0000-000000000001`,
        { headers: authHeaders, tags: { type: 'chat_api' } }
      );
      check(chatRes, {
        'Chat history responded (200/400/404)': (r) => [200, 400, 404].includes(r.status),
      });
    });
  }
}

export function handleSummary(data) {
  return generateLoadTestSummary(data, {
    scenarioName: 'Tier 5: Real-Time Chat & Device Tracking Test',
    targetVUs: VUS,
  });
}
