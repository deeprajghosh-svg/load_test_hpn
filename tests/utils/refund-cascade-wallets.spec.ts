import { test, expect } from '../../fixtures/base.fixture';
import * as fs from 'fs';
import * as path from 'path';

/**
 * One-off utility: Re-fund wallets for specific cascade contractor accounts.
 * Run with: npx playwright test tests/utils/refund-cascade-wallets.spec.ts
 */
test.describe('Cascade Wallet Re-funding', () => {
  test('Re-fund wallets for cascade contractors', async ({
    page,
    loginPage,
    billingPage,
  }) => {
    test.setTimeout(120000);

    const password = 'Test@1234';
    const otp = '733702';
    const loginUrl = 'https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/contractor/login';

    // All 3 cascade contractors + referrer that might need refunding
    const accounts = [
      { email: 'test_1787642820871@yopmail.com', name: 'James Chambers (Primary - Cleaning)' },
      { email: 'test_1787655544472@yopmail.com', name: 'Megan Prescott (Secondary - Cleaning)' },
      { email: 'test_1787654131965@yopmail.com', name: 'Grace Carlisle (Tertiary - Cleaning)' },
    ];

    for (const account of accounts) {
      console.log(`\n💳 Funding: ${account.name}`);
      try {
        await page.context().clearCookies();
        await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
        await loginPage.loginWithOtp(account.email, password, otp);
        await page.waitForURL(
          (url) => !url.pathname.includes('login') && !url.pathname.includes('sign_in'),
          { timeout: 15000 }
        );
        await page.waitForTimeout(1000);
        await billingPage.fundWallet();
        console.log(`  ✅ Done`);
      } catch (err) {
        console.error(`  ❌ FAILED: ${err}`);
      }
    }

    console.log('\n🎉 Cascade contractor wallets re-funded!');
  });
});
