/**
 * Client demo video (HAPPY FLOW) — Super Admin rep-limit control + targeted Group News (web + mobile)
 *
 * Recorded parts (each role in its own fresh full-screen browser; mobile via adb screenrecord):
 *   1. Super Admin   — Members → Ashley Carlisle → Team: "Reps per Company Seat" shows the default 3.
 *                      News → Create News (Published) targeted to the Worcester County group.
 *   2. Contractor web (Ashley, Worcester) — Team 2/3 → invites a rep → 3/3 (seat full, "Invite Rep" hidden).
 *                      News → the targeted Worcester news is visible.
 *   3. Super Admin   — increases Reps per Company Seat from 3 to 4.
 *   4. Mobile app    — Team (3/4) with "+ Add Member" → adds a member → Team (4/4).
 *                      Group News tab shows the Worcester news.
 *
 * Preconditions (set up and verified manually 2026-12-10):
 *   - Ashley Carlisle (hpkpfrel@guerrillamailblock.com, Worcester County) has exactly 2 reps and the default limit 3.
 *   - Android emulator `emulator-5554` running, HPN app logged in as Ashley Carlisle.
 *   - This is a one-shot recording: reps removed later are only *suspended* and still count toward the limit,
 *     so a re-run needs another contractor that is still at the default limit with 2 reps.
 */
import { test, expect, chromium, Browser, BrowserContext, Page } from '@playwright/test';
import { execSync, spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import adminData from '../../data/admin-data';
import { attachGuerrillaInbox, checkGuerrillaInbox, waitForOtpFromGuerrillaMail } from '../../utils/guerrilla-mail';

const CONTRACTOR_URL = (process.env.CONTRACTOR_URL || 'https://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net').replace(/\/$/, '');
const ADMIN_URL = (process.env.ADMIN_URL || adminData.adminUrl).replace(/\/$/, '').replace(/^http:/, 'https:');
const PASSWORD = process.env.TEST_PASSWORD || 'Test@1234';

const SUPER_ADMIN = { email: adminData.adminEmail, password: adminData.adminPassword };
const CONTRACTOR = { email: process.env.DEMO_CONTRACTOR_EMAIL || 'hpkpfrel@guerrillamailblock.com', name: process.env.DEMO_CONTRACTOR_NAME || 'Ashley Carlisle', group: 'Worcester County' };

const SERIAL = process.env.ANDROID_SERIAL || 'emulator-5554';
const APP = 'com.homeprofessionalnetwork.app';
const QA = path.join(process.env.HOME || '/home/wadmin', '.gemini/config/plugins/android-emulator-qa/scripts/android-qa.py');

const SCREEN = { width: 1600, height: 900 };
const REPORTS = path.resolve(process.cwd(), 'reports');
const MOBILE_TMP = path.resolve(process.cwd(), 'test-results/mobile-ui');

// ── Realistic demo data ──────────────────────────────────────────────────
const sfx = () => Math.floor(10 + Math.random() * 89);
const MEETING_DATE = new Date(Date.now() + 8 * 24 * 3600 * 1000);
const MEETING_LABEL = MEETING_DATE.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }); // e.g. "December 18"
const NEWS = {
  title: `Worcester County Network Meeting — ${MEETING_LABEL}`,
  description:
    `Join fellow Worcester County members on ${MEETING_DATE.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })} ` +
    'at 7:30 AM at the Barre Town Hall community room. Agenda: Q4 lead performance review, new referral incentives ' +
    'for next year, and an open floor for member introductions. Coffee and breakfast provided — please RSVP to your Network Manager.',
};
const WEB_REP = { name: 'Olivia Thornton', email: `olivia.thornton${sfx()}@guerrillamailblock.com`, phone: `978555${String(100 + sfx()).padStart(4, '0')}` };
const MOBILE_REP = { name: 'Daniel Whitaker', email: `daniel.whitaker${sfx()}@guerrillamailblock.com`, phone: `978555${String(100 + sfx()).padStart(4, '0')}` };

// ── Browser helpers ──────────────────────────────────────────────────────
async function launchRecordedBrowser(): Promise<{ browser: Browser; context: BrowserContext; page: Page }> {
  const browser = await chromium.launch({
    headless: false,
    slowMo: 300,
    args: ['--start-fullscreen', '--window-position=0,0', `--window-size=${SCREEN.width},${SCREEN.height}`],
  });
  const context = await browser.newContext({
    viewport: null,
    recordVideo: { dir: path.resolve(process.cwd(), 'test-results/demo-videos'), size: SCREEN },
  });
  return { browser, context, page: await context.newPage() };
}

