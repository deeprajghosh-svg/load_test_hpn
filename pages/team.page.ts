import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './base.page';
import { waitForVerificationLinkFromGuerrillaMail } from '../utils/guerrilla-mail';

export interface InviteRepDetails {
  seatName: string;
  fullName: string;
  email: string;
  phone: string;
}

export class TeamPage extends BasePage {
  // Navigation
  readonly teamLink: Locator;

  // Invite Rep modal
  readonly nameInput: Locator;
  readonly emailInput: Locator;
  readonly phoneInput: Locator;

  // Status
  readonly pendingStatus: Locator;

  constructor(page: Page) {
    super(page);
    this.teamLink = page.getByRole('link', { name: 'Team' });
    this.nameInput = page.getByRole('textbox', { name: 'John Doe' })
      .or(page.locator('input[name="fullName"], input[placeholder*="John"], input[placeholder*="Name"]'))
      .first();
    this.emailInput = page.getByRole('textbox', { name: 'john@example.com' })
      .or(page.locator('input[name="email"], input[placeholder*="example.com"], input[type="email"]'))
      .first();
    this.phoneInput = page.getByRole('textbox', { name: '(555) 123-' })
      .or(page.locator('input[name="phone"], input[placeholder*="555"], input[type="tel"]'))
      .first();
    this.pendingStatus = page.getByText(/pending/i).first();
  }

  /** Navigate to Team page via nav link */
  async navigateToTeam(): Promise<void> {
    console.log('\n🧭 Navigating to Team page...');
    const isTeamLinkVisible = await this.teamLink.isVisible({ timeout: 3000 }).catch(() => false);
    if (isTeamLinkVisible) {
      await this.teamLink.click();
    } else {
      const baseUrl = process.env.CONTRACTOR_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net';
      await this.page.goto(`${baseUrl}/team`, { waitUntil: 'domcontentloaded' });
    }
    await this.page.waitForTimeout(2000);
    console.log(`  📍 Current URL after Team navigation: ${this.page.url()}`);
  }

  /** Open the Invite Rep modal/form */
  async openInviteRepForm(): Promise<void> {
    const modal = this.page.locator('dialog, [role="dialog"]').filter({ hasText: /Invite/i });
    if (await modal.isVisible().catch(() => false)) {
      return;
    }
    console.log('  📋 Opening Invite Rep form...');
    const btn = this.page.getByRole('button', { name: /Invite Rep|Invite New Rep|Assign another rep/i }).first();
    await btn.waitFor({ state: 'visible', timeout: 15000 });
    await btn.click();
    await this.page.waitForTimeout(1000);
  }

  /** Select a seat from the dropdown */
  async selectSeat(seatName?: string): Promise<void> {
    console.log(`  💺 Selecting seat: ${seatName || 'first available'}`);
    const modal = this.page.locator('dialog, [role="dialog"]').filter({ hasText: /Invite/i });
    const seatTrigger = modal.locator('[role="combobox"], button:has-text("Select"), label:has-text("Seat") + div button').first();
    
    await seatTrigger.waitFor({ state: 'visible', timeout: 10000 });

    const isDisabled = (await seatTrigger.getAttribute('aria-disabled').catch(() => null)) === 'true'
      || (await seatTrigger.isDisabled().catch(() => false));

    if (isDisabled) {
      console.log('  ℹ️ Seat dropdown is disabled — using pre-selected seat.');
      return;
    }

    // Check if the requested seat (or any seat) is already selected in the trigger
    const existingText = (await seatTrigger.textContent().catch(() => '')) || '';
    if (seatName && existingText.toLowerCase().includes(seatName.toLowerCase())) {
      console.log(`  ℹ️ Seat "${seatName}" is already selected.`);
      return;
    }

    await seatTrigger.click();
    await this.page.waitForTimeout(600);

    if (seatName) {
      const targetOption = this.page
        .locator("[role='option'], [data-radix-collection-item], div[role='option'], li[role='option']")
        .filter({ hasText: new RegExp(seatName, 'i') })
        .first();

      if (await targetOption.isVisible({ timeout: 2000 }).catch(() => false)) {
        await targetOption.click();
        await this.page.waitForTimeout(500);
        console.log(`  ✅ Selected seat: "${seatName}"`);
        return;
      }
    }

    // Fallback to first available seat option
    const firstOption = this.page
      .locator("[role='option'], [data-radix-collection-item], div[role='option'], li[role='option']")
      .first();
    await firstOption.waitFor({ state: 'visible', timeout: 5000 });
    const selectedText = (await firstOption.textContent().catch(() => '')) || 'first option';
    await firstOption.click();
    await this.page.waitForTimeout(500);
    console.log(`  ✅ Selected seat option: "${selectedText.trim()}"`);
  }

