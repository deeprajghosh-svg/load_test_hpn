/**
 * Client demo video — Lead Management on the Contractor Web Portal (Worcester County, ZIP 01005)
 *
 * Flow (each role in its own fresh full-screen browser window, recorded separately):
 *   1. Contractor A (Ashley Carlisle — referrer)
 *        - Network → Create a Referral Lead (x2, realistic homeowner data)
 *        - After each referral: Reports → Lead Created → search the homeowner → lead is shown as OFFERED
 *   2. Contractor B (Christian Kingsley — Bathroom Remodeling — One Day)
 *        - Reports → Lead Received → search → Decline lead 1 (with reason)
 *        - Lead Received → search → Accept lead 2 (fee breakdown shown)
 *        - Lead Accepted → search → lead 2 is ACCEPTED
 *        - Disposition Logging → Update Lead Status → Disputed / Invalid Contact
 *        - Lead Accepted → Chat → post update
 *   3. Network Manager (Daniel Livingston — admin portal)
 *        - Leads → search lead 2 → Disputes tab → sees contractor's message → posts reply
 *
 * Verified manually on 2026-12-10. Notes learned during verification:
 *   - Offered leads must be accepted/declined within ~5 minutes, so the roles run back-to-back.
 *   - Dispute description is limited to 20 characters by the API (UI does not show an error).
 *   - Network Manager account still uses its temporary password (first-login change never completed).
 *   - Contractor and admin share a session link, so every role gets a brand-new browser instance.
 */
import { test, expect, chromium, Browser, Page } from '@playwright/test';
import * as path from 'path';
import adminData from '../../data/admin-data';
import { LoginPage } from '../../pages/login.page';
import { ReferralLeadPage } from '../../pages/referral-lead.page';
import { attachGuerrillaInbox, checkGuerrillaInbox, waitForOtpFromGuerrillaMail } from '../../utils/guerrilla-mail';

const CONTRACTOR_URL = (process.env.CONTRACTOR_URL || 'https://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net').replace(/\/$/, '');
const ADMIN_URL = (process.env.ADMIN_URL || adminData.adminUrl).replace(/\/$/, '');
const CONTRACTOR_PASSWORD = process.env.TEST_PASSWORD || 'Test@1234';

const CONTRACTOR_A = { email: 'hpkpfrel@guerrillamailblock.com' }; // Ashley Carlisle — Northstar Carpet Cleaning
const CONTRACTOR_B = { email: 'ylssgsry@guerrillamailblock.com', trade: 'Bathroom Remodeling — One Day' }; // Christian Kingsley
const NETWORK_MANAGER = {
  email: 'vowctycm@guerrillamailblock.com', // Daniel Livingston
  password: process.env.NETWORK_MANAGER_PASSWORD || '6hPZrG7w1!A',
};

// Screen is 1600x900 per monitor; record at the same size so the video is sharp and not letterboxed.
const SCREEN = { width: 1600, height: 900 };