async function closeRecordedBrowser(b: { browser: Browser; context: BrowserContext; page: Page }, outFile: string) {
  const video = b.page.video();
  await b.context.close();
  if (video) {
    await video.saveAs(path.join(REPORTS, outFile));
    console.log(`🎬 Saved ${outFile}`);
  }
  await b.browser.close();
}

async function typeHuman(loc: ReturnType<Page['locator']>, text: string, delay = 35) {
  await loc.click();
  await loc.fill('');
  await loc.pressSequentially(text, { delay });
}

async function fillOtpDigits(page: Page, otp: string) {
  for (let i = 0; i < otp.length; i++) await page.getByRole('textbox', { name: `Digit ${i + 1}` }).fill(otp[i]);
  const submit = page.getByRole('button', { name: /^(Submit|Verify)/i });
  if (await submit.isVisible({ timeout: 2000 }).catch(() => false)) await submit.click();
}

async function loginWithGuerrilla(page: Page, baseUrl: string, email: string, password: string) {
  const inbox = await attachGuerrillaInbox(email);
  const existing = await checkGuerrillaInbox(inbox.sidToken).catch(() => []);
  const excludeMailIds = new Set(existing.map((m) => String(m.mail_id)));
  await page.goto(`${baseUrl}/sign_in`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'you@company.com' }).fill(email);
  await page.getByRole('textbox', { name: '••••••••' }).fill(password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.waitForURL(/otp/, { timeout: 20000 });
  const { otp } = await waitForOtpFromGuerrillaMail(inbox.sidToken, { timeoutMs: 90000, pollIntervalMs: 3000, excludeMailIds });
  await fillOtpDigits(page, otp);
  await page.waitForURL((u) => !/sign_in|otp|vetting-check/.test(u.pathname), { timeout: 30000 });
  await page.waitForTimeout(1500);
}

