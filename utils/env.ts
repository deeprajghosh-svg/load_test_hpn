import * as dotenv from 'dotenv';
dotenv.config();

export const config = {
  baseUrl: process.env.BASE_URL || 'https://example.com',
  testUser: process.env.TEST_USER || 'admin@example.com',
  testPassword: process.env.TEST_PASSWORD || 'password123',
};
