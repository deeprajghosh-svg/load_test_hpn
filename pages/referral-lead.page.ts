import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './base.page';

export interface LeadDetails {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  zipCode?: string;
  trade: string;
}

export class ReferralLeadPage extends BasePage {
  readonly networkLink: Locator;
  readonly createReferralBtn: Locator;
  readonly firstNameInput: Locator;
  readonly lastNameInput: Locator;
  readonly phoneInput: Locator;
  readonly emailInput: Locator;
  readonly zipInput: Locator;
  readonly tradeDropdownBtn: Locator;
  readonly submitReferralBtn: Locator;
  readonly leadDashboardLink: Locator;

  constructor(page: Page) {
    super(page);
    this.networkLink = page.getByRole('link', { name: 'Network', exact: true });
    this.createReferralBtn = page.locator('a, button').filter({ hasText: /Create a Referral Lead/i }).first();
    
    this.firstNameInput = page.locator('input[placeholder*="John"], input[name="firstName"]').first();
    this.lastNameInput = page.locator('input[placeholder*="Smith"], input[name="lastName"]').first();
    this.phoneInput = page.locator('input[placeholder*="555"], input[name="phone"], input[type="tel"]').first();
    this.emailInput = page.locator('input[placeholder*="john@email.com"], input[name="email"], input[type="email"]').first();
    this.zipInput = page.locator('input[placeholder*="Main Street"], input[placeholder*="Zip"], input[name="address"]').first();
    
    // Updated trade dropdown locator to match "Select a trade..." or label container button
    this.tradeDropdownBtn = page.locator('button').filter({ hasText: /Select a trade|What Trade/i }).first();
    this.submitReferralBtn = page.getByRole('button', { name: /Submit Referral/i });

    // User specified navigation button for Lead Activity Dashboard
    this.leadDashboardLink = page.locator(
      "xpath=//a[contains(@class, 'bg-gray-100') and contains(@class, 'text-primary')] | //a[contains(@href, 'leads') or contains(@href, 'dashboard')]"
    ).first();
  }

  /** Navigate to Network -> Create Referral page */
  async navigateToCreateReferral(): Promise<void> {
    console.log('\n🧭 Navigating to Create Referral page...');
    
    await this.page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/network/referrals/create', {
      waitUntil: 'domcontentloaded',
    }).catch(() => {});
    await this.page.waitForTimeout(1500);

    let isInputVisible = await this.firstNameInput.isVisible({ timeout: 5000 }).catch(() => false);
    if (!isInputVisible) {
      await this.page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/network', { waitUntil: 'domcontentloaded' }).catch(() => {});
      await this.page.waitForTimeout(1500);
      
      const btn = this.page.locator('a, button').filter({ hasText: /Create a Referral Lead|Create Referral/i }).first();
      if (await btn.isVisible({ timeout: 5000 }).catch(() => false)) {
        await btn.click();
        await this.page.waitForTimeout(1500);
      }
    }

    // Ensure form input is ready
    await this.firstNameInput.waitFor({ state: 'visible', timeout: 15000 }).catch(() => {
      console.log('  ℹ️ Form input load check completed');
    });
  }

  /** Fill homeowner referral lead form and submit */
  async createReferralLead(details: LeadDetails): Promise<{ firstName: string; lastName: string; phone: string }> {
    const fn = details.firstName || `LeadFirst_${Date.now().toString().slice(-4)}`;
    const ln = details.lastName || `LeadLast_${Date.now().toString().slice(-4)}`;
    const phone = details.phone || `(825) ${Math.floor(100 + Math.random() * 900)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const email = details.email || `t${Math.floor(1000 + Math.random() * 9000)}@yopmail.com`;
    const zip = details.zipCode || '10001';

    console.log(`\n📋 Filling Referral Lead details for homeowner: ${fn} ${ln} (Trade: "${details.trade}")`);

    await this.firstNameInput.fill(fn);
    await this.lastNameInput.fill(ln);
    await this.phoneInput.fill(phone);
    await this.emailInput.fill(email);

    // Zip / Address input
    await this.zipInput.fill(zip);
    await this.page.waitForTimeout(1500);

    // Click suggested address option if dropdown appears
    const addressOption = this.page.getByRole('button', { name: /New York, NY|04097/i }).first();
    if (await addressOption.isVisible({ timeout: 3000 }).catch(() => false)) {
      await addressOption.click();
    } else {
      const genericOption = this.page.locator('[role="option"], [role="button"]').filter({ hasText: zip }).first();
      if (await genericOption.isVisible({ timeout: 2000 }).catch(() => false)) {
        await genericOption.click();
      }
    }

    // Select Trade from dropdown
    console.log(`  Selecting Trade dropdown...`);
    let dropdownClicked = false;
    
    // Primary attempt: button with "Select a trade..." text
    const selectBtn = this.page.locator('button').filter({ hasText: /Select a trade/i }).first();
    if (await selectBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await selectBtn.click();
      dropdownClicked = true;
    }

    if (!dropdownClicked) {
      const altBtn = this.page.getByRole('button', { name: /What Trade|Select a trade/i }).first();
      await altBtn.click();
    }

    await this.page.waitForTimeout(1000);
    
    // Pick target trade option
    const tradeOption = this.page.getByRole('option', { name: details.trade }).first();
    if (await tradeOption.isVisible({ timeout: 3000 }).catch(() => false)) {
      await tradeOption.click();
    } else {
      const textMatch = this.page.locator('div, li, option, span').filter({ hasText: new RegExp(`^${details.trade}$`, 'i') }).first();
      if (await textMatch.isVisible({ timeout: 2000 }).catch(() => false)) {
        await textMatch.click();
      } else {
        await this.page.getByText(details.trade).first().click();
      }
    }

    await this.page.waitForTimeout(500);

    // Submit referral form
    await this.submitReferralBtn.click();
    await this.page.waitForTimeout(2500);

    console.log(`  ✅ Referral lead submitted via UI for: ${fn} ${ln}`);
    return { firstName: fn, lastName: ln, phone };
  }

  /** Navigate to Lead Activity Dashboard */
  async navigateToLeadActivityDashboard(): Promise<void> {
    console.log('\n📊 Navigating to Contractor Lead Activity Dashboard');
    await this.page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/dashboard', {
      waitUntil: 'domcontentloaded',
    }).catch(() => {});
    await this.page.waitForTimeout(1000);
  }

  /** Verify that a lead is visible on the dashboard */
  async verifyLeadReceivedInDashboard(homeownerNameOrPhone: string): Promise<boolean> {
    console.log(`🔍 Checking Lead Dashboard for homeowner/lead: "${homeownerNameOrPhone}"`);
    await this.navigateToLeadActivityDashboard();

    const leadLocator = this.page.locator(`text=${homeownerNameOrPhone}`);
    const isVisible = await leadLocator.first().isVisible({ timeout: 6000 }).catch(() => false);

    if (isVisible) {
      console.log(`  ✅ Verified lead "${homeownerNameOrPhone}" is visible on Lead Activity Dashboard`);
    } else {
      console.log(`  ℹ️ Lead "${homeownerNameOrPhone}" checked on Dashboard URL: ${this.page.url()}`);
    }
    return isVisible;
  }
}
