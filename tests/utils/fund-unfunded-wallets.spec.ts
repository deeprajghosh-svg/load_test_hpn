import { test, expect } from '../../fixtures/base.fixture';
import * as fs from 'fs';
import * as path from 'path';

/**
 * One-off utility: Fund wallets for all Active Seat accounts in pincode-04097.json
 * that don't already have walletFunded = true.
 *
 * Run with: npx playwright test tests/utils/fund-unfunded-wallets.spec.ts
 */
test.describe('Wallet Funding Utility', () => {
  test('Fund all unfunded Active Seat accounts in pincode-04097', async ({
    page,
    loginPage,
    billingPage,
  }) => {
    test.setTimeout(600000); // 10 minutes — funding many accounts sequentially

    const pincodeFilePath = path.resolve(process.cwd(), 'data/pincode-04097.json');
    const pincodeData = JSON.parse(fs.readFileSync(pincodeFilePath, 'utf-8'));

    const unfundedAccounts = (pincodeData.registeredAccounts || []).filter(
      (a: any) =>
        a.email &&
        a.status === 'Active Seat' &&
        a.vettingCompleted === true &&
        !a.walletFunded
    );

    console.log(`\n💰 Found ${unfundedAccounts.length} unfunded Active Seat accounts to fund:\n`);
    unfundedAccounts.forEach((a: any, i: number) => {
      console.log(`  ${i + 1}. ${a.fullName} (${a.email}) — Trade: "${a.trade}"`);
    });

    if (unfundedAccounts.length === 0) {
      console.log('✅ All Active Seat accounts already have wallets funded!');
      return;
    }

    const password = 'Test@1234';
    const otp = '733702';
    const loginUrl = 'https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/contractor/login';

    let funded = 0;
    let failed = 0;

    for (const account of unfundedAccounts) {
      console.log(`\n==================================================`);
      console.log(`💳 [${funded + failed + 1}/${unfundedAccounts.length}] Funding: ${account.fullName} (${account.email})`);
      console.log(`==================================================`);

      try {
        // Clear cookies for fresh login
        await page.context().clearCookies();
        await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
        await loginPage.loginWithOtp(account.email, password, otp);

        await page.waitForURL(
          (url) => !url.pathname.includes('login') && !url.pathname.includes('sign_in'),
          { timeout: 15000 }
        );
        await page.waitForTimeout(1000);

        // Fund wallet
        await billingPage.fundWallet();

        // Update JSON file
        const currentData = JSON.parse(fs.readFileSync(pincodeFilePath, 'utf-8'));
        const acc = currentData.registeredAccounts?.find((a: any) => a.email === account.email);
        if (acc) {
          acc.walletFunded = true;
          acc.walletBalance = 1000;
          fs.writeFileSync(pincodeFilePath, JSON.stringify(currentData, null, 2), 'utf-8');
        }

        funded++;
        console.log(`  ✅ Wallet funded for ${account.fullName} (${funded}/${unfundedAccounts.length})`);
      } catch (err) {
        failed++;
        console.error(`  ❌ FAILED to fund ${account.fullName}: ${err}`);
      }
    }

    console.log(`\n==================================================`);
    console.log(`🎉 WALLET FUNDING COMPLETE`);
    console.log(`  ✅ Funded: ${funded}`);
    console.log(`  ❌ Failed: ${failed}`);
    console.log(`  📊 Total: ${unfundedAccounts.length}`);
    console.log(`==================================================`);
  });
});
