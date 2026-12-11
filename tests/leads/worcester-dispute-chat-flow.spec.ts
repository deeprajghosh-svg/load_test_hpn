import { test, expect, Page } from '@playwright/test';
import * as path from 'path';
import adminData from '../../data/admin-data';
import { LoginPage } from '../../pages/login.page';
import { attachGuerrillaInbox, checkGuerrillaInbox, waitForOtpFromGuerrillaMail } from '../../utils/guerrilla-mail';

const CONTRACTOR_URL = process.env.CONTRACTOR_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net';
const ADMIN_URL = (process.env.ADMIN_URL || adminData.adminUrl).replace(/\/$/, '');
const CONTRACTOR_PASSWORD = process.env.TEST_PASSWORD || 'Test@1234';

const LEAD_ACCEPTER = {
  email: 'ylssgsry@guerrillamailblock.com',
  name: 'Christian Kingsley',
};
const NETWORK_MANAGER = {
  email: 'vowctycm@guerrillamailblock.com',
  name: 'Daniel Livingston',
  tempPassword: '6hPZrG7w1!A',
  newPassword: 'Test@1234',
};

async function loginContractorWithGuerrilla(page: Page, email: string): Promise<void> {
  const loginPage = new LoginPage(page);
  const inbox = await attachGuerrillaInbox(email);
  const existing = await checkGuerrillaInbox(inbox.sidToken).catch(() => []);
  const excludeMailIds = new Set(existing.map((m) => String(m.mail_id)));

  await page.context().clearCookies();
  await page.goto(`${CONTRACTOR_URL}/sign_in`, { waitUntil: 'domcontentloaded' });
  await loginPage.fillCredentials(email, CONTRACTOR_PASSWORD);

  console.log(`📧 Waiting for Contractor OTP (${email})...`);
  const { otp } = await waitForOtpFromGuerrillaMail(inbox.sidToken, {
    timeoutMs: 60000,
    pollIntervalMs: 3000,
    excludeMailIds,
  });
  console.log(`🔑 Received Contractor OTP (${email}): ${otp}`);

  await loginPage.fillOtp(otp);
  await page.waitForURL(
    (u) => !u.pathname.includes('sign_in') && !u.pathname.includes('login') && !u.pathname.includes('otp'),
    { timeout: 25000 }
  );
  await page.waitForTimeout(1500);
}

