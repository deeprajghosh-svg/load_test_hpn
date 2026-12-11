// load-tests/config.js
export const CONFIG = {
  BASE_URL: __ENV.BASE_URL || 'https://weavers-demo-f7d2avbwgffyashh.eastus2-01.azurewebsites.net',
  FRONTEND_URL: __ENV.FRONTEND_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net',
  
  // Default test credentials
  TEST_EMAIL: __ENV.TEST_EMAIL || 'hpnadmin@yopmail.com',
  TEST_PASSWORD: __ENV.TEST_PASSWORD || 'Test@1234',
  TEST_OTP: __ENV.TEST_OTP || '733702',

  // Performance SLA thresholds
  THRESHOLDS: {
    // 95% of requests must complete below 2000ms, and failure rate < 1%
    http_req_duration: ['p(95)<2000', 'p(99)<3500'],
    http_req_failed: ['rate<0.01'],
  },
};
