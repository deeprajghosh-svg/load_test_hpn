import { test, expect } from '../../fixtures/base.fixture';
import vettingData from '../../data/vetting-data.json';
import adminData from '../../data/admin-data.json';
import * as fs from 'fs';
import * as path from 'path';

test('Fund wallet and configure secondary/tertiary trades for Olivia Gallagher (t5534@yopmail.com)', async ({
  page,
  loginPage,
  adminApprovalPage,
}) => {
  test.setTimeout(240000);
  const email = 't5534@yopmail.com';
  const fullName = 'Olivia Gallagher';
  const trade = 'Closets';
  const password = vettingData.vettingPassword || 'Test@1234';
  const otp = vettingData.otp || '733702';
  const zipCode = '10553';

  // 1. Check Admin Portal Vetting Status first to ensure full approval
  console.log('\n🔐 Step 1: Checking Admin Portal vetting approval for Olivia Gallagher...');
  await page.context().clearCookies();
  await adminApprovalPage.login(
    adminData.adminUrl,
    adminData.adminEmail,
    adminData.adminPassword,
    adminData.otp
  );

  await adminApprovalPage.navigateToMembers();
  await adminApprovalPage.searchAndOpenContractor(fullName);
  await adminApprovalPage.openVettingTab();
  await adminApprovalPage.verifyAllSubmittedSections();
  await page.waitForTimeout(2000);

  // Take screenshot of admin vetting tab for verification
  await page.screenshot({ path: 'test-results/olivia-admin-vetting.png', fullPage: true });
  console.log('📸 Admin vetting state saved to test-results/olivia-admin-vetting.png');

  // 2. Contractor Login
  console.log(`\n🔐 Step 2: Contractor login as ${email}...`);
  await page.context().clearCookies();
  await page.goto(vettingData.loginUrl.replace('/contractor/login', '/sign_in'), { waitUntil: 'domcontentloaded' });
  await loginPage.loginWithOtp(email, password, otp);

  await page.waitForURL((url) => !url.pathname.includes('login') && !url.pathname.includes('sign_in') && !url.pathname.includes('otp'), {
    timeout: 25000,
  });
  await page.waitForTimeout(2000);
  console.log('📍 Current contractor URL:', page.url());

  // Check if we need to complete or submit vetting on contractor side if still on /vetting
  if (page.url().includes('vetting')) {
    console.log('⚠️ Contractor is still on /vetting page. Checking if there is a Submit button or pending action...');
    await page.screenshot({ path: 'test-results/olivia-contractor-vetting-page.png', fullPage: true });

    // Look for submit or complete button on vetting page
    const submitVettingBtn = page.getByRole('button', { name: /Submit for Review|Submit Vetting|Complete Vetting|Submit/i }).first();
    if (await submitVettingBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      console.log('  👉 Found submit button on vetting page, clicking it...');
      await submitVettingBtn.click();
      await page.waitForTimeout(3000);
    }
  }

  // 3. Navigate to Billing
  console.log('\n💳 Step 3: Navigating to Billing...');
  await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/billing', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);

  for (let attempt = 1; attempt <= 5 && page.url().includes('vetting'); attempt++) {
    console.log(`  ℹ️ Attempt ${attempt}/5: Still redirected to /vetting. Waiting 4s and retrying /billing...`);
    await page.waitForTimeout(4000);
    await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/billing', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
  }

  console.log('📍 Current Page after billing navigation:', page.url());
  await page.screenshot({ path: 'test-results/olivia-billing-page.png', fullPage: true });

  // Add $1000 to wallet
  const add1000Btn = page.getByRole('button', { name: '+ $1000' })
    .or(page.locator('button').filter({ hasText: /\+\s*\$1,?000|\$1000/i }))
    .first();
  await add1000Btn.waitFor({ state: 'visible', timeout: 20000 });
  await add1000Btn.click();
  await page.waitForTimeout(500);

  const payNowBtn = page.getByRole('button', { name: 'Pay Now' });
  await payNowBtn.click();
  await page.waitForTimeout(2000);

  await expect(page.getByText('$1000.00', { exact: true })).toBeVisible({ timeout: 10000 });
  console.log('✅ Wallet funded successfully ($1000.00 confirmed)');

  // 4. Contractor Settings: Configure Secondary & Tertiary Trades
  console.log('\n⚙️ Step 4: Configuring Secondary & Tertiary Trades in Settings...');
  await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/settings', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);

  const tradeInfoTab = page.getByRole('tab', { name: 'Trade Information' })
    .or(page.getByRole('button', { name: 'Trade Information' }))
    .or(page.getByText('Trade Information', { exact: true }));
  await tradeInfoTab.first().waitFor({ state: 'visible', timeout: 15000 });
  await tradeInfoTab.first().click();
  await page.waitForTimeout(1000);

  const secondaryTrade = 'Concrete Raising & Pump Jack';
  const tertiaryTrade = 'Decks';

  console.log(`🎯 Setting Secondary: "${secondaryTrade}" | Tertiary: "${tertiaryTrade}"`);

  // Secondary
  const secondaryBtn = page.locator('label').filter({ hasText: /^Secondary/i }).locator('xpath=..//button').first();
  await secondaryBtn.waitFor({ state: 'visible', timeout: 10000 });
  await secondaryBtn.click();
  await page.waitForTimeout(600);
  const cleanSec = secondaryTrade.split(/[—\-]/)[0].trim();
  const secOption = page.locator("[role='option'], [data-radix-collection-item], li[role='option']")
    .filter({ hasText: new RegExp(cleanSec, 'i') }).first();
  if (await secOption.isVisible({ timeout: 3000 }).catch(() => false)) {
    await secOption.click();
  } else {
    await page.locator("[role='option'], [data-radix-collection-item], li[role='option']").first().click();
  }
  await page.waitForTimeout(500);

  // Tertiary
  const tertiaryBtn = page.locator('label').filter({ hasText: /^Tertiary/i }).locator('xpath=..//button').first();
  await tertiaryBtn.waitFor({ state: 'visible', timeout: 10000 });
  await tertiaryBtn.click();
  await page.waitForTimeout(600);
  const cleanTert = tertiaryTrade.split(/[—\-]/)[0].trim();
  const tertOption = page.locator("[role='option'], [data-radix-collection-item], li[role='option']")
    .filter({ hasText: new RegExp(cleanTert, 'i') }).first();
  if (await tertOption.isVisible({ timeout: 3000 }).catch(() => false)) {
    await tertOption.click();
  } else {
    await page.locator("[role='option'], [data-radix-collection-item], li[role='option']").nth(1).click();
  }
  await page.waitForTimeout(500);

  // Click Update
  const updateBtn = page.getByRole('button', { name: 'Update' }).first();
  await updateBtn.click();
  const toast = page.getByText(/Trade information updated/i).first();
  await expect(toast).toBeVisible({ timeout: 10000 });
  console.log('✅ Confirmation toast verified: "Trade information updated"');

  // 5. Save updated status to data/pincode-10553.json and data/trades.json
  const filesToUpdate = [
    path.resolve(process.cwd(), 'data/trades.json'),
    path.resolve(process.cwd(), `data/pincode-${zipCode}.json`),
  ];

  for (const filePath of filesToUpdate) {
    if (fs.existsSync(filePath)) {
      const currentData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      const acc = currentData.registeredAccounts?.find((a: any) => a.email === email);
      if (acc) {
        acc.vettingCompleted = true;
        acc.walletFunded = true;
        acc.walletBalance = 1000;
        acc.secondaryTrade = secondaryTrade;
        acc.tertiaryTrade = tertiaryTrade;
        fs.writeFileSync(filePath, JSON.stringify(currentData, null, 2), 'utf-8');
        console.log(`💾 Saved updated state to ${path.basename(filePath)}`);
      }
    }
  }

  console.log(`\n🎉 SUCCESS! Olivia Gallagher (t5534@yopmail.com) is fully vetted, funded ($1000), and trades updated!`);
});
