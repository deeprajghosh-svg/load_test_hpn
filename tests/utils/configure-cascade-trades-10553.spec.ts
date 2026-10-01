import { test, expect } from '../../fixtures/base.fixture';
import { ContractorSettingsPage } from '../../pages/contractor-settings.page';
import vettingData from '../../data/vetting-data.json';

test.describe('Configure Secondary & Tertiary Trades in Settings (Pincode 10553)', () => {
  test('Update Grace Barrett (Secondary: Basement Waterproofing) & Victoria Kensington (Tertiary: Basement Waterproofing)', async ({
    page,
    loginPage,
  }) => {
    test.setTimeout(120000);
    const settingsPage = new ContractorSettingsPage(page);
    const password = vettingData.vettingPassword || 'Test@1234';
    const otp = vettingData.otp || '733702';
    const loginUrl = vettingData.loginUrl.replace('/contractor/login', '/sign_in');

    // 1. Configure Grace Barrett -> Secondary Trade = Basement Waterproofing
    console.log('\n🔧 Setting Secondary Trade = "Basement Waterproofing" for Grace Barrett (Secondary Contractor: t8928@yopmail.com)...');
    await page.context().clearCookies();
    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await loginPage.loginWithOtp('t8928@yopmail.com', password, otp);
    await page.waitForURL((url) => !url.pathname.includes('login') && !url.pathname.includes('sign_in'), { timeout: 15000 });
    await page.waitForTimeout(1000);

    await settingsPage.navigateToSettings();
    await settingsPage.openTradeInformationTab();
    await settingsPage.selectSecondaryTrade('Basement Waterproofing');
    await settingsPage.clickUpdate();
    console.log('  ✅ Grace Barrett secondary trade updated to "Basement Waterproofing"');

    // 2. Configure Victoria Kensington -> Tertiary Trade = Basement Waterproofing
    console.log('\n🔧 Setting Tertiary Trade = "Basement Waterproofing" for Victoria Kensington (Tertiary Contractor: t7388@yopmail.com)...');
    await page.context().clearCookies();
    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
    await loginPage.loginWithOtp('t7388@yopmail.com', password, otp);
    await page.waitForURL((url) => !url.pathname.includes('login') && !url.pathname.includes('sign_in'), { timeout: 15000 });
    await page.waitForTimeout(1000);

    await settingsPage.navigateToSettings();
    await settingsPage.openTradeInformationTab();
    await settingsPage.selectTertiaryTrade('Basement Waterproofing');
    await settingsPage.clickUpdate();
    console.log('  ✅ Victoria Kensington tertiary trade updated to "Basement Waterproofing"');
  });
});
