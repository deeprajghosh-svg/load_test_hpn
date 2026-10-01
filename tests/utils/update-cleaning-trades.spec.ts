import { test, expect } from '../../fixtures/base.fixture';

test.describe('Update Contractor Secondary & Tertiary Trades for Cleaning Cascade', () => {
  test('Update Megan Prescott (Secondary = Cleaning) & Grace Carlisle (Tertiary = Cleaning)', async ({
    page,
    loginPage,
  }) => {
    test.setTimeout(120000);
    const password = 'Test@1234';
    const otp = '733702';
    const loginUrl = 'https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/contractor/login';

    // 1. Update Megan Prescott (Secondary Contractor) -> Secondary Trade = Cleaning
    console.log('\n🔧 Updating Secondary Trade to "Cleaning" for Megan Prescott (Secondary Contractor)...');
    await page.context().clearCookies();
    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await loginPage.loginWithOtp('test_1787655544472@yopmail.com', password, otp);
    await page.waitForURL((url) => !url.pathname.includes('login') && !url.pathname.includes('sign_in'), { timeout: 15000 });
    await page.waitForTimeout(1000);

    await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/settings', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    // Click Trade Information tab
    const tradeTab = page.locator('button, div, span, a').filter({ hasText: /^Trade Information$/i }).first();
    await tradeTab.click();
    await page.waitForTimeout(1000);

    // Click Secondary Trade dropdown (2nd dropdown or locator by label)
    const secondaryDropdown = page.locator('button').filter({ hasText: /Secondary|Select secondary|Carpet Cleaning/i }).first();
    await secondaryDropdown.click();
    await page.waitForTimeout(800);

    // Search or select "Cleaning"
    const searchInput = page.locator('input[placeholder*="Search"], input[placeholder*="trade"]').first();
    if (await searchInput.isVisible({ timeout: 2000 }).catch(() => false)) {
      await searchInput.fill('Cleaning');
      await page.waitForTimeout(500);
    }

    const cleaningOption = page.locator('button, div, li, [role="option"]').filter({ hasText: /^Cleaning$/i }).first();
    await cleaningOption.click();
    await page.waitForTimeout(500);

    // Click Save / Update button
    const saveBtn = page.getByRole('button', { name: /Save|Update/i }).first();
    await saveBtn.click();
    await page.waitForTimeout(2000);
    console.log('  ✅ Megan Prescott Secondary Trade set to "Cleaning"!');

    // 2. Update Grace Carlisle (Tertiary Contractor) -> Tertiary Trade = Cleaning
    console.log('\n🔧 Updating Tertiary Trade to "Cleaning" for Grace Carlisle (Tertiary Contractor)...');
    await page.context().clearCookies();
    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await loginPage.loginWithOtp('test_1787654131965@yopmail.com', password, otp);
    await page.waitForURL((url) => !url.pathname.includes('login') && !url.pathname.includes('sign_in'), { timeout: 15000 });
    await page.waitForTimeout(1000);

    await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/settings', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    // Click Trade Information tab
    const tradeTab2 = page.locator('button, div, span, a').filter({ hasText: /^Trade Information$/i }).first();
    await tradeTab2.click();
    await page.waitForTimeout(1000);

    // Click Tertiary Trade dropdown
    const tertiaryDropdown = page.locator('button').filter({ hasText: /Tertiary|Select tertiary|Decks/i }).first();
    await tertiaryDropdown.click();
    await page.waitForTimeout(800);

    const searchInput2 = page.locator('input[placeholder*="Search"], input[placeholder*="trade"]').first();
    if (await searchInput2.isVisible({ timeout: 2000 }).catch(() => false)) {
      await searchInput2.fill('Cleaning');
      await page.waitForTimeout(500);
    }

    const cleaningOption2 = page.locator('button, div, li, [role="option"]').filter({ hasText: /^Cleaning$/i }).first();
    await cleaningOption2.click();
    await page.waitForTimeout(500);

    // Click Save / Update button
    const saveBtn2 = page.getByRole('button', { name: /Save|Update/i }).first();
    await saveBtn2.click();
    await page.waitForTimeout(2000);
    console.log('  ✅ Grace Carlisle Tertiary Trade set to "Cleaning"!');
  });
});