// ── Realistic homeowner data for Barre, MA 01005 (Worcester County, area code 978) ──
const FIRST_NAMES = [
  'Thomas', 'Rebecca', 'Hannah', 'Samuel', 'Margaret', 'Nathaniel', 'Olivia', 'Benjamin', 'Evelyn', 'Lucas',
  'Caroline', 'Henry', 'Natalie', 'Patrick', 'Abigail', 'Daniel', 'Sophia', 'Andrew', 'Grace', 'Matthew',
];
const LAST_NAMES = [
  'Reynolds', 'Gallagher', 'Bennett', 'Whitaker', 'Sullivan', 'Caldwell', 'Harrington', 'Sterling', 'Brennan', 'Morrison',
  'Fitzgerald', 'Thornton', 'Lawson', 'Callahan', 'Hartley', 'Kendall', 'McAllister', 'Pierce', 'Holloway', 'Garrison',
];
// Real streets in Barre, MA
const STREETS = ['South Street', 'Summer Street', 'Pleasant Street', 'Worcester Road', 'Old Dana Road', 'Wheelwright Road', 'West Street', 'Mechanic Street'];
const PROJECT_NOTES = [
  'Master bathroom refresh — wants the old tub converted to a walk-in shower. Prefers an afternoon site visit; please use the side door.',
  'Guest bathroom needs a new vanity, toilet and tile surround. Home weekdays after 2 PM; dog in the yard, please call ahead.',
  'Leaking shower valve and dated fixtures in the main bath. Would like a one-day remodel quote before the holidays.',
  'Half-bath update for an elderly parent — wants grab bars and a low-threshold shower. Best reached by phone in the morning.',
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickUniqueHomeowner(excludeFullName?: string) {
  let firstName = '';
  let lastName = '';
  do {
    firstName = pick(FIRST_NAMES);
    lastName = pick(LAST_NAMES);
  } while (`${firstName} ${lastName}` === excludeFullName);

  const streetNum = Math.floor(12 + Math.random() * 480);
  // 555-01xx is the reserved fictional range, so no real household gets calls/SMS from the dev system.
  const line = String(100 + Math.floor(Math.random() * 100)).padStart(4, '0');
  const suffix = Math.floor(10 + Math.random() * 89);

  return {
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    phoneDigits: `978555${line}`,
    // Guerrilla Mail domain so no real person ever receives notifications from the dev system.
    email: `${firstName}.${lastName}${suffix}`.toLowerCase() + '@guerrillamailblock.com',
    address: `${streetNum} ${pick(STREETS)}, Barre, MA`,
    notes: pick(PROJECT_NOTES),
  };
}
type Homeowner = ReturnType<typeof pickUniqueHomeowner>;

// ── Browser / video helpers ────────────────────────────────────────────────
async function launchRoleBrowser(): Promise<{ browser: Browser; page: Page }> {
  const browser = await chromium.launch({
    headless: false,
    slowMo: 350,
    args: ['--start-fullscreen', '--window-position=0,0', `--window-size=${SCREEN.width},${SCREEN.height}`],
  });
  const context = await browser.newContext({
    viewport: null,
    recordVideo: { dir: path.resolve(process.cwd(), 'test-results/demo-videos'), size: SCREEN },
  });
  const page = await context.newPage();
  return { browser, page };
}

async function closeRoleBrowser(browser: Browser, page: Page, outFileName: string): Promise<void> {
  const video = page.video();
  await page.context().close();
  if (video) {
    const outPath = path.resolve(process.cwd(), 'reports', outFileName);
    await video.saveAs(outPath);
    console.log(`🎬 Saved video: ${outPath}`);
  }
  await browser.close();
}

/** Type like a person so the client can follow along in the video. */
async function typeHuman(page: Page, selectorOrLocator: string | ReturnType<Page['locator']>, text: string, delay = 35) {
  const loc = typeof selectorOrLocator === 'string' ? page.locator(selectorOrLocator).first() : selectorOrLocator;
  await loc.click();
  await loc.fill('');
  await loc.pressSequentially(text, { delay });
}

// ── Login helpers ─────────────────────────────────────────────────────────
async function snapshotInbox(email: string) {
  const inbox = await attachGuerrillaInbox(email);
  const existing = await checkGuerrillaInbox(inbox.sidToken).catch(() => []);
  return { inbox, excludeMailIds: new Set(existing.map((m) => String(m.mail_id))) };
}

async function loginContractor(page: Page, email: string): Promise<void> {
  const loginPage = new LoginPage(page);
  const { inbox, excludeMailIds } = await snapshotInbox(email);

  await page.goto(`${CONTRACTOR_URL}/sign_in`, { waitUntil: 'domcontentloaded' });
  await loginPage.fillCredentials(email, CONTRACTOR_PASSWORD);

  const { otp } = await waitForOtpFromGuerrillaMail(inbox.sidToken, { timeoutMs: 90000, pollIntervalMs: 3000, excludeMailIds });
  await loginPage.fillOtp(otp);
  await page.waitForURL((u) => !/sign_in|login|otp|vetting-check/.test(u.pathname), { timeout: 30000 });
  await page.waitForTimeout(1500);
}

async function loginManager(page: Page, email: string, password: string): Promise<void> {
  const { inbox, excludeMailIds } = await snapshotInbox(email);

  await page.goto(`${ADMIN_URL}/sign_in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'you@company.com' }).fill(email);
  await page.getByRole('textbox', { name: '••••••••' }).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL(/otp/, { timeout: 20000 });

  const { otp } = await waitForOtpFromGuerrillaMail(inbox.sidToken, { timeoutMs: 90000, pollIntervalMs: 3000, excludeMailIds });
  for (let i = 0; i < otp.length; i++) {
    await page.getByRole('textbox', { name: `Digit ${i + 1}` }).fill(otp[i]);
  }
  const sub = page.getByRole('button', { name: 'Submit' });
  if (await sub.isVisible({ timeout: 2000 }).catch(() => false)) await sub.click();
  await page.waitForURL((u) => !/sign_in|otp/.test(u.pathname), { timeout: 30000 });
  await page.waitForTimeout(1500);
}

// ── Contractor portal helpers ────────────────────────────────────────────
async function openReportsTab(page: Page, tabId: string): Promise<void> {
  if (!new URL(page.url()).pathname.startsWith('/report') || page.url().includes('lead-chat')) {
    await page.goto(`${CONTRACTOR_URL}/report`, { waitUntil: 'domcontentloaded' });
  }
  await page.locator(`#${tabId}`).click();
  await page.waitForTimeout(1500);
}

/** Search a Reports tab for the homeowner and return the matching row. */
async function searchReports(page: Page, fullName: string) {
  await typeHuman(page, 'input[placeholder="Search..."]', fullName, 60);
  const row = page.locator('tbody tr').filter({ hasText: fullName }).first();
  await expect(row).toBeVisible({ timeout: 15000 });
  await row.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  return row;
}

async function createReferralLead(page: Page, h: Homeowner, trade: string): Promise<void> {
  const referralLeadPage = new ReferralLeadPage(page);
  // Direct URL redirects to the dashboard, so go through Network → Create a Referral Lead like a user.
  await page.getByRole('link', { name: 'Network', exact: true }).click();
  await page.waitForTimeout(1500);
  await page.locator('a, button').filter({ hasText: /Create a Referral Lead|Create Referral/i }).first().click();
  await referralLeadPage.firstNameInput.waitFor({ state: 'visible', timeout: 15000 });

  await typeHuman(page, referralLeadPage.firstNameInput, h.firstName);
  await typeHuman(page, referralLeadPage.lastNameInput, h.lastName);
  await typeHuman(page, referralLeadPage.phoneInput, h.phoneDigits);
  await typeHuman(page, referralLeadPage.emailInput, h.email, 20);
  await typeHuman(page, referralLeadPage.addressInput, h.address);
  await typeHuman(page, referralLeadPage.zipInput, '01005');

  await page.locator('button').filter({ hasText: /Select a trade/i }).first().click();
  await page.getByRole('option', { name: trade }).first().click();
  // App shows which network partner the lead will go to
  await expect(page.getByText(/Referring to/i)).toBeVisible({ timeout: 10000 });
  await page.getByText(/Referring to/i).scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);

  await page.getByRole('button', { name: /^Urgent$/i }).first().click().catch(() => {});
  await typeHuman(page, page.locator('input[placeholder*="Back gate" i], textarea').first(), h.notes, 15);
  await page.waitForTimeout(800);

  await referralLeadPage.submitReferralBtn.click();
  await expect(page.getByText(/Referral sent successfully/i)).toBeVisible({ timeout: 15000 });
  await page.waitForURL(/\/report/, { timeout: 15000 });
  await page.waitForTimeout(1000);

  // Show the newly created lead in Lead Created
  await page.locator('#tab-lead-created').click();
  await page.waitForTimeout(1500);
  const row = await searchReports(page, h.fullName);
  await expect(row).toContainText(/OFFERED/i);
  await page.waitForTimeout(2000);
}

// ── Test ──────────────────────────────────────────────────────────────────
test.describe('Client demo — Lead management on contractor web (separate full-screen browser per role)', () => {
  test.setTimeout(15 * 60 * 1000);

  test('Referral → Lead Created → Received (decline / accept) → Accepted → Dispute → Chat → Manager reply', async () => {
    const homeowner1 = pickUniqueHomeowner();
    const homeowner2 = pickUniqueHomeowner(homeowner1.fullName);
    console.log(`🏠 Lead 1 (to decline): ${homeowner1.fullName} | Lead 2 (to accept): ${homeowner2.fullName}`);

    // ── ROLE 1: Contractor A creates two referral leads ──────────────────
    console.log(`\n=== BROWSER 1: Contractor A (${CONTRACTOR_A.email}) ===`);
    const b1 = await launchRoleBrowser();
    await loginContractor(b1.page, CONTRACTOR_A.email);
    await createReferralLead(b1.page, homeowner1, CONTRACTOR_B.trade);
    await createReferralLead(b1.page, homeowner2, CONTRACTOR_B.trade);
    await closeRoleBrowser(b1.browser, b1.page, 'demo-part1-contractor-referrer.webm');

    // ── ROLE 2: Contractor B declines, accepts, disputes, chats ──────────
    console.log(`\n=== BROWSER 2: Contractor B (${CONTRACTOR_B.email}) ===`);
    const b2 = await launchRoleBrowser();
    const p2 = b2.page;
    await loginContractor(p2, CONTRACTOR_B.email);

    // Lead Received → Decline lead 1
    await openReportsTab(p2, 'tab-lead-received');
    let row = await searchReports(p2, homeowner1.fullName);
    await expect(row).toContainText(/Respond within/i);
    await row.locator("button[aria-label='Decline']").click();
    const declineDlg = p2.locator("xpath=//div[@role='dialog'][.//text()[contains(., 'Decline this lead?')]]");
    await expect(declineDlg).toBeVisible({ timeout: 10000 });
    await typeHuman(p2, declineDlg.locator('textarea'), 'Our crew is fully booked through the end of next week, so we cannot schedule a site visit in the requested timeframe.', 15);
    await p2.waitForTimeout(1000);
    await declineDlg.locator("xpath=.//button[normalize-space()='Decline']").click();
    await expect(declineDlg).toBeHidden({ timeout: 15000 });
    await p2.waitForTimeout(1500);

    // Lead Received → Accept lead 2 (pause on the fee breakdown)
    row = await searchReports(p2, homeowner2.fullName);
    await row.locator("button[aria-label='Accept']").click();
    const acceptDlg = p2.locator("xpath=//div[@role='dialog'][.//text()[contains(., 'Accept this lead?')]]");
    await expect(acceptDlg).toBeVisible({ timeout: 10000 });
    await expect(acceptDlg).toContainText(/Total charge/i);
    await p2.waitForTimeout(3000);
    await acceptDlg.locator("xpath=.//button[normalize-space()='Accept']").click();
    await expect(acceptDlg).toBeHidden({ timeout: 15000 });
    await p2.waitForTimeout(1500);

    // Lead Accepted → lead 2 is ACCEPTED
    await openReportsTab(p2, 'tab-lead-accepted');
    row = await searchReports(p2, homeowner2.fullName);
    await expect(row).toContainText(/ACCEPTED/i);
    await p2.waitForTimeout(2000);

    // Disposition Logging → mark lead 2 as Disputed (Invalid Contact)
    await openReportsTab(p2, 'tab-disposition-logging');
    row = p2.locator('tbody tr').filter({ hasText: homeowner2.fullName }).first();
    await row.scrollIntoViewIfNeeded();
    await row.getByRole('button', { name: 'Update Lead Status' }).click();
    const statusDlg = p2.locator("xpath=//div[@role='dialog']");
    await statusDlg.locator("xpath=.//label[normalize-space()='Status']/following-sibling::div//button[@aria-haspopup='listbox']").click();
    await statusDlg.locator("xpath=.//button[@role='option'][.//span[normalize-space()='Disputed']]").click();
    await statusDlg.locator("xpath=.//label[normalize-space()='Dispute Reason']/following-sibling::div//button[@aria-haspopup='listbox']").click();
    await statusDlg.locator("xpath=.//button[@role='option'][normalize-space()='Invalid Contact']").click();
    // API limit: description must be at most 20 characters
    await typeHuman(p2, statusDlg.locator("textarea[placeholder='Enter a description']"), 'Phone not in service', 60);
    await p2.waitForTimeout(1000);
    await statusDlg.getByRole('button', { name: 'Update', exact: true }).click();
    await expect(statusDlg).toBeHidden({ timeout: 15000 });
    await expect(p2.locator('tbody tr').filter({ hasText: homeowner2.fullName }).first()).toContainText(/DISPUTED/i);
    await p2.waitForTimeout(2000);

    // Lead Accepted → Chat → post update
    await openReportsTab(p2, 'tab-lead-accepted');
    row = await searchReports(p2, homeowner2.fullName);
    await row.getByRole('button', { name: 'Chat' }).click();
    await p2.waitForURL(/\/report\/lead-chat\//i, { timeout: 15000 });
    const contractorMsg = `Hi team, I called ${homeowner2.firstName} twice this afternoon and the number goes straight to a "not in service" message. Could you please confirm the correct contact details?`;
    await typeHuman(p2, "textarea[placeholder='Type your update here...']", contractorMsg, 12);
    await p2.getByRole('button', { name: 'Post Update' }).click();
    await expect(p2.getByText(/Update posted successfully/i)).toBeVisible({ timeout: 10000 });
    await expect(p2.getByText(contractorMsg, { exact: true })).toBeVisible({ timeout: 10000 });
    await p2.waitForTimeout(3000);
    await closeRoleBrowser(b2.browser, p2, 'demo-part2-contractor-receiver.webm');

    // ── ROLE 3: Network Manager reviews the dispute and replies ──────────
    console.log(`\n=== BROWSER 3: Network Manager (${NETWORK_MANAGER.email}) ===`);
    const b3 = await launchRoleBrowser();
    const p3 = b3.page;
    await loginManager(p3, NETWORK_MANAGER.email, NETWORK_MANAGER.password);

    await p3.getByRole('navigation').getByRole('link', { name: 'Leads' }).first().click();
    await p3.locator('tbody tr').first().waitFor({ state: 'visible', timeout: 15000 });
    await typeHuman(p3, 'input[placeholder*="Search" i], input[type="search"]', homeowner2.fullName, 60);
    const mgrRow = p3.locator('tbody tr').filter({ hasText: homeowner2.fullName }).first();
    await expect(mgrRow).toContainText(/DISPUTED/i, { timeout: 15000 });
    await p3.waitForTimeout(1500);
    await mgrRow.click();
    await p3.getByRole('tab', { name: /Disputes/ }).click();
    await expect(p3.getByText(/INVALID CONTACT/i)).toBeVisible({ timeout: 10000 });
    await p3.waitForTimeout(2000);
    await p3.getByText(contractorMsg, { exact: true }).scrollIntoViewIfNeeded();
    await p3.waitForTimeout(2000);

    const managerReply = `Thanks for flagging this. We're reaching out to ${homeowner2.firstName} by email to confirm the correct phone number and will update the lead within 24 hours.`;
    await typeHuman(p3, "textarea[placeholder='Type your update here...']", managerReply, 12);
    await p3.getByRole('button', { name: 'Post Update' }).click();
    await expect(p3.getByText(managerReply, { exact: true })).toBeVisible({ timeout: 10000 });
    await p3.getByText(managerReply, { exact: true }).scrollIntoViewIfNeeded();
    await p3.waitForTimeout(3500);
    await closeRoleBrowser(b3.browser, p3, 'demo-part3-network-manager-reply.webm');
  });
});
