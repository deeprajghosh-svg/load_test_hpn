import { test, expect } from '../../fixtures/base.fixture';
import type { Page } from '@playwright/test';
import adminData from '../../data/admin-data';
import { LoginPage } from '../../pages/login.page';
import { TeamPage } from '../../pages/team.page';
import { attachGuerrillaInbox, checkGuerrillaInbox, createGuerrillaInbox, waitForOtpFromGuerrillaMail } from '../../utils/guerrilla-mail';

const CONTRACTOR_URL = process.env.CONTRACTOR_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net';
const ADMIN_URL = (process.env.ADMIN_URL || adminData.adminUrl).replace(/\/$/, '');
const CONTRACTOR_PASSWORD = process.env.TEST_PASSWORD || 'Test@1234';

const TARGET_CONTRACTOR = {
  email: 'ylssgsry@guerrillamailblock.com',
  name: 'Christian Kingsley',
  group: 'Worcester County',
};

async function loginContractor(page: Page, email: string): Promise<void> {
  const loginPage = new LoginPage(page);
  const inbox = await attachGuerrillaInbox(email);
  const existing = await checkGuerrillaInbox(inbox.sidToken).catch(() => []);
  const excludeMailIds = new Set(existing.map((m) => String(m.mail_id)));

  await page.context().clearCookies();
  await page.goto(`${CONTRACTOR_URL}/sign_in`, { waitUntil: 'domcontentloaded' });
  await loginPage.fillCredentials(email, CONTRACTOR_PASSWORD);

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

async function openMemberTeamTab(adminApprovalPage: any, page: Page): Promise<void> {
  await page.context().clearCookies();
  await adminApprovalPage.login(
    ADMIN_URL,
    adminData.adminEmail,
    adminData.adminPassword,
    adminData.otp
  );
  await adminApprovalPage.navigateToMembers();
  await adminApprovalPage.searchAndOpenContractor(TARGET_CONTRACTOR.name);

  const teamTab = page
    .getByRole('tab', { name: /^Team$/i })
    .or(page.locator('button, [role="tab"]').filter({ hasText: /^Team$/i }))
    .first();
  await expect(teamTab).toBeVisible({ timeout: 10000 });
  await teamTab.click();
  await page.waitForTimeout(1500);

  const repLimitHeading = page.getByText(/Reps per Company Seat/i).first();
  if (!(await repLimitHeading.isVisible({ timeout: 2500 }).catch(() => false))) {
    const groupDropdown = page.locator('button, select').filter({ hasText: /Group|Select|Worcester/i }).first();
    await expect(groupDropdown).toBeVisible({ timeout: 10000 });
    await groupDropdown.click();
    await page.waitForTimeout(400);
    await page.locator('[role="option"], option').filter({ hasText: new RegExp(TARGET_CONTRACTOR.group, 'i') }).first().click();
    await page.waitForTimeout(400);

    const applyBtn = page.getByRole('button', { name: /^Apply$/i }).first();
    if (await applyBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await applyBtn.click();
      await page.waitForTimeout(1500);
    }
  }
}

async function setRepLimit(page: Page, value: string) {
  const repLimitInput = page
    .locator('label')
    .filter({ hasText: /Reps per Company Seat/i })
    .locator('xpath=following-sibling::input | ..//input | ../..//input')
    .or(page.locator('input[type="number"]'))
    .first();
  await expect(repLimitInput).toBeVisible({ timeout: 10000 });
  await repLimitInput.fill(value);

  const updateBtn = page.getByRole('button', { name: /^Update$/i }).first();
  const [resp] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'PATCH' && /rep-limit/i.test(r.url()), { timeout: 10000 }).catch(() => null),
    updateBtn.click(),
  ]);
  await page.waitForTimeout(800);
  return resp;
}

