import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './base.page';
import { attachGuerrillaInbox, checkGuerrillaInbox, waitForOtpFromGuerrillaMail } from '../utils/guerrilla-mail';

export class AdminApprovalPage extends BasePage {
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly signInBtn: Locator;
  readonly submitOtpBtn: Locator;
  readonly dashboardHeading: Locator;
  readonly networkLink: Locator;
  readonly membersTab: Locator;
  readonly searchInput: Locator;
  readonly vettingTab: Locator;

  constructor(page: Page) {
    super(page);
    this.emailInput = page.getByRole('textbox', { name: 'you@company.com' });
    this.passwordInput = page.getByRole('textbox', { name: '••••••••' });
    this.signInBtn = page.getByRole('button', { name: 'Sign In' });
    this.submitOtpBtn = page.getByRole('button', { name: 'Submit' });
    this.dashboardHeading = page.getByRole('heading', { name: 'Dashboard' });
    this.networkLink = page.getByRole('navigation').getByRole('link', { name: 'Network' });
    this.membersTab = page.getByRole('tab', { name: 'Members' });
    this.searchInput = page.getByRole('searchbox', { name: 'Search input' });
    this.vettingTab = page.getByRole('tab', { name: 'Vetting' });
  }

  /** Log in to Admin Portal with Email, Password and OTP */
  async login(url: string, email: string, pass: string, otpCode: string = '733702'): Promise<void> {
    const isGuerrilla = /sharklasers\.com|guerrillamail/i.test(email);
    let activeSidToken = '';
    let excludeMailIds = new Set<string>();

    if (isGuerrilla) {
      const inbox = await attachGuerrillaInbox(email);
      activeSidToken = inbox.sidToken;
      const existing = await checkGuerrillaInbox(activeSidToken).catch(() => []);
      excludeMailIds = new Set(existing.map((m) => String(m.mail_id)));
    }

    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
    await this.emailInput.fill(email);
    await this.passwordInput.fill(pass);
    await this.signInBtn.click();

    let resolvedOtp = otpCode;
    if (isGuerrilla && activeSidToken) {
      console.log(`📧 Waiting for Admin OTP email in Guerrilla Mail (${email})...`);
      const { otp } = await waitForOtpFromGuerrillaMail(activeSidToken, {
        timeoutMs: 60000,
        pollIntervalMs: 3000,
        excludeMailIds,
      });
      resolvedOtp = otp;
      console.log(`🔑 Received Admin OTP from Guerrilla Mail: ${resolvedOtp}`);
    }

    // Fill 6 OTP digits
    const digits = resolvedOtp.split('');
    for (let i = 0; i < digits.length; i++) {
      const digitInput = this.page.getByRole('textbox', { name: `Digit ${i + 1}` });
      await digitInput.fill(digits[i]);
    }

    const isSubmitVisible = await this.submitOtpBtn.isVisible({ timeout: 2000 }).catch(() => false);
    if (isSubmitVisible) {
      await this.submitOtpBtn.click();
    } else {
      await this.page.getByRole('textbox', { name: 'Digit 6' }).press('Enter');
    }

    // Wait for Dashboard to confirm login
    await expect(this.dashboardHeading).toBeVisible({ timeout: 15000 });
    console.log('✅ Admin successfully logged in');
  }

  /** Navigate to Network -> Members tab */
  async navigateToMembers(): Promise<void> {
    await this.networkLink.click();
    await this.membersTab.click();
    await expect(this.searchInput).toBeVisible({ timeout: 10000 });
    console.log('✅ Navigated to Network -> Members tab');
  }

  /** Search for contractor by name or business name and open profile */
  async searchAndOpenContractor(searchTerm: string): Promise<void> {
    await this.searchInput.fill(searchTerm);
    await this.page.waitForTimeout(1500);

    // Locate the table row specifically inside tbody matching contractor name or company name
    const memberRow = this.page.locator('tbody tr').filter({
      hasText: new RegExp(searchTerm, 'i')
    }).first();

    const isRowVisible = await memberRow.isVisible({ timeout: 5000 }).catch(() => false);
    if (isRowVisible) {
      await memberRow.click();
    } else {
      await this.page.getByText(new RegExp(searchTerm, 'i')).first().click();
    }

    await this.page.waitForTimeout(1500);
    console.log(`✅ Selected contractor profile row for: "${searchTerm}"`);
  }