  /** Fill the invite rep form and submit */
  async fillAndSendInvitation(details: InviteRepDetails): Promise<void> {
    await this.openInviteRepForm();
    const modal = this.page.locator('dialog, [role="dialog"]').filter({ hasText: /Invite/i });
    await this.selectSeat(details.seatName);

    console.log(`  ✍️ Filling rep details: ${details.fullName} (${details.email})`);
    const nameInput = modal.locator('input[placeholder*="John"], input[name="fullName"], input[placeholder*="Name"]').first();
    await nameInput.click();
    await nameInput.fill(details.fullName);

    const emailInput = modal.locator('input[placeholder*="example"], input[name="email"], input[type="email"]').first();
    await emailInput.click();
    await emailInput.fill(details.email);

    const phoneInput = modal.locator('input[placeholder*="555"], input[name="phone"], input[type="tel"]').first();
    await phoneInput.click();
    await phoneInput.fill(details.phone);

    console.log('  📤 Sending invitation...');
    const sendBtn = modal.getByRole('button', { name: /Send Invitation|Send/i }).first();
    await sendBtn.scrollIntoViewIfNeeded();
    await this.page.waitForTimeout(500);
    await sendBtn.click();
    
    // Wait for the invite modal/dialog to close
    try {
      await modal.waitFor({ state: 'hidden', timeout: 10000 });
    } catch (e) {
      // Check if validation error is showing inside modal
      const errLocator = modal.locator('.text-red-500, [class*="error"], p:has-text("valid")').first();
      const errText = (await errLocator.textContent().catch(() => ''))?.trim();
      if (errText) {
        console.log(`  ⚠️ Form validation error detected: "${errText}"`);
        throw new Error(`Invitation failed due to validation error: "${errText}"`);
      }
      throw e;
    }
    await this.page.waitForTimeout(1500);
  }

  /** Verify the invited rep shows "pending" status */
  async verifyPendingStatus(repEmail?: string): Promise<void> {
    console.log(`  🔍 Verifying pending status${repEmail ? ` for ${repEmail}` : ''}...`);
    if (repEmail) {
      const repRow = this.page.locator('tr, div[class*="card"], div[class*="row"], li').filter({ hasText: repEmail }).first();
      await expect(repRow.getByText(/pending/i).first()).toBeVisible({ timeout: 10000 });
    } else {
      await expect(this.pendingStatus).toBeVisible({ timeout: 10000 });
    }
    console.log('  ✅ Pending status confirmed!');
  }

