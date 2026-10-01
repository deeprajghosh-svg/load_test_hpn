// load-tests/utils/contractors.js
import { CONFIG } from '../config.js';
import http from 'k6/http';
import { check } from 'k6';
import { getOrLoginContractor, clearSession, getSession, saveSession } from './token-store.js';

// Load all contractor data files during k6 initialization phase
let allAccounts = [];

try {
  const p4097 = JSON.parse(open('../../data/pincode-04097.json'));
  if (p4097.registeredAccounts) {
    allAccounts = allAccounts.concat(p4097.registeredAccounts);
  }
} catch (e) {}

try {
  const p3282 = JSON.parse(open('../../data/pincode-03282.json'));
  if (p3282.registeredAccounts) {
    allAccounts = allAccounts.concat(p3282.registeredAccounts);
  }
} catch (e) {}

try {
  const p10553 = JSON.parse(open('../../data/pincode-10553.json'));
  if (p10553.registeredAccounts) {
    allAccounts = allAccounts.concat(p10553.registeredAccounts);
  }
} catch (e) {}

try {
  const c1 = JSON.parse(open('../../data/cascade-contractors.json'));
  if (Array.isArray(c1)) {
    allAccounts = allAccounts.concat(c1);
  } else if (c1.registeredAccounts) {
    allAccounts = allAccounts.concat(c1.registeredAccounts);
  }
} catch (e) {}

try {
  const c2 = JSON.parse(open('../../data/cascade-contractors-10553.json'));
  if (Array.isArray(c2)) {
    allAccounts = allAccounts.concat(c2);
  } else if (c2.registeredAccounts) {
    allAccounts = allAccounts.concat(c2.registeredAccounts);
  }
} catch (e) {}

// Filter active contractor accounts and deduplicate by email
const uniqueEmailMap = new Map();
export const CONTRACTOR_ACCOUNTS = allAccounts
  .filter((acc) => acc && acc.email && acc.status !== 'Deleted')
  .filter((acc) => {
    if (uniqueEmailMap.has(acc.email)) return false;
    uniqueEmailMap.set(acc.email, true);
    return true;
  });

// Load vetting credentials default password & OTP
let vettingPassword = 'Test@1234';
let defaultOtp = '733702';

try {
  const vData = JSON.parse(open('../../data/vetting-data.json'));
  if (vData.vettingPassword) vettingPassword = vData.vettingPassword;
  if (vData.otp) defaultOtp = vData.otp;
} catch (e) {}

export const VETTING_CREDENTIALS = {
  password: vettingPassword,
  otp: defaultOtp,
};

/**
 * Returns a contractor account corresponding to Virtual User ID or round-robin index
 */
export function getContractorForVU(vuId, iteration) {
  if (!CONTRACTOR_ACCOUNTS || CONTRACTOR_ACCOUNTS.length === 0) {
    return {
      email: CONFIG.TEST_EMAIL,
      fullName: 'Default Contractor',
      trade: 'Remodeling',
      pincode: '04097',
    };
  }
  const index = ((vuId || 1) - 1 + (iteration || 0)) % CONTRACTOR_ACCOUNTS.length;
  return CONTRACTOR_ACCOUNTS[index];
}

/**
 * Perform login + OTP verification for a specific contractor
 */
export function loginContractor(contractor) {
  const headers = { 'Content-Type': 'application/json' };
  const email = contractor.email;
  const password = VETTING_CREDENTIALS.password;
  const otp = VETTING_CREDENTIALS.otp;

  // 1. Submit Login
  const loginRes = http.post(
    `${CONFIG.BASE_URL}/v1/auth/login`,
    JSON.stringify({ email, password }),
    { headers, tags: { type: 'contractor_auth' } }
  );

  const loginOk = check(loginRes, {
    'Contractor login accepted (200/201)': (r) => r.status === 200 || r.status === 201,
  });

  if (!loginOk) {
    return { token: null, error: `Login failed with status ${loginRes.status}` };
  }

  // 2. Verify OTP
  const verifyRes = http.post(
    `${CONFIG.BASE_URL}/v1/auth/verify-otp`,
    JSON.stringify({ email, otp }),
    { headers, tags: { type: 'contractor_auth' } }
  );

  const otpOk = check(verifyRes, {
    'Contractor OTP verified (200/201)': (r) => r.status === 200 || r.status === 201,
  });

  if (!otpOk) {
    return { token: null, error: `OTP verify failed with status ${verifyRes.status}` };
  }

  try {
    const body = verifyRes.json();
    const data = body.data || body;
    const token = data.accessToken || data.token || body.accessToken || '';
    return { token, contractor, data };
  } catch (e) {
    return { token: null, error: 'JSON parse error' };
  }
}
