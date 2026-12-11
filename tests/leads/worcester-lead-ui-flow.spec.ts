import { test, expect, Page } from '@playwright/test';
import { LoginPage } from '../../pages/login.page';
import { ReferralLeadPage } from '../../pages/referral-lead.page';
import { attachGuerrillaInbox, checkGuerrillaInbox, waitForOtpFromGuerrillaMail } from '../../utils/guerrilla-mail';

const CONTRACTOR_URL = process.env.CONTRACTOR_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net';
const PASSWORD = process.env.TEST_PASSWORD || 'Test@1234';

// Two active, vetted, approved Worcester County (01005) accounts
const CONTRACTOR_A = {
  email: 'hpkpfrel@guerrillamailblock.com',
  name: 'Ashley Carlisle',
  trade: 'Carpet Cleaning',
};
const CONTRACTOR_B = {
  email: 'ylssgsry@guerrillamailblock.com',
  name: 'Christian Kingsley',
  trade: 'Bathroom Remodeling — One Day',
};

async function loginWithGuerrilla(page: Page, email: string): Promise<void> {
  const loginPage = new LoginPage(page);
  const inbox = await attachGuerrillaInbox(email);
  const existing = await checkGuerrillaInbox(inbox.sidToken).catch(() => []);
  const excludeMailIds = new Set(existing.map((m) => String(m.mail_id)));

  await page.context().clearCookies();
  await page.goto(`${CONTRACTOR_URL}/sign_in`, { waitUntil: 'domcontentloaded' });
  await loginPage.fillCredentials(email, PASSWORD);

  console.log(`📧 Waiting for OTP email in Guerrilla Mail (${email})...`);
  const { otp } = await waitForOtpFromGuerrillaMail(inbox.sidToken, {
    timeoutMs: 60000,
    pollIntervalMs: 3000,
    excludeMailIds,
  });
  console.log(`🔑 Received OTP for ${email}: ${otp}`);

  await loginPage.fillOtp(otp);
  await page.waitForURL(
    (u) => !u.pathname.includes('sign_in') && !u.pathname.includes('login') && !u.pathname.includes('otp'),
    { timeout: 25000 }
  );
  await page.waitForTimeout(1500);
}

async function openReportsPage(page: Page): Promise<void> {
  const reportsLink = page.getByRole('link', { name: 'Reports', exact: true }).first();
  if (await reportsLink.isVisible({ timeout: 5000 }).catch(() => false)) {
    await reportsLink.click();
  } else {
    await page.goto(`${CONTRACTOR_URL}/reports`, { waitUntil: 'domcontentloaded' });
  }
  await page.waitForTimeout(2000);
}

