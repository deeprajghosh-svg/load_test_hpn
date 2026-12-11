import * as dotenv from 'dotenv';
dotenv.config();

/**
 * Admin credentials are read from .env so they are never committed.
 * Required keys: ADMIN_URL, ADMIN_EMAIL, ADMIN_PASSWORD (TEST_OTP for the OTP).
 */
const adminData = {
  adminUrl: process.env.ADMIN_URL || 'http://dev-admin-cnejauefafb6bcdq.a03.azurefd.net',
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminPassword: process.env.ADMIN_PASSWORD || '',
  otp: process.env.ADMIN_OTP || process.env.TEST_OTP || '',
};

export default adminData;
