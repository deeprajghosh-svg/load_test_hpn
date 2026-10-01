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
    'http_req_duration{type:read_leads}': ['p(95)<250'],
    'http_req_duration{type:read_territory}': ['p(95)<350'],
    'http_req_duration{type:read_notifs}': ['p(95)<100'],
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

    group('Tier 2: Contractor Heavy Read Dashboard', function () {
      // 1. Lead List with trade and status filtering
      const leadRes = http.get(
        `${CONFIG.BASE_URL}/v1/company/lead/list?page=1&limit=10`,
        { headers: authHeaders, tags: { type: 'read_leads' } }
      );
      check(leadRes, {
        'Lead list responded (200/400/404)': (r) => [200, 400, 404].includes(r.status),
      });

      // 2. Created Leads List
      const createdRes = http.get(
        `${CONFIG.BASE_URL}/v1/company/lead/created-list?page=1&limit=10`,
        { headers: authHeaders, tags: { type: 'read_leads' } }
      );
      check(createdRes, {
        'Created list responded (200/400/404)': (r) => [200, 400, 404].includes(r.status),
      });

      // 3. Accepted Leads List
      const acceptedRes = http.get(
        `${CONFIG.BASE_URL}/v1/company/lead/accepted-list?page=1&limit=10`,
        { headers: authHeaders, tags: { type: 'read_leads' } }
      );
      check(acceptedRes, {
        'Accepted list responded (200/400/404)': (r) => [200, 400, 404].includes(r.status),
      });

      // 4. Territory & Group Management Tree
      const groupRes = http.get(
        `${CONFIG.BASE_URL}/v1/company/group-management`,
        { headers: authHeaders, tags: { type: 'read_territory' } }
      );
      check(groupRes, {
        'Group management responded (200/400/404)': (r) => [200, 400, 404].includes(r.status),
      });

      // 5. Notifications List
      const notifRes = http.get(
        `${CONFIG.BASE_URL}/v1/notifications`,
        { headers: authHeaders, tags: { type: 'read_notifs' } }
      );
      check(notifRes, {
        'Notifications responded (200/400)': (r) => [200, 400].includes(r.status),
      });

      // 6. Unread count
      const unreadRes = http.get(
        `${CONFIG.BASE_URL}/v1/notifications/unread-count`,
        { headers: authHeaders, tags: { type: 'read_notifs' } }
      );
      check(unreadRes, {
        'Unread count responded (200/400)': (r) => [200, 400].includes(r.status),
      });
    });
  }
}

export function handleSummary(data) {
  return generateLoadTestSummary(data, {
    scenarioName: 'Tier 2: Contractor Dashboard Heavy Reads Test',
    targetVUs: VUS,
  });
}