test.describe('Worcester County UI Lead Flow (Create → Decline → Accept → Dispute)', () => {
  test.setTimeout(300000); // 5 minutes

  test('Create referral leads via UI, and test Lead Received (Decline & Accept) + Disposition Logging (Dispute)', async ({
    page,
  }) => {
    const referralLeadPage = new ReferralLeadPage(page);

    // ── 1. Contractor A creates Lead 1 & Lead 2 via UI for Contractor B ─────
    console.log('\n=== STEP 1: Contractor A creates 2 Referral Leads via UI ===');
    await loginWithGuerrilla(page, CONTRACTOR_A.email);

    const uid1 = Date.now().toString().slice(-4);
    await referralLeadPage.navigateToCreateReferral();
    const lead1 = await referralLeadPage.createReferralLead({
      firstName: `DeclineLead`,
      lastName: `Test${uid1}`,
      phone: `(508) 555-${uid1}`,
      email: `decline_${uid1}@guerrillamailblock.com`,
      zipCode: '01005',
      trade: CONTRACTOR_B.trade,
    });
    const lead1Text = `${lead1.firstName} ${lead1.lastName}`;
    console.log(`✅ Created Lead 1 (for Decline): "${lead1Text}" | Current URL: ${page.url()}`);
    const errToast = await page.locator('[role="status"], [data-sonner-toast], .text-red-500, .text-destructive').allInnerTexts().catch(() => []);
    if (errToast.length > 0) console.log('  📢 Toast/Validation after Lead 1:', errToast);

    const uid2 = (Date.now() + 111).toString().slice(-4);
    await referralLeadPage.navigateToCreateReferral();
    const lead2 = await referralLeadPage.createReferralLead({
      firstName: `AcceptDispute`,
      lastName: `Test${uid2}`,
      phone: `(508) 555-${uid2}`,
      email: `accept_${uid2}@guerrillamailblock.com`,
      zipCode: '01005',
      trade: CONTRACTOR_B.trade,
    });
    const lead2Text = `${lead2.firstName} ${lead2.lastName}`;
    console.log(`✅ Created Lead 2 (for Accept & Dispute): "${lead2Text}"`);

    // ── 4. Contractor B logs in and opens Reports → Lead Received ───────────
    console.log('\n=== STEP 4: Contractor B — Reports → Lead Received (Decline Lead 1) ===');
    await loginWithGuerrilla(page, CONTRACTOR_B.email);
    await openReportsPage(page);

    const leadReceivedTab = page.locator("xpath=//button[@id='tab-lead-received']");
    await expect(leadReceivedTab).toBeVisible({ timeout: 15000 });
    await leadReceivedTab.click();
    await page.waitForTimeout(2000);

    // Verify Lead 1 row & Decline flow using exact XPaths
    const declineRowBtn = page.locator(`xpath=//tr[contains(., '${lead1Text}')]//button[@aria-label='Decline']`);
    await expect(declineRowBtn).toBeVisible({ timeout: 15000 });
    await declineRowBtn.click();

    const declineDialog = page.locator("xpath=//div[@role='dialog'][.//text()[contains(., 'Decline this lead?')]]");
    await expect(declineDialog).toBeVisible({ timeout: 10000 });

    const declineReason = page.locator("xpath=//div[@role='dialog'][.//text()[contains(., 'Decline this lead?')]]//textarea[@placeholder='Enter a reason']");
    await expect(declineReason).toBeVisible({ timeout: 5000 });
    await declineReason.fill('Automated UI test: declining lead to verify Decline modal and removal.');

    const confirmDeclineBtn = page.locator("xpath=//div[@role='dialog'][.//text()[contains(., 'Decline this lead?')]]//button[normalize-space()='Decline']");
    await expect(confirmDeclineBtn).toBeEnabled({ timeout: 5000 });
    await confirmDeclineBtn.click();

    await expect(declineDialog).toBeHidden({ timeout: 15000 });
    await page.waitForTimeout(1500);
    await expect(page.locator(`xpath=//tr[contains(., '${lead1Text}')]`)).toHaveCount(0);
    console.log(`✅ Verified Decline flow for "${lead1Text}" (removed from Lead Received)`);

    // ── 5. Contractor B accepts Lead 2 in Lead Received ─────────────────────
    console.log('\n=== STEP 5: Contractor B — Lead Received (Accept Lead 2) ===');
    const acceptRowBtn = page.locator(`xpath=//tr[contains(., '${lead2Text}')]//button[@aria-label='Accept']`);
    await expect(acceptRowBtn).toBeVisible({ timeout: 15000 });
    await acceptRowBtn.click();

    const acceptDialog = page.locator("xpath=//div[@role='dialog'][.//text()[contains(., 'Accept this lead?')]]");
    await expect(acceptDialog).toBeVisible({ timeout: 10000 });

    // Verify cost breakdown inside "Accept this lead?" modal
    await expect(acceptDialog).toContainText(/Lead fee/i);
    await expect(acceptDialog).toContainText(/Platform/i);
    await expect(acceptDialog).toContainText(/Total/i);
    console.log('✅ Verified "Accept this lead?" modal cost breakdown');

    const confirmAcceptBtn = page.locator("xpath=//div[@role='dialog'][.//text()[contains(., 'Accept this lead?')]]//button[normalize-space()='Accept']");
    await expect(confirmAcceptBtn).toBeEnabled({ timeout: 5000 });
    await confirmAcceptBtn.click();

    await expect(acceptDialog).toBeHidden({ timeout: 15000 });
    await page.waitForTimeout(2000);
    await expect(page.locator(`xpath=//tr[contains(., '${lead2Text}')]`)).toHaveCount(0);
    console.log(`✅ Accepted Lead 2 "${lead2Text}" (removed from pending offers)`);

    // ── 6. Contractor B disputes Lead 2 in Disposition Logging ──────────────
    console.log('\n=== STEP 6: Contractor B — Disposition Logging (Dispute Lead 2) ===');
    const dispositionTab = page.locator("xpath=//button[@id='tab-disposition-logging']");
    await expect(dispositionTab).toBeVisible({ timeout: 10000 });
    await dispositionTab.click();
    await page.waitForTimeout(2000);

    // Verify Dispute Window column and Lead 2 row
    await expect(page.getByText(/Dispute Window/i).first()).toBeVisible({ timeout: 10000 });
    const updateStatusBtn = page.locator(`xpath=//tr[contains(., '${lead2Text}')]//button[normalize-space()='Update Lead Status']`);
    await expect(updateStatusBtn).toBeVisible({ timeout: 15000 });
    await updateStatusBtn.click();

    const statusDropdownBtn = page.locator("xpath=//div[@role='dialog']//label[normalize-space()='Status']/following-sibling::div//button[@aria-haspopup='listbox']");
    await expect(statusDropdownBtn).toBeVisible({ timeout: 10000 });
    await statusDropdownBtn.click();

    const disputedOption = page.locator("xpath=//div[@role='dialog']//button[@role='option'][.//span[normalize-space()='Disputed']]");
    await expect(disputedOption).toBeVisible({ timeout: 5000 });
    await disputedOption.click();

    const reasonDropdownBtn = page.locator("xpath=//div[@role='dialog']//label[normalize-space()='Dispute Reason']/following-sibling::div//button[@aria-haspopup='listbox']");
    await expect(reasonDropdownBtn).toBeVisible({ timeout: 5000 });
    await reasonDropdownBtn.click();

    const firstReasonOption = page.locator("xpath=(//div[@role='dialog']//label[normalize-space()='Dispute Reason']/following-sibling::div//button[@role='option'])[1]");
    await expect(firstReasonOption).toBeVisible({ timeout: 5000 });
    await firstReasonOption.click();

    const descriptionBox = page.locator("xpath=//div[@role='dialog']//textarea[@placeholder='Enter a description']");
    await expect(descriptionBox).toBeVisible({ timeout: 5000 });
    await descriptionBox.fill('Invalid lead info');

    const confirmUpdateBtn = page.locator("xpath=//div[@role='dialog']//button[normalize-space()='Update']");
    await expect(confirmUpdateBtn).toBeEnabled({ timeout: 5000 });
    await page.waitForTimeout(300);

    const [updateResp] = await Promise.all([
      page.waitForResponse((r) => r.request().method() !== 'GET' && /lead|dispute|status/i.test(r.url()), { timeout: 15000 }).catch(() => null),
      confirmUpdateBtn.click(),
    ]);
    if (updateResp) {
      console.log(`  📡 Update Lead Status API: ${updateResp.status()} ${updateResp.url()}`);
      if (updateResp.status() >= 400) {
        console.log('  ⚠️ Update error body:', await updateResp.text().catch(() => ''));
      }
    }

    await expect(page.locator("xpath=//div[@role='dialog']")).toBeHidden({ timeout: 15000 });
    console.log(`🎉 Verified Dispute submission for "${lead2Text}" in Disposition Logging!`);
  });
});