// ── Admin helpers ────────────────────────────────────────────────────────
async function openMemberTeamTab(page: Page, memberName: string) {
  await page.getByRole('link', { name: 'Network' }).first().click();
  await page.getByRole('tab', { name: 'Members' }).click();
  await page.waitForTimeout(1200);
  await typeHuman(page.locator('input[placeholder*="Search" i]').first(), memberName, 50);
  const row = page.locator('tbody tr').filter({ hasText: memberName }).first();
  await expect(row).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(800);
  await row.click();
  await page.getByRole('tab', { name: /^Team/ }).click();
  const panel = page.getByRole('tabpanel', { name: 'Team' });
  await expect(panel.getByText('Reps per Company Seat')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(1500);
  return panel;
}

async function setRepLimit(page: Page, panel: ReturnType<Page['getByRole']>, value: string, expectedToast: RegExp) {
  const input = panel.getByRole('textbox').first();
  await input.click();
  await input.fill('');
  await input.pressSequentially(value, { delay: 150 });
  await page.waitForTimeout(600);
  await panel.getByRole('button', { name: 'Update' }).click();
  await expect(page.getByText(expectedToast).first()).toBeVisible({ timeout: 10000 });
  await page.waitForTimeout(2500);
}

// ── Mobile (adb) helpers ─────────────────────────────────────────────────
const adb = (cmd: string) => execSync(`adb -s ${SERIAL} ${cmd}`, { encoding: 'utf8' }).trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function mobileUi(): string {
  fs.mkdirSync(MOBILE_TMP, { recursive: true });
  const xml = path.join(MOBILE_TMP, 'ui.xml');
  const txt = path.join(MOBILE_TMP, 'ui.txt');
  execSync(`python3 "${QA}" dump-ui --serial ${SERIAL} --out "${xml}"`);
  execSync(`python3 "${QA}" summarize-ui --input "${xml}" --out "${txt}"`);
  return fs.readFileSync(txt, 'utf8');
}
async function mobileTap(target: string, wait = 2500) {
  mobileUi();
  const xy = execSync(`python3 "${QA}" pick --input "${path.join(MOBILE_TMP, 'ui.xml')}" --target "${target}"`, { encoding: 'utf8' }).trim();
  adb(`shell input tap ${xy}`);
  await sleep(wait);
}
const mobileType = (text: string) => adb(`shell input text "${text.replace(/ /g, '%s')}"`);
const teamLabel = (ui: string) => (ui.match(/Team \((\d+)\/(\d+)\)/) || [])[0] || '';

async function openMobileTeam(): Promise<string> {
  await mobileTap('More Tab 5 of 5');
  await mobileTap('My Profile');
  await mobileTap('Edit Company Profile Manage your public profile, services & team', 3000);
  const label = teamLabel(mobileUi());
  await mobileTap(label, 3000);
  return label;
}

// ── Test ──────────────────────────────────────────────────────────────────
test.describe('Client demo — Rep limit control & targeted Group News (happy flow, web + mobile)', () => {
  test.setTimeout(20 * 60 * 1000);

  test('Admin increases the rep limit and the contractor adds a member; targeted News reaches the group on web and mobile', async () => {
    fs.mkdirSync(REPORTS, { recursive: true });
    expect(adb('get-state')).toBe('device');

    // ── PART 1: Super Admin — default rep limit & targeted News ─────────
    console.log('\n=== PART 1: Super Admin — rep limit (default 3) & publish targeted News ===');
    const a1 = await launchRecordedBrowser();
    await loginWithGuerrilla(a1.page, ADMIN_URL, SUPER_ADMIN.email, SUPER_ADMIN.password);
    let panel = await openMemberTeamTab(a1.page, CONTRACTOR.name);
    await expect(panel.getByRole('textbox').first()).toHaveValue('3');
    await panel.getByText('Reps per Company Seat').scrollIntoViewIfNeeded();
    await a1.page.waitForTimeout(3500);

    await a1.page.getByRole('link', { name: 'News' }).first().click();
    await a1.page.waitForTimeout(1500);
    await a1.page.getByRole('button', { name: 'Create News' }).click();
    await typeHuman(a1.page.locator('input[placeholder*="Network Meeting"]'), NEWS.title, 30);
    await a1.page.locator('input[placeholder*="search tags" i]').click();
    await a1.page.getByText('event', { exact: true }).first().click();
    await a1.page.getByRole('heading', { name: 'Add News' }).click();
    await a1.page.getByRole('button', { name: 'Status' }).click();
    await a1.page.getByText('Published', { exact: true }).click();
    await expect(a1.page.getByRole('checkbox', { name: 'All Groups' })).not.toBeChecked();
    const groupInput = a1.page.getByRole('textbox', { name: 'Select Group' });
    await typeHuman(groupInput, 'Worc', 80);
    await a1.page.waitForTimeout(1200);
    await a1.page.locator('div, li, span').filter({ hasText: /^Worcester County$/ }).last().click();
    await a1.page.getByRole('heading', { name: 'Add News' }).click();
    await typeHuman(a1.page.getByRole('textbox', { name: 'Details about the news update...' }), NEWS.description, 8);
    await a1.page.waitForTimeout(1500);
    await a1.page.getByRole('button', { name: 'Add News' }).click();
    await a1.page.waitForURL(/\/news$/, { timeout: 15000 });
    await expect(a1.page.getByText(NEWS.title, { exact: true })).toBeVisible({ timeout: 15000 });
    await a1.page.waitForTimeout(3000);
    await closeRecordedBrowser(a1, 'demo2-part1-admin-limit-and-news.webm');

    // ── PART 2: Contractor (web) — fills the last slot, sees the News ───
    console.log('\n=== PART 2: Contractor (web) ===');
    const c1 = await launchRecordedBrowser();
    await loginWithGuerrilla(c1.page, CONTRACTOR_URL, CONTRACTOR.email, PASSWORD);
    await c1.page.getByRole('link', { name: 'Team', exact: true }).click();
    await expect(c1.page.getByText(/Rep Assignments:\s*2\s*\/\s*3/)).toBeVisible({ timeout: 15000 });
    await c1.page.waitForTimeout(2500);

    await c1.page.getByRole('button', { name: 'Invite Rep' }).click();
    const modal = c1.page.locator('[role="dialog"]').first();
    await modal.getByText('Select a seat').click();
    await c1.page.getByRole('option', { name: CONTRACTOR.group }).click();
    await typeHuman(modal.locator('input[placeholder="John Doe"]'), WEB_REP.name);
    await typeHuman(modal.locator('input[placeholder="john@example.com"]'), WEB_REP.email, 20);
    await typeHuman(modal.locator('input[placeholder*="555"]'), WEB_REP.phone);
    for (const p of ['Read Self Profile & Permissions', 'Submit a lead', 'Accept, decline, or dispute a lead', 'Browse Created and Referred Leads']) {
      await modal.getByText(p, { exact: true }).click();
    }
    await c1.page.waitForTimeout(1000);
    await modal.getByRole('button', { name: 'Send Invitation' }).click();
    await expect(c1.page.getByText(/Invitation sent successfully/i)).toBeVisible({ timeout: 15000 });
    await expect(c1.page.getByText(/Rep Assignments:\s*3\s*\/\s*3/)).toBeVisible({ timeout: 15000 });
    await expect(c1.page.getByRole('button', { name: 'Invite Rep' })).toBeHidden({ timeout: 10000 });
    await c1.page.getByText(WEB_REP.email).scrollIntoViewIfNeeded();
    await c1.page.waitForTimeout(3000);
    await c1.page.mouse.wheel(0, -3000);
    await c1.page.waitForTimeout(1500);

    await c1.page.getByRole('link', { name: 'News', exact: true }).click();
    await expect(c1.page.getByText(NEWS.title, { exact: true })).toBeVisible({ timeout: 15000 });
    await c1.page.waitForTimeout(4000);
    await closeRecordedBrowser(c1, 'demo2-part2-contractor-web.webm');

    // ── PART 3: Super Admin increases the limit to 4 ─────────────────────
    console.log('\n=== PART 3: Super Admin increases rep limit to 4 ===');
    const a2 = await launchRecordedBrowser();
    await loginWithGuerrilla(a2.page, ADMIN_URL, SUPER_ADMIN.email, SUPER_ADMIN.password);
    panel = await openMemberTeamTab(a2.page, CONTRACTOR.name);
    await expect(panel.getByText(WEB_REP.email)).toBeVisible({ timeout: 10000 });
    await setRepLimit(a2.page, panel, '4', /Rep limit updated successfully/i);
    await closeRecordedBrowser(a2, 'demo2-part3-admin-increase-limit.webm');

    // ── PART 4: Mobile app — Team 3/4 → add member → 4/4; Group News ─────
    console.log('\n=== PART 4: Mobile app (emulator) ===');
    const devicePath = '/sdcard/hpn-demo-mobile.mp4';
    adb(`shell rm -f ${devicePath}`);
    adb(`shell am force-stop ${APP}`);
    const recorder: ChildProcess = spawn('adb', ['-s', SERIAL, 'shell', 'screenrecord', '--bit-rate', '8000000', '--time-limit', '175', devicePath]);
    await sleep(1500);
    try {
      adb(`shell am start -n ${APP}/.MainActivity`);
      await sleep(7000);

      const before = await openMobileTeam();
      expect(before).toBe('Team (3/4)');
      expect(mobileUi()).toContain('+ Add Member');
      await sleep(2500);

      adb('shell input swipe 540 700 540 2000 300');
      await sleep(800);
      adb('shell input tap 810 1065'); // "+ Add Member"
      await sleep(2500);
      adb('shell input tap 540 1529'); // Full Name
      await sleep(1500);
      mobileType(MOBILE_REP.name);
      adb('shell input keyevent 61');
      mobileType(MOBILE_REP.email);
      adb('shell input keyevent 61');
      mobileType(MOBILE_REP.phone);
      adb('shell input keyevent 4'); // hide keyboard
      await sleep(1500);
      for (let i = 0; i < 3; i++) { adb('shell input swipe 540 1900 540 800 300'); await sleep(900); }
      const checkboxes = mobileUi().split('\n').filter((l) => l.includes('CheckBox')).map((l) => {
        const m = l.match(/bounds=\[(\d+),(\d+)\]\[(\d+),(\d+)\]/)!;
        return { x: (Number(m[1]) + Number(m[3])) >> 1, y: (Number(m[2]) + Number(m[4])) >> 1, checked: l.includes('checked') };
      });
      // [0] = group (pre-ticked); tick the first four permissions
      for (const cb of checkboxes.slice(1, 5)) { if (!cb.checked) { adb(`shell input tap ${cb.x} ${cb.y}`); await sleep(500); } }
      await sleep(1000);
      await mobileTap('Save Member', 4000);

      adb('shell input swipe 540 700 540 2000 300');
      await sleep(1500);
      const after = mobileUi();
      expect(teamLabel(after)).toBe('Team (4/4)');
      await sleep(2000);
      // The new member is added at the bottom of the list — scroll down to show it
      let listed = false;
      for (let i = 0; i < 4 && !listed; i++) {
        adb('shell input swipe 540 1900 540 900 400');
        await sleep(1200);
        listed = mobileUi().includes(MOBILE_REP.name);
      }
      expect(listed, `${MOBILE_REP.name} listed in mobile Team`).toBe(true);
      await sleep(2500);

      // Company Profile is a sub-screen without the bottom tab bar — go back to reach "News"
      for (let i = 0; i < 3 && !mobileUi().includes('News Tab 3 of 5'); i++) { adb('shell input keyevent 4'); await sleep(2000); }
      await mobileTap('News Tab 3 of 5', 4000);
      expect(mobileUi()).toContain(NEWS.title);
      await sleep(4500);
    } finally {
      try { adb('shell pkill -INT screenrecord'); } catch { /* already stopped */ }
      await new Promise((r) => recorder.once('exit', r));
      await sleep(2000);
      execSync(`adb -s ${SERIAL} pull ${devicePath} "${path.join(REPORTS, 'demo2-part4-mobile.mp4')}"`);
      console.log('🎬 Saved demo2-part4-mobile.mp4');
    }
  });
});
