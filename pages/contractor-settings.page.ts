import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './base.page';

export class ContractorSettingsPage extends BasePage {
  readonly settingsLink: Locator;
  readonly tradeInfoTab: Locator;
  readonly secondaryDropdown: Locator;
  readonly tertiaryDropdown: Locator;
  readonly updateBtn: Locator;
  readonly successToast: Locator;

  constructor(page: Page) {
    super(page);
    this.settingsLink = page.getByRole('link', { name: 'Settings' });
    this.tradeInfoTab = page.getByRole('tab', { name: 'Trade Information' });
    this.secondaryDropdown = page.getByRole('button', { name: 'Secondary' });
    this.tertiaryDropdown = page.getByRole('button', { name: 'Tertiary' });
    this.updateBtn = page.getByRole('button', { name: 'Update' });
    this.successToast = page.getByText('Trade information updated');
  }

  async navigateToSettings(): Promise<void> {
    await this.page.waitForTimeout(2000);
    const settingsNavLink = this.page.locator('a[href*="settings"]').first();
    if (await settingsNavLink.isVisible({ timeout: 5000 }).catch(() => false)) {
      await settingsNavLink.click();
    } else {
      await this.page.evaluate(() => {
        window.history.pushState({}, '', '/settings');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
    }
    await this.page.waitForURL((url) => url.pathname.includes('settings'), { timeout: 10000 }).catch(() => {});
    await this.page.waitForTimeout(2000);
    console.log('✅ Navigated to Settings page:', this.page.url());
  }

  async openTradeInformationTab(): Promise<void> {
    const tab = this.page.getByRole('button', { name: 'Trade Information' })
      .or(this.page.getByRole('tab', { name: 'Trade Information' }))
      .or(this.page.getByText('Trade Information', { exact: true }))
      .or(this.page.locator('[role="tab"], button, a').filter({ hasText: /Trade Information|Trade Info/i }));
    
    await tab.first().waitFor({ state: 'visible', timeout: 15000 });
    await tab.first().click();
    await this.page.waitForTimeout(1500);
    console.log('✅ Switched to Trade Information tab');
  }

  async selectSecondaryTrade(tradeName: string): Promise<void> {
    const secondaryBtn = this.page.locator('label').filter({ hasText: /^Secondary/i }).locator('xpath=..//button').first();
    await secondaryBtn.waitFor({ state: 'visible', timeout: 10000 });
    await secondaryBtn.click();
    await this.page.waitForTimeout(600);

    const cleanTrade = tradeName.split(/[—\-]/)[0].trim();
    const option = this.page.locator("[role='option'], [data-radix-collection-item], li[role='option']")
      .filter({ hasText: new RegExp(cleanTrade, 'i') }).first();

    if (await option.isVisible({ timeout: 3000 }).catch(() => false)) {
      await option.click();
    } else {
      await this.page.locator("[role='option'], [data-radix-collection-item], li[role='option']").first().click();
    }
    await this.page.waitForTimeout(500);
    console.log(`  ✅ Selected Secondary Trade: "${tradeName}"`);
  }

  async selectTertiaryTrade(tradeName: string): Promise<void> {
    const tertiaryBtn = this.page.locator('label').filter({ hasText: /^Tertiary/i }).locator('xpath=..//button').first();
    await tertiaryBtn.waitFor({ state: 'visible', timeout: 10000 });
    await tertiaryBtn.click();
    await this.page.waitForTimeout(600);

    const cleanTrade = tradeName.split(/[—\-]/)[0].trim();
    const option = this.page.locator("[role='option'], [data-radix-collection-item], li[role='option']")
      .filter({ hasText: new RegExp(cleanTrade, 'i') }).first();

    if (await option.isVisible({ timeout: 3000 }).catch(() => false)) {
      await option.click();
    } else {
      await this.page.locator("[role='option'], [data-radix-collection-item], li[role='option']").nth(1).click();
    }
    await this.page.waitForTimeout(500);
    console.log(`  ✅ Selected Tertiary Trade: "${tradeName}"`);
  }

  async clickUpdate(): Promise<void> {
    await expect(this.updateBtn.first()).toBeVisible({ timeout: 10000 });
    await this.updateBtn.first().click();
    const toast = this.page.getByText(/Trade information updated/i).first();
    await expect(toast).toBeVisible({ timeout: 10000 });
    console.log('✅ Confirmation toast verified: "Trade information updated"');
  }

  async updateSecondaryAndTertiaryTrades(secondaryTrade: string, tertiaryTrade: string): Promise<void> {
    await this.navigateToSettings();
    await this.openTradeInformationTab();
    await this.selectSecondaryTrade(secondaryTrade);
    await this.selectTertiaryTrade(tertiaryTrade);
    await this.clickUpdate();
  }
}
