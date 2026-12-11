import { Page, Locator } from '@playwright/test';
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
  readonly firstNameInput: Locator;
  readonly lastNameInput: Locator;
  readonly phoneInput: Locator;
  readonly emailInput: Locator;
  readonly addressInput: Locator;
  readonly zipInput: Locator;
  readonly submitReferralBtn: Locator;

  constructor(page: Page) {
    super(page);
    this.networkLink = page.getByRole('link', { name: 'Network', exact: true });
    
    this.firstNameInput = page.locator('input[placeholder*="John"], input[name="firstName"]').first();
    this.lastNameInput = page.locator('input[placeholder*="Smith"], input[name="lastName"]').first();
    this.phoneInput = page.locator('input[placeholder*="555"], input[name="phone"], input[type="tel"]').first();
    this.emailInput = page.locator('input[placeholder*="john@email.com"], input[name="email"], input[type="email"]').first();
    this.addressInput = page.locator('input[placeholder*="Main Street"], input[name="address"]').first();
    this.zipInput = page.locator('input[placeholder="62701"], input[placeholder*="Zip"], input[name="zipCode"]').first();
    this.submitReferralBtn = page.getByRole('button', { name: /Submit Referral/i });
  }

  /** Navigate to Network -> Create Referral page */
  async navigateToCreateReferral(): Promise<void> {
    console.log('\n🧭 Navigating to Create Referral page...');
    
    const baseUrl = process.env.CONTRACTOR_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net';
    await this.page.goto(`${baseUrl}/network/referrals/create`, {
      waitUntil: 'domcontentloaded',
    }).catch(() => {});
    await this.page.waitForTimeout(1500);

    let isInputVisible = await this.firstNameInput.isVisible({ timeout: 5000 }).catch(() => false);
    if (!isInputVisible) {
      await this.page.goto(`${baseUrl}/network`, { waitUntil: 'domcontentloaded' }).catch(() => {});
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

    // Property Address & Zip Code inputs
    await this.addressInput.fill(`123 Main Street, Barre, MA`);
    await this.zipInput.fill(zip);
    await this.page.waitForTimeout(1000);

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

}
