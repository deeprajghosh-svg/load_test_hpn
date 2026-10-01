import { Page, Locator, expect } from '@playwright/test';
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
  readonly vettingHeading: Locator;

  constructor(page: Page) {
    super(page);
    this.vettingHeading = page.getByRole('heading', { name: /Contractor Vetting Process/i });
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

  /** Resolve a relative upload path to absolute from project root */
  private resolve(relativePath: string): string {
    return path.resolve(process.cwd(), relativePath);
  }

  /** Open a vetting section by its button label text (regex) and upload a file */
  private async openSectionAndUpload(
    sectionNameRegex: RegExp,
    filePath: string
  ): Promise<void> {
    const sectionBtn = this.page.getByRole('button', { name: sectionNameRegex });
    await sectionBtn.first().waitFor({ state: 'visible', timeout: 10000 });
    await sectionBtn.first().click();

    // Wait for upload area to appear
    const uploadArea = this.page.getByText(/Click to upload or drag and/i).first();
    await uploadArea.waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});

    const fileInput = this.page.locator('input[type="file"]').first();
    await fileInput.waitFor({ state: 'attached', timeout: 8000 });
    await fileInput.setInputFiles(this.resolve(filePath));

    // Wait briefly for upload to register
    await this.page.waitForTimeout(1500);
    console.log(`  ✅ Uploaded "${path.basename(filePath)}" to "${sectionNameRegex.source}"`);
  }

  async completeAdditionalFiles(filePath: string): Promise<void> {
    await this.openSectionAndUpload(/Additional Files/i, filePath);
  }

  async completeBusinessRegistration(filePath: string): Promise<void> {
    await this.openSectionAndUpload(/Business Registration/i, filePath);
  }

  async completeGeneralLiability(filePath: string): Promise<void> {
    await this.openSectionAndUpload(/General Liability Insurance/i, filePath);
  }

  async completeIdentityVerification(filePath: string): Promise<void> {
    await this.openSectionAndUpload(/Identity Verification/i, filePath);
  }

  async completeSelfieVerification(filePath: string): Promise<void> {
    await this.openSectionAndUpload(/Selfie Verification/i, filePath);
  }

  async completeTradeLicense(filePath: string): Promise<void> {
    await this.openSectionAndUpload(/Trade License/i, filePath);
  }

  async completeWorkersCompensation(filePath: string): Promise<void> {
    await this.openSectionAndUpload(/Workers Compensation/i, filePath);
  }

  async completeReferences(filePath: string): Promise<void> {
    await this.openSectionAndUpload(/References/i, filePath);
  }

  async completeProfessionalStandards(filePath: string): Promise<void> {
    await this.openSectionAndUpload(/Professional Standards/i, filePath);
  }

  /** Upload documents strictly to sections that have their own dedicated file input */
  async completeAllSections(uploads: VettingUploads): Promise<void> {
    // Wait for page to fully render vetting section buttons
    await this.page.waitForSelector('button', { timeout: 10000 });
    await this.page.waitForTimeout(1500);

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