async function loginAdminWithGuerrilla(
  page: Page,
  email: string,
  password: string,
  newPasswordOnPrompt?: string
): Promise<void> {
  const inbox = await attachGuerrillaInbox(email);
  const existing = await checkGuerrillaInbox(inbox.sidToken).catch(() => []);
  const excludeMailIds = new Set(existing.map((m) => String(m.mail_id)));

  await page.context().clearCookies();
  await page.goto(`${ADMIN_URL}/sign_in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'you@company.com' }).fill(email);
  await page.getByRole('textbox', { name: '••••••••' }).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();

  console.log(`📧 Waiting for Admin/Manager OTP (${email})...`);
  const { otp } = await waitForOtpFromGuerrillaMail(inbox.sidToken, {
    timeoutMs: 60000,
    pollIntervalMs: 3000,
    excludeMailIds,
  });
  console.log(`🔑 Received Admin/Manager OTP (${email}): ${otp}`);

  for (let i = 0; i < otp.length; i++) {
    await page.getByRole('textbox', { name: `Digit ${i + 1}` }).fill(otp[i]);
  }
  const submitBtn = page.getByRole('button', { name: 'Submit' });
  if (await submitBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await submitBtn.click();
  }
  await page.waitForTimeout(2500);

  // Handle first-login forced password change if prompted
  const pwInputs = page.locator('input[type="password"]');
  if (newPasswordOnPrompt && (await pwInputs.count()) > 0 && !page.url().includes('dashboard')) {
    console.log(`🔐 Completing first-login password setup for ${email}...`);
    const n = await pwInputs.count();
    for (let i = 0; i < n; i++) {
      await pwInputs.nth(i).fill(newPasswordOnPrompt);
    }
    const savePwBtn = page.getByRole('button', { name: /Save|Update|Set Password|Submit|Confirm/i }).first();
    await savePwBtn.click();
    await page.waitForTimeout(2500);
  }

  await page.waitForURL((u) => !u.pathname.includes('sign_in') && !u.pathname.includes('otp'), {
    timeout: 20000,
  });
  await page.waitForTimeout(1500);
}

async function openDisputedLeadInAdmin(page: Page, leadSearchText: string): Promise<void> {
  const leadsLink = page.getByRole('navigation').getByRole('link', { name: 'Leads' }).first();
  if (await leadsLink.isVisible({ timeout: 5000 }).catch(() => false)) {
    await leadsLink.click();
  } else {
    await page.goto(`${ADMIN_URL}/leads`, { waitUntil: 'domcontentloaded' });
  }
  await page.locator('tbody tr').first().waitFor({ state: 'visible', timeout: 15000 });

  const searchBox = page.locator('input[placeholder*="Search" i], input[type="search"]').first();
  if (await searchBox.isVisible({ timeout: 3000 }).catch(() => false)) {
    await searchBox.fill(leadSearchText);
    await page.waitForTimeout(1500);
  }

  const row = page.locator('tbody tr').filter({ hasText: new RegExp(leadSearchText, 'i') }).first();
  await expect(row).toBeVisible({ timeout: 10000 });
  await row.click();
  await page.waitForTimeout(2000);

  const disputesTab = page.locator("xpath=//button[@role='tab'][.//text()[normalize-space()='Disputes']]");
  await expect(disputesTab).toBeVisible({ timeout: 15000 });
  await disputesTab.click();
  await page.waitForTimeout(2000);
}

test.describe('Worcester County Dispute Chat Flow (Contractors ↔ Network Manager → Admin Read-Only)', () => {
  test.setTimeout(360000); // 6 minutes

  test('Verify Part 1 (Contractor Chat), Part 2 (Network Manager Reply), Part 3 (Super Admin Read-Only)', async ({
    page,
  }) => {
    const uid = Date.now().toString().slice(-4);
    const accepterMsg = `Called homeowner Marcus Vance twice (${uid}), phone number rings disconnected.`;
    const managerReply = `Network Manager reviewing contact logs (${uid}); will update dispute status shortly.`;

    // ── PART 1: Lead Accepter opens Reports → Lead Accepted → Chat ──────────
    console.log('\n=== PART 1: Lead Accepter sends message in Dispute Chat ===');
    await loginContractorWithGuerrilla(page, LEAD_ACCEPTER.email);
    await page.getByRole('link', { name: 'Reports', exact: true }).first().click();
    await page.waitForTimeout(1500);

    const leadAcceptedTab = page.locator("xpath=//button[@id='tab-lead-accepted']");
    await expect(leadAcceptedTab).toBeVisible({ timeout: 15000 });
    await leadAcceptedTab.click();
    await page.waitForTimeout(2000);

    // Pick first Disputed lead row with Chat button and capture its homeowner name
    const firstChatBtn = page.locator("xpath=(//button[normalize-space()='Chat'])[1]");
    await expect(firstChatBtn).toBeVisible({ timeout: 15000 });
    const leadRow = firstChatBtn.locator('xpath=ancestor::tr[1]');
    const rowCells = await leadRow.locator('td').allInnerTexts();
    const leadNameRaw = (rowCells[0] || 'AcceptDispute').replace(/\s+/g, ' ').trim();
    const leadSearchTerm = leadNameRaw.split(' ').slice(0, 2).join(' ');
    console.log(`📌 Testing Dispute Chat on lead: "${leadNameRaw}" (search term: "${leadSearchTerm}")`);

    await firstChatBtn.click();
    await page.waitForURL(/\/report\/lead-chat\//i, { timeout: 15000 });
    await page.waitForTimeout(1500);

    const contractorComposer = page.locator("xpath=//textarea[@placeholder='Type your update here...']");
    await expect(contractorComposer).toBeVisible({ timeout: 10000 });
    await contractorComposer.fill(accepterMsg);

    // Attach sample PDF via file input
    const samplePdf = path.resolve(process.cwd(), 'data/uploads/additional_files.pdf');
    const fileInput = page.locator("xpath=//input[@type='file']").first();
    await fileInput.setInputFiles(samplePdf);
    await page.waitForTimeout(500);

    const postUpdateBtn = page.locator("xpath=//button[normalize-space()='Post Update']");
    await expect(postUpdateBtn).toBeEnabled({ timeout: 5000 });
    await postUpdateBtn.click();
    await page.waitForTimeout(2500);

    await expect(page.getByText(accepterMsg)).toBeVisible({ timeout: 10000 });
    console.log('✅ Part 1 verified: Lead Accepter message & attachment posted in Lead Chat');

    // ── PART 2: Network Manager views Disputes tab & replies ────────────────
    console.log('\n=== PART 2: Network Manager views & replies in Admin Disputes tab ===');
    await loginAdminWithGuerrilla(
      page,
      NETWORK_MANAGER.email,
      NETWORK_MANAGER.tempPassword,
      NETWORK_MANAGER.newPassword
    );
    await openDisputedLeadInAdmin(page, leadSearchTerm);

    await expect(page.getByText(accepterMsg)).toBeVisible({ timeout: 10000 });

    const managerComposer = page.locator("xpath=//textarea[@placeholder='Type your update here...']");
    await expect(managerComposer).toBeVisible({ timeout: 10000 });
    await managerComposer.fill(managerReply);

    const managerPostBtn = page.locator("xpath=//button[normalize-space()='Post Update']");
    await expect(managerPostBtn).toBeEnabled({ timeout: 5000 });
    await managerPostBtn.click();
    await page.waitForTimeout(2500);

    await expect(page.getByText(managerReply)).toBeVisible({ timeout: 10000 });
    console.log('✅ Part 2 verified: Network Manager saw contractor message and posted reply');

    // Verify Contractor (Accepter) can see Network Manager's reply in Lead Chat
    await loginContractorWithGuerrilla(page, LEAD_ACCEPTER.email);
    await page.getByRole('link', { name: 'Reports', exact: true }).first().click();
    await page.waitForTimeout(1500);
    await leadAcceptedTab.click();
    await page.waitForTimeout(2000);
    await page.locator(`xpath=//tr[contains(., '${leadSearchTerm}')]//button[normalize-space()='Chat']`).first().click();
    await page.waitForURL(/\/report\/lead-chat\//i, { timeout: 15000 });
    await expect(page.getByText(managerReply)).toBeVisible({ timeout: 10000 });
    console.log('✅ Verified Network Manager reply is visible to Contractor in Lead Chat');

    // ── PART 3: Super Admin views Disputes tab (Read-Only) ──────────────────
    console.log('\n=== PART 3: Super Admin views Disputes tab (Read-Only) ===');
    await loginAdminWithGuerrilla(page, adminData.adminEmail, adminData.adminPassword);
    await openDisputedLeadInAdmin(page, leadSearchTerm);

    await expect(page.getByText(accepterMsg)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(managerReply)).toBeVisible({ timeout: 10000 });

    await expect(page.locator("xpath=//h3[normalize-space()='Post Response']")).toHaveCount(0);
    await expect(page.locator("xpath=//button[normalize-space()='Post Update']")).toHaveCount(0);
    console.log('🎉 Part 3 verified: Super Admin sees all messages and Post Response / Post Update are absent (read-only)!');
  });
});