test.describe('Super Admin Rep Limit Configuration & Contractor Enforcement', () => {
  test.setTimeout(300000);

  test('Validate range (3..10), block contractor at limit 3, raise to 4 to allow 4th member, and block lowering below current count', async ({
    adminApprovalPage,
    page,
  }) => {
    const teamPage = new TeamPage(page);

    // ── 1. Super Admin validates 11 & 1 -> 400, sets limit to 3 ─────────────
    console.log('\n=== STEP 1: Super Admin validates range (3..10) & sets limit = 3 ===');
    await openMemberTeamTab(adminApprovalPage, page);

    const resp11 = await setRepLimit(page, '11');
    expect(resp11?.status()).toBe(400);
    console.log(`✅ Range validation (11): 400 ${await resp11?.text().catch(() => '')}`);

    const resp1 = await setRepLimit(page, '1');
    expect(resp1?.status()).toBe(400);
    console.log(`✅ Range validation (1): 400 ${await resp1?.text().catch(() => '')}`);

    const resp3 = await setRepLimit(page, '3');
    expect(resp3?.status()).toBeLessThan(300);
    await expect(page.getByText(/Rep limit updated successfully/i).first()).toBeVisible({ timeout: 8000 });
    console.log('✅ Super Admin set Reps per Company Seat = 3 ("Rep limit updated successfully.")');

    // ── 2. Contractor invites up to 3/3 and verifies 4th is blocked ─────────
    console.log('\n=== STEP 2: Contractor invites up to 3/3 & verifies cap ===');
    await loginContractor(page, TARGET_CONTRACTOR.email);
    await teamPage.navigateToTeam();

    const inviteBtn = page.getByRole('button', { name: /Invite Rep|Invite New Rep|Assign another rep/i }).first();
    for (let i = 1; i <= 3; i++) {
      const canInvite = (await inviteBtn.isVisible({ timeout: 4000 }).catch(() => false)) && !(await inviteBtn.isDisabled().catch(() => true));
      if (!canInvite) {
        console.log(`✅ Invite button hidden/disabled at cap 3/3 (iteration ${i})`);
        break;
      }
      const repInbox = await createGuerrillaInbox();
      const ex = Math.floor(200 + Math.random() * 799);
      const ln = Math.floor(1000 + Math.random() * 9000);
      await teamPage.fillAndSendInvitation({
        seatName: TARGET_CONTRACTOR.group,
        fullName: `Worcester Member ${i}`,
        email: repInbox.email,
        phone: `508${ex}${ln}`,
      });
      await page.waitForTimeout(1500);
      await teamPage.navigateToTeam();
    }

    // Confirm at 3/3 that Invite button is now hidden/disabled
    const canInviteAt3 = (await inviteBtn.isVisible({ timeout: 3000 }).catch(() => false)) && !(await inviteBtn.isDisabled().catch(() => true));
    expect(canInviteAt3).toBe(false);
    console.log('✅ Confirmed: Contractor is blocked from inviting a 4th rep when limit is 3');

    // ── 3. Super Admin raises limit to 4 ────────────────────────────────────
    console.log('\n=== STEP 3: Super Admin raises limit to 4 ===');
    await openMemberTeamTab(adminApprovalPage, page);
    const resp4 = await setRepLimit(page, '4');
    expect(resp4?.status()).toBeLessThan(300);
    await expect(page.getByText(/Rep limit updated successfully/i).first()).toBeVisible({ timeout: 8000 });
    console.log('✅ Raised Reps per Company Seat to 4');

    // ── 4. Contractor CAN now invite a 4th member! ──────────────────────────
    console.log('\n=== STEP 4: Contractor invites 4th member under limit 4 ===');
    await loginContractor(page, TARGET_CONTRACTOR.email);
    await teamPage.navigateToTeam();
    await expect(inviteBtn).toBeVisible({ timeout: 10000 });
    await expect(inviteBtn).toBeEnabled({ timeout: 5000 });

    const rep4Inbox = await createGuerrillaInbox();
    const ex4 = Math.floor(200 + Math.random() * 799);
    const ln4 = Math.floor(1000 + Math.random() * 9000);
    await teamPage.fillAndSendInvitation({
      seatName: TARGET_CONTRACTOR.group,
      fullName: 'Worcester Fourth Member',
      email: rep4Inbox.email,
      phone: `508${ex4}${ln4}`,
    });
    await teamPage.verifyPendingStatus(rep4Inbox.email);
    console.log(`🎉 Verified: Contractor successfully invited 4th member (${rep4Inbox.email}) under limit 4!`);

    // ── 5. Super Admin tries to lower limit to 3 while 4 reps exist -> 400 ──
    console.log('\n=== STEP 5: Super Admin tries to lower limit to 3 with 4 reps assigned ===');
    await openMemberTeamTab(adminApprovalPage, page);
    const respLower = await setRepLimit(page, '3');
    expect(respLower?.status()).toBe(400);
    const lowerBody = await respLower?.text().catch(() => '');
    console.log(`🎉 Verified: Lowering limit below current count (4) rejected with 400: ${lowerBody}`);
  });
});
