import { test, expect, Page } from '@playwright/test';
import { LoginPage } from '../../pages/login.page';
import { ReferralLeadPage } from '../../pages/referral-lead.page';
import { attachGuerrillaInbox, checkGuerrillaInbox, waitForOtpFromGuerrillaMail } from '../../utils/guerrilla-mail';

const CONTRACTOR_URL = process.env.CONTRACTOR_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net';
const PASSWORD = process.env.TEST_PASSWORD || 'Test@1234';

const CONTRACTOR_A = { email: 'hpkpfrel@guerrillamailblock.com', trade: 'Carpet Cleaning' };
const CONTRACTOR_B = { email: 'ylssgsry@guerrillamailblock.com', trade: 'Bathroom Remodeling — One Day' };

async function loginContractor(page: Page, email: string): Promise<void> {
  const loginPage = new LoginPage(page);
  const inbox = await attachGuerrillaInbox(email);
  const existing = await checkGuerrillaInbox(inbox.sidToken).catch(() => []);
  const excludeMailIds = new Set(existing.map((m) => String(m.mail_id)));

  await page.context().clearCookies();
  await page.goto(`${CONTRACTOR_URL}/sign_in`, { waitUntil: 'domcontentloaded' });
  await loginPage.fillCredentials(email, PASSWORD);

  const { otp } = await waitForOtpFromGuerrillaMail(inbox.sidToken, {
    timeoutMs: 60000,
    pollIntervalMs: 3000,
    excludeMailIds,
  });
  await loginPage.fillOtp(otp);
  await page.waitForURL(
    (u) => !u.pathname.includes('sign_in') && !u.pathname.includes('login') && !u.pathname.includes('otp'),
    { timeout: 25000 }
  );
  await page.waitForTimeout(1500);
}