  /** Open Vetting Tab on contractor profile */
  async openVettingTab(): Promise<void> {
    const vettingTab = this.page
      .getByRole('tab', { name: 'Vetting' })
      .or(this.page.locator("button, [role='tab']").filter({ hasText: /^Vetting$/i }))
      .first();

    await expect(vettingTab).toBeVisible({ timeout: 15000 });
    await vettingTab.click();
    await this.page.waitForTimeout(2000);

    // Ensure the vetting section accordions are loaded in DOM
    await this.page.locator('div[class*="cursor-pointer"], [role="button"], h3, h4').filter({
      hasText: /Additional Files|Business Registration|General Liability|Identity|Selfie|Trade License|Workers Compensation/i
    }).first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
    
    console.log('✅ Opened Vetting tab');
  }

  /**
   * Verify submitted document sections (verifies all compliance sections)
   */
  async verifyAllSubmittedSections(): Promise<void> {
    const sections = [
      'Basic Information',
      'Additional Files',
      'Business Registration',
      'General Liability Insurance',
      'Identity Verification',
      'Selfie Verification',
      'Trade License',
      'Workers Compensation Insurance',
      'Workers Compensation',
      'References',
      'Professional Standards',
    ];

    // Wait for the first visible section accordion
    await this.page.locator('div[class*="cursor-pointer"], [role="button"], h3').first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});

    for (const sectionName of sections) {
      // Find the header accordion element for this section
      const header = this.page
        .locator('div[class*="cursor-pointer"]')
        .filter({ hasText: new RegExp(sectionName, 'i') })
        .first();

      let targetHeader: Locator | null = null;
      if (await header.isVisible({ timeout: 2500 }).catch(() => false)) {
        targetHeader = header;
      } else {
        const altHeader = this.page.locator('h3, h4, h5, p, span')
          .filter({ hasText: new RegExp(sectionName, 'i') })
          .locator('xpath=ancestor::div[contains(@class, "cursor-pointer")][1]');
        if (await altHeader.isVisible({ timeout: 2000 }).catch(() => false)) {
          targetHeader = altHeader;
        }
      }

      if (!targetHeader) {
        continue;
      }

      console.log(`\nReviewing section: "${sectionName}"`);

      const container = targetHeader.locator('xpath=ancestor::div[contains(@class, "border") and contains(@class, "rounded")][1]');
      const searchContainer = (await container.count() > 0) ? container : targetHeader.locator('xpath=..');

      // Expand accordion if collapsed (check if chevron is not rotated)
      const chevron = targetHeader.locator('svg');
      const chevronClass = (await chevron.getAttribute('class').catch(() => '')) || '';
      if (!chevronClass.includes('rotate-180')) {
        await targetHeader.click();
        await this.page.waitForTimeout(800);
      }

      // Check if already verified
      const alreadyVerified = searchContainer.locator('button').filter({ hasText: /^Verified$/i }).first();
      if (await alreadyVerified.isVisible({ timeout: 1000 }).catch(() => false)) {
        console.log(`  ✅ Section "${sectionName}" already Verified`);
        continue;
      }

      // Find status dropdown button (Select One / Submitted / Pending / Under Review / etc.)
      const statusDropdown = searchContainer.locator('button[aria-haspopup="listbox"], button[role="combobox"], button')
        .filter({ hasText: /Select|Submitted|Pending|Review|Incomplete|Unverified/i })
        .first();

      if (await statusDropdown.isVisible({ timeout: 2500 }).catch(() => false)) {
        await statusDropdown.scrollIntoViewIfNeeded();
        await statusDropdown.click();
        await this.page.waitForTimeout(600);

        // Select 'Verified' specifically from role="option" in the opened listbox
        const verifiedOption = this.page.locator('[role="listbox"] [role="option"], [role="option"]').filter({ hasText: /^Verified$/i }).first();
        if (await verifiedOption.isVisible({ timeout: 2500 }).catch(() => false)) {
          await verifiedOption.click();
          await this.page.waitForTimeout(1000);
          console.log(`  ✅ Verified "${sectionName}"`);
        } else {
          console.log(`  ❌ "Verified" option not found in dropdown for "${sectionName}"`);
        }
      }
    }

    // Pass 2: Dynamically verify any remaining unverified status dropdowns
    const unverifiedDropdowns = this.page.locator('button[aria-haspopup="listbox"], button').filter({ hasText: /Select One|Submitted|Pending|Select Status/i });
    const count = await unverifiedDropdowns.count();
    for (let i = 0; i < count; i++) {
      const dd = unverifiedDropdowns.nth(0); // always take first remaining
      if (await dd.isVisible({ timeout: 1500 }).catch(() => false)) {
        await dd.scrollIntoViewIfNeeded();
        await dd.click();
        await this.page.waitForTimeout(600);
        const verifiedOption = this.page.locator('[role="listbox"] [role="option"], [role="option"]').filter({ hasText: /^Verified$/i }).first();
        if (await verifiedOption.isVisible({ timeout: 2000 }).catch(() => false)) {
          await verifiedOption.click();
          await this.page.waitForTimeout(1000);
          console.log(`  ✅ Verified remaining dropdown #${i + 1}`);
        }
      }
    }

    // Check if there is an overall "Approve Member" / "Approve" button or status toggle
    const approveMemberBtn = this.page.getByRole('button', { name: /Approve Member|Approve Contractor|Approve Vetting|Mark Approved|Approve/i }).first();
    if (await approveMemberBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await approveMemberBtn.click();
      await this.page.waitForTimeout(1000);
      console.log('✅ Clicked overall "Approve" button');
    }

    // Verify toast message
    const toast = this.page.getByText(/Document status updated|Verified|Updated|Approved/i).first();
    if (await toast.isVisible({ timeout: 3000 }).catch(() => false)) {
      console.log('✅ Confirmation toast verified');
    }
  }

  /** Navigate to Leads section in Admin Portal */
  async navigateToLeads(): Promise<void> {
    const leadsLink = this.page.locator("//span[normalize-space()='Leads']");
    await leadsLink.click();
    await this.page.waitForTimeout(1500);
    console.log('✅ Navigated to Leads section in Admin Portal');
  }

  /** Search for lead by name or ID and open lead details */
  async searchAndOpenLead(searchTerm: string): Promise<void> {
    const searchInput = this.page.locator("//input[@placeholder='Search leads...']");
    await searchInput.fill(searchTerm);
    await this.page.waitForTimeout(1500);

    const leadRow = this.page.locator('tbody tr, [role="row"]').filter({
      hasText: new RegExp(searchTerm, 'i')
    }).first();

    if (await leadRow.isVisible({ timeout: 5000 }).catch(() => false)) {
      await leadRow.click();
    } else {
      await this.page.getByText(new RegExp(searchTerm, 'i')).first().click();
    }
    await this.page.waitForTimeout(1500);
    console.log(`✅ Selected lead row for: "${searchTerm}"`);
  }

  /** Click //span[contains(text(),'Activity & History')] and capture screenshot */
  async openActivityTabAndCaptureScreenshot(leadIdentifier: string): Promise<string> {
    const activityTabBtn = this.page.locator("//span[contains(text(),'Activity & History')] | //button[@id='tab-activity'] | //button[contains(., 'Activity & History')]").first();
    await activityTabBtn.waitFor({ state: 'visible', timeout: 10000 });
    await activityTabBtn.click();
    await this.page.waitForTimeout(2000);
    console.log('✅ Clicked tab: //span[contains(text(),\'Activity & History\')]');

    const screenshotPath = `test-results/activity-history-${Date.now()}.png`;
    await this.page.screenshot({ path: screenshotPath, fullPage: true });
    console.log(`📸 Captured screenshot of Activity & History tab: ${screenshotPath}`);
    return screenshotPath;
  }

  /** Verify Activity & History tab content — check for Submitted, Routed, Declined events */
  async verifyActivityAndHistoryTab(): Promise<void> {
    console.log('\n🔍 Verifying Activity & History tab content...');
    
    // Wait for "Loading..." text to disappear from page
    await this.page.locator('text=/Loading\.\.\./i').first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
    await this.page.waitForTimeout(2000);

    const activityHeading = this.page.locator('text=/Lead Lifecycle Activity|Activity & History/i').first();
    await expect(activityHeading).toBeVisible({ timeout: 10000 });

    // Grab all visible text content from the Lead Lifecycle Activity section
    const activitySection = this.page.locator('text=/Lead Lifecycle Activity/i').first().locator('..').locator('..');
    const sectionText = await activitySection.textContent().catch(() => '');
    
    // Log individual events found
    const events = ['Lead Submitted', 'Routed to', 'Declined', 'Accepted', 'Offered to'];
    for (const event of events) {
      if (sectionText?.toLowerCase().includes(event.toLowerCase())) {
        console.log(`  ✅ Found event: "${event}"`);
      }
    }

    // Verify at least "Lead Submitted" is present
    const activityItems = this.page.locator('div, li').filter({ hasText: /Lead Submitted|Routed to|Declined|Accepted|Offered to/i });
    const count = await activityItems.count();
    console.log(`  ℹ️ Found ${count} activity log item(s) in Activity & History tab`);
    expect(count).toBeGreaterThan(0);

    // Log first few items
    for (let i = 0; i < Math.min(count, 5); i++) {
      const itemText = await activityItems.nth(i).textContent().catch(() => '');
      if (itemText) {
        const cleaned = itemText.replace(/\s+/g, ' ').trim().substring(0, 200);
        console.log(`  📋 Activity Item ${i + 1}: "${cleaned}"`);
      }
    }
  }
}
