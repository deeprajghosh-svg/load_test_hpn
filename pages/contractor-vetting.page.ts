import { Page } from '@playwright/test';
import { BasePage } from './base.page';
import * as path from 'path';

export interface VettingUploads {
  additionalFiles: string;
  businessRegistration: string;
  generalLiability: string;
  identityVerification: string;
  selfieVerification: string;
  tradeLicense: string;
  workersCompensation: string;
  references: string;
  professionalStandards: string;
}

export class ContractorVettingPage extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async navigateToVetting(): Promise<void> {
    const vettingLink = this.page.locator('a[href*="vetting"]').first();
    if (await vettingLink.isVisible({ timeout: 3000 }).catch(() => false)) {
      await vettingLink.click();
    } else {
      await this.page.evaluate(() => {
        window.history.pushState({}, '', '/vetting');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
    }
    await this.page.waitForTimeout(1000);
  }

  /** Upload documents strictly to sections that have their own dedicated file input */
  async completeAllSections(uploads: VettingUploads): Promise<void> {
    // Wait for vetting section headers to render (avoid matching navbar buttons prematurely)
    await this.page
      .getByText(/Business Registration|General Liability Insurance|Identity Verification/i)
      .first()
      .waitFor({ state: 'visible', timeout: 20000 });
    await this.page.waitForTimeout(1000);

    const sections: Array<[RegExp, string]> = [
      [/Additional Files/i,                      uploads.additionalFiles],
      [/Business Registration/i,                 uploads.businessRegistration],
      [/General Liability Insurance/i,           uploads.generalLiability],
      [/Identity Verification/i,                 uploads.identityVerification],
      [/Selfie Verification/i,                   uploads.selfieVerification],
      [/Trade License/i,                         uploads.tradeLicense],
      [/Workers Compensation/i,                  uploads.workersCompensation],
    ];

    for (const [nameRegex, file] of sections) {
      console.log(`\nProcessing section: "${nameRegex.source}"`);

      // Find section header button anywhere on page matching regex
      const btn = this.page.locator('button').filter({ hasText: nameRegex }).first();
      const btnExists = await btn.count() > 0 && await btn.isVisible().catch(() => false);

      if (!btnExists) {
        console.log(`  ⏭ Section button for "${nameRegex.source}" not found on page — skipping`);
        continue;
      }

      const btnText = (await btn.textContent({ timeout: 5000 }).catch(() => '')) || '';

      // Skip sections that are already submitted or verified
      if (/SUBMITTED|VERIFIED/i.test(btnText)) {
        console.log(`  ✅ Section "${nameRegex.source}" already completed (${btnText.replace(/\n/g, ' ').trim()})`);
        continue;
      }

      // Click section button to expand accordion
      await btn.click();
      await this.page.waitForTimeout(1000);

      // Card container parent
      const card = btn.locator('xpath=ancestor::div[contains(@class, "border") or contains(@class, "rounded") or contains(@class, "card") or contains(@class, "bg")][1]');
      const container = (await card.count() > 0) ? card : btn.locator('xpath=ancestor::div[1]');

      // Check for file upload input
      const fileInput = container.locator('input[type="file"]').first();
      const hasInput = await fileInput.waitFor({ state: 'attached', timeout: 3000 }).then(() => true).catch(() => false);

      if (hasInput) {
        await fileInput.setInputFiles(file);
        await this.page.waitForTimeout(2000);
        console.log(`  ✅ Uploaded "${path.basename(file)}" to section "${nameRegex.source}"`);
      }
    }
  }
}