test.describe('Worcester County Lead Negative & Edge Cases', () => {
  test.setTimeout(300000);

  test('Negative: Missing zip on Create Referral, empty Decline reason, >20-char Dispute description, and Lead Created status check', async ({
    page,
  }) => {
    const referralLeadPage = new ReferralLeadPage(page);

    // ── NEGATIVE 1: Submit Referral Lead with missing Zip Code ──────────────
    console.log('\n=== NEGATIVE 1: Submit Referral Lead without Zip Code ===');
    await loginContractor(page, CONTRACTOR_A.email);
    await referralLeadPage.navigateToCreateReferral();

    await referralLeadPage.firstNameInput.fill('NegativeTest');
    await referralLeadPage.lastNameInput.fill('NoZip');
    await referralLeadPage.phoneInput.fill('(508) 555-0199');
    await referralLeadPage.emailInput.fill('nozip@guerrillamailblock.com');
    await referralLeadPage.addressInput.fill('45 Worcester Rd, Barre, MA');
    // Intentionally leave zipInput empty
    await referralLeadPage.submitReferralBtn.click();
    await page.waitForTimeout(1500);

    // Form should NOT navigate away from /network/lead_create
    expect(page.url()).toContain('/network/lead_create');
    console.log('✅ Verified: Create Referral blocked when Zip Code / Trade is missing');

    // Now create 2 valid leads for Negative 2 (Decline) & Negative 3 (Dispute)
    const uid = Date.now().toString().slice(-4);
    await referralLeadPage.navigateToCreateReferral();
    const negLead1 = await referralLeadPage.createReferralLead({
      firstName: 'Robert',
      lastName: `Miller${uid}`,
      phone: `(508) 555-${uid}`,
      email: `rmiller_${uid}@guerrillamailblock.com`,
      zipCode: '01005',
      trade: CONTRACTOR_B.trade,
    });
    const negLead1Text = `${negLead1.firstName} ${negLead1.lastName}`;

    const uid2 = (Date.now() + 222).toString().slice(-4);
    await referralLeadPage.navigateToCreateReferral();
    const negLead2 = await referralLeadPage.createReferralLead({
      firstName: 'Patricia',
      lastName: `Clark${uid2}`,
      phone: `(508) 555-${uid2}`,
      email: `pclark_${uid2}@guerrillamailblock.com`,
      zipCode: '01005',
      trade: CONTRACTOR_B.trade,
    });
    const negLead2Text = `${negLead2.firstName} ${negLead2.lastName}`;

    // Verify both created leads appear in Reports -> Lead Created
    await page.getByRole('link', { name: 'Reports', exact: true }).first().click();
    await page.waitForTimeout(1500);
    await page.locator("xpath=//button[@id='tab-lead-created']").click();
    await page.waitForTimeout(2000);
    await expect(page.locator(`xpath=//tr[contains(., '${negLead1Text}')]`)).toBeVisible({ timeout: 10000 });
    await expect(page.locator(`xpath=//tr[contains(., '${negLead2Text}')]`)).toBeVisible({ timeout: 10000 });
    console.log('✅ Verified both leads appear in Reports → Lead Created');

    // ── NEGATIVE 2: Decline Lead with empty Reason ──────────────────────────
    console.log('\n=== NEGATIVE 2: Decline Lead with empty Reason ===');
    await loginContractor(page, CONTRACTOR_B.email);
    await page.getByRole('link', { name: 'Reports', exact: true }).first().click();
    await page.waitForTimeout(1500);
    await page.locator("xpath=//button[@id='tab-lead-received']").click();
    await page.waitForTimeout(2000);

    await page.locator(`xpath=//tr[contains(., '${negLead1Text}')]//button[@aria-label='Decline']`).click();
    const declineDialog = page.locator("xpath=//div[@role='dialog'][.//text()[contains(., 'Decline this lead?')]]");
    await expect(declineDialog).toBeVisible({ timeout: 10000 });

    const confirmDeclineBtn = page.locator("xpath=//div[@role='dialog'][.//text()[contains(., 'Decline this lead?')]]//button[normalize-space()='Decline']");
    const isDeclineDisabled = await confirmDeclineBtn.isDisabled();
    if (!isDeclineDisabled) {
      await confirmDeclineBtn.click();
      await page.waitForTimeout(1000);
      await expect(declineDialog).toBeVisible();
    } else {
      expect(isDeclineDisabled).toBe(true);
    }
    console.log('✅ Verified: Decline cannot proceed with empty reason');

    // Fill valid reason to clean up Lead 1
    await page.locator("xpath=//div[@role='dialog'][.//text()[contains(., 'Decline this lead?')]]//textarea[@placeholder='Enter a reason']").fill('Outside current schedule');
    await confirmDeclineBtn.click();
    await expect(declineDialog).toBeHidden({ timeout: 15000 });

    // Accept Lead 2 so we can test Negative 3 (Dispute > 20 chars)
    await page.locator(`xpath=//tr[contains(., '${negLead2Text}')]//button[@aria-label='Accept']`).click();
    const acceptDialog = page.locator("xpath=//div[@role='dialog'][.//text()[contains(., 'Accept this lead?')]]");
    await expect(acceptDialog).toBeVisible({ timeout: 10000 });
    await page.locator("xpath=//div[@role='dialog'][.//text()[contains(., 'Accept this lead?')]]//button[normalize-space()='Accept']").click();
    await expect(acceptDialog).toBeHidden({ timeout: 15000 });

    // ── NEGATIVE 3: Dispute Description > 20 characters returns 400 ─────────
    console.log('\n=== NEGATIVE 3: Dispute Description > 20 characters ===');
    await page.locator("xpath=//button[@id='tab-disposition-logging']").click();
    await page.waitForTimeout(2000);

    await page.locator(`xpath=//tr[contains(., '${negLead2Text}')]//button[normalize-space()='Update Lead Status']`).click();
    await page.locator("xpath=//div[@role='dialog']//label[normalize-space()='Status']/following-sibling::div//button[@aria-haspopup='listbox']").click();
    await page.locator("xpath=//div[@role='dialog']//button[@role='option'][.//span[normalize-space()='Disputed']]").click();
    await page.locator("xpath=//div[@role='dialog']//label[normalize-space()='Dispute Reason']/following-sibling::div//button[@aria-haspopup='listbox']").click();
    await page.locator("xpath=(//div[@role='dialog']//label[normalize-space()='Dispute Reason']/following-sibling::div//button[@role='option'])[1]").click();

    const descBox = page.locator("xpath=//div[@role='dialog']//textarea[@placeholder='Enter a description']");
    await descBox.fill('This description is intentionally much longer than twenty characters.');
    const updateBtn = page.locator("xpath=//div[@role='dialog']//button[normalize-space()='Update']");

    const [badResp] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'PATCH' && /status/i.test(r.url()), { timeout: 10000 }).catch(() => null),
      updateBtn.click(),
    ]);
    expect(badResp?.status()).toBe(400);
    await expect(page.locator("xpath=//div[@role='dialog']")).toBeVisible();
    console.log('✅ Verified: >20-char Dispute description rejected with 400 and modal stayed open');

    // Submit valid <=20-char description to complete cleanup
    await descBox.fill('Wrong phone number');
    await updateBtn.click();
    await expect(page.locator("xpath=//div[@role='dialog']")).toBeHidden({ timeout: 15000 });
    console.log('🎉 All negative & edge case assertions passed!');
  });
});