  /**
   * Accept invitation via Yopmail:
   * - Open yopmail inbox for the invited rep email
   * - Find and click the invitation email
   * - Extract the invite URL from the email
   * - Open in a new browser context (clean, no cookies)
   * - Set password on the invite page
   *
   * Includes bot detection handling with retries and delays.
   */
  /**
   * Accept invitation via Yopmail:
   * - Open yopmail in an isolated browser context (so contractor session stays intact)
   * - Extract the invite URL from the email
   * - Open the invite URL in a clean context and set password
   * - Fill OTP if required
   */
  async acceptInvitationViaYopmail(
    repEmail: string,
    password: string,
    otp: string = '733702'
  ): Promise<Page> {
    console.log(`\n📧 Accepting invitation via Yopmail for: ${repEmail}`);
    const loginUser = repEmail.split('@')[0];

    const browser = this.page.context().browser();
    if (!browser) {
      throw new Error('Browser instance not found on page context');
    }

    // 1. Fetch invite link using isolated yopmail context
    const yopContext = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    });
    const yopPage = await yopContext.newPage();

    let inviteUrl: string | null = null;
    const maxRetries = 3;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      console.log(`  🔄 Yopmail attempt ${attempt}/${maxRetries}...`);
      try {
        if (attempt > 1) {
          await yopPage.waitForTimeout(attempt * 4000);
        }

        // Direct URL to inbox for this user
        await yopPage.goto(`https://yopmail.com/?${encodeURIComponent(loginUser)}`, {
          waitUntil: 'domcontentloaded',
          timeout: 25000,
        });
        await yopPage.waitForTimeout(3000);

        // Check for bot detection / CAPTCHA
        const isBotBlocked = await yopPage.locator('text=/captcha|blocked|unusual traffic|robot/i')
          .first().isVisible({ timeout: 2000 }).catch(() => false);

        if (isBotBlocked) {
          console.log(`  ⚠️ Bot detection on attempt ${attempt}. Waiting 8s...`);
          await yopPage.waitForTimeout(8000);
          continue;
        }

        // Check iframe ifinbox
        console.log('  📬 Checking for invitation email in inbox iframe...');
        const inboxFrame = yopPage.locator('iframe[name="ifinbox"]').contentFrame();
        const anyEmail = inboxFrame.locator('button.lm, .m, .lm_c, div.m, a.lm, .lms, .mcnt').first();
        const filteredEmail = inboxFrame.locator('button, .m, .lm_c').filter({ hasText: /info@|invitation|team|join|hpn|contractor/i }).first();
        const emailItem = (await filteredEmail.isVisible({ timeout: 4000 }).catch(() => false)) ? filteredEmail : anyEmail;

        const isEmailVisible = await emailItem.isVisible({ timeout: 12000 }).catch(() => false);
        if (!isEmailVisible) {
          // If not visible, try clicking refresh
          const refreshBtn = yopPage.locator('#refresh, button#lrefr, .fbut').first();
          if (await refreshBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
            await refreshBtn.click();
            await yopPage.waitForTimeout(3000);
          }
        }

        if (await emailItem.isVisible({ timeout: 8000 }).catch(() => false)) {
          await emailItem.click();
          await yopPage.waitForTimeout(2000);
        }

        // Extract invite link from mail frame
        const mailFrame = yopPage.locator('iframe[name="ifmail"]').contentFrame();
        const joinLink = mailFrame.getByRole('link', { name: /Join the Team|Accept|Join|Click here|Verify/i })
          .or(mailFrame.locator('a[href*="accept"], a[href*="invite"], a[href*="contractor"], a[href*="team"], a[href*="set_password"], a[href*="auth"]'))
          .first();

        if (await joinLink.isVisible({ timeout: 8000 }).catch(() => false)) {
          inviteUrl = await joinLink.getAttribute('href');
          if (inviteUrl) {
            console.log(`  🔗 Invite URL extracted: ${inviteUrl.substring(0, 80)}...`);
            break;
          }
        }
      } catch (err) {
        console.log(`  ⚠️ Attempt ${attempt} error:`, err);
      }
    }

    await yopContext.close();

    if (!inviteUrl) {
      throw new Error(`Could not extract invite URL from Yopmail for ${repEmail}`);
    }

    // 2. Open invite URL in a clean context and set password
    console.log('  🌐 Opening invite URL in a fresh browser context...');
    const inviteContext = await browser.newContext();
    const invitePage = await inviteContext.newPage();
    await invitePage.goto(inviteUrl, { waitUntil: 'domcontentloaded' });
    await invitePage.waitForTimeout(3000);
    console.log(`  📍 Invite page URL: ${invitePage.url()}`);

    // Fill password and confirm password
    console.log('  🔐 Setting password on invite page...');
    const passInputs = invitePage.locator('input[type="password"]');
    const passCount = await passInputs.count();

    if (passCount >= 2) {
      await passInputs.nth(0).fill(password);
      await passInputs.nth(1).fill(password);
    } else {
      const p1 = invitePage.locator('input[name="password"], input[placeholder*="Password"]').first();
      const p2 = invitePage.locator('input[name="confirmPassword"], input[placeholder*="Confirm"]').first();
      await p1.fill(password);
      await p2.fill(password);
    }

    // Submit password
    const submitBtn = invitePage.getByRole('button', { name: /Submit|Set Password|Confirm|Accept/i }).first();
    await submitBtn.click();
    await invitePage.waitForTimeout(3000);
    console.log('  ✅ Password set successfully!');

    return invitePage;
  }

  /**
   * Fetches the team invitation link from Guerrilla Mail API, opens it in a fresh browser context,
   * sets the rep's password, and returns the resulting Page.
   */
  async acceptInvitationViaGuerrillaMail(
    repEmail: string,
    sidToken: string,
    password: string
  ): Promise<Page> {
    console.log(`\n📧 Accepting invitation via Guerrilla Mail for: ${repEmail}`);
    const browser = this.page.context().browser();
    if (!browser) {
      throw new Error('Browser instance not found on page context');
    }

    const rawInviteUrl = await waitForVerificationLinkFromGuerrillaMail(sidToken, {
      timeoutMs: 60000,
      pollIntervalMs: 3000,
      urlPattern: /https?:\/\/[^\s"'<>]+/i,
    });

    let inviteUrl = rawInviteUrl;
    try {
      const resp = await fetch(rawInviteUrl, { redirect: 'manual' });
      const loc = resp.headers.get('location');
      if (loc) {
        inviteUrl = loc.replace(/([^:])\/\//g, '$1/');
      }
    } catch {
      // Keep rawInviteUrl if redirect resolution fails
    }
    console.log(`  🔗 Invite URL extracted: ${inviteUrl.substring(0, 80)}...`);

    const inviteContext = await browser.newContext();
    const invitePage = await inviteContext.newPage();
    await invitePage.goto(inviteUrl, { waitUntil: 'domcontentloaded' });
    await invitePage.waitForTimeout(3000);
    console.log(`  📍 Invite page URL: ${invitePage.url()}`);

    console.log('  🔐 Setting password on invite page...');
    const passInputs = invitePage.locator('input[type="password"]');
    const passCount = await passInputs.count();

    if (passCount >= 2) {
      await passInputs.nth(0).fill(password);
      await passInputs.nth(1).fill(password);
    } else {
      const p1 = invitePage.locator('input[name="password"], input[placeholder*="Password"]').first();
      const p2 = invitePage.locator('input[name="confirmPassword"], input[placeholder*="Confirm"]').first();
      await p1.fill(password);
      await p2.fill(password);
    }

    const submitBtn = invitePage.getByRole('button', { name: /Submit|Set Password|Confirm|Accept/i }).first();
    await submitBtn.click();
    await invitePage.waitForTimeout(3000);
    console.log('  ✅ Password set successfully!');

    return invitePage;
  }
}

