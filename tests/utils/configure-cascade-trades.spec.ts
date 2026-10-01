import { test, expect } from '../../fixtures/base.fixture';
import { ContractorSettingsPage } from '../../pages/contractor-settings.page';
import vettingData from '../../data/vetting-data.json';

test.describe('Configure Secondary & Tertiary Trades in Settings (Pincode 03282)', () => {
  test('Update Samantha Harrington (Secondary: Basement Waterproofing) & Matthew Sutherland (Tertiary: Basement Waterproofing)', async ({
    page,
    loginPage,
  }) => {
    test.setTimeout(120000);
    const settingsPage = new ContractorSettingsPage(page);
    const password = vettingData.vettingPassword || 'Test@1234';
    const otp = vettingData.otp || '733702';
    const loginUrl = vettingData.loginUrl.replace('/contractor/login', '/sign_in');

    // 1. Configure Samantha Harrington -> Secondary Trade = Basement Waterproofing
    console.log('\n🔧 Setting Secondary Trade = "Basement Waterproofing" for Samantha Harrington (Secondary Contractor: t8885@yopmail.com)...');
    await page.context().clearCookies();
    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await loginPage.loginWithOtp('t8885@yopmail.com', password, otp);
    await page.waitForURL((url) => !url.pathname.includes('login') && !url.pathname.includes('sign_in'), { timeout: 15000 });
    await page.waitForTimeout(1000);

    await settingsPage.navigateToSettings();
    await settingsPage.openTradeInformationTab();
    await settingsPage.selectSecondaryTrade('Basement Waterproofing');
    await settingsPage.clickUpdate();
    console.log('  ✅ Samantha Harrington secondary trade updated to "Basement Waterproofing"');

    // 2. Configure Matthew Sutherland -> Tertiary Trade = Basement Waterproofing
    console.log('\n🔧 Setting Tertiary Trade = "Basement Waterproofing" for Matthew Sutherland (Tertiary Contractor: t3129@yopmail.com)...');
    await page.context().clearCookies();
    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await loginPage.loginWithOtp('t3129@yopmail.com', password, otp);
    await page.waitForURL((url) => !url.pathname.includes('login') && !url.pathname.includes('sign_in'), { timeout: 15000 });
    await page.waitForTimeout(1000);

    await settingsPage.navigateToSettings();
    await settingsPage.openTradeInformationTab();
    await settingsPage.selectTertiaryTrade('Basement Waterproofing');
    await settingsPage.clickUpdate();
    console.log('  ✅ Matthew Sutherland tertiary trade updated to "Basement Waterproofing"');
  });
});
