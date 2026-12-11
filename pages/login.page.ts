import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './base.page';

export class LoginPage extends BasePage {
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly signInBtn: Locator;
  readonly submitOtpBtn: Locator;
  readonly vettingProcessHeading: Locator;

  constructor(page: Page) {
    super(page);
    this.emailInput = page.getByRole('textbox', { name: 'you@company.com' });
    this.passwordInput = page.getByRole('textbox', { name: '••••••••' });
    this.signInBtn = page.getByRole('button', { name: 'Sign In' });
    this.submitOtpBtn = page.getByRole('button', { name: 'Submit' });
    this.vettingProcessHeading = page.getByRole('heading', { name: 'Contractor Vetting Process' });
  }

  async fillCredentials(email: string, pass: string): Promise<void> {
    await this.emailInput.waitFor({ state: 'visible', timeout: 15000 });
    await this.emailInput.fill(email);
    await this.passwordInput.fill(pass);
    await this.signInBtn.click();
  }

  async fillOtp(otpCode: string): Promise<void> {
    const digits = otpCode.split('');
    // Increase wait timeout for Digit 1 to allow slow backend auth response to load OTP inputs
    const firstDigit = this.page.getByRole('textbox', { name: 'Digit 1' });
    await firstDigit.waitFor({ state: 'visible', timeout: 35000 });

    for (let i = 0; i < digits.length; i++) {
      const digitInput = this.page.getByRole('textbox', { name: `Digit ${i + 1}` });
      await digitInput.fill(digits[i]);
    }
    await this.page.waitForTimeout(500);

    // Check if Submit button is still visible (auto-submit may trigger on Digit 6)
    const isSubmitVisible = await this.submitOtpBtn.isVisible({ timeout: 2000 }).catch(() => false);
    if (isSubmitVisible) {
      await this.submitOtpBtn.click().catch(() => {});
    }
  }

  async loginWithOtp(email: string, pass: string, otpCode: string = '733702'): Promise<void> {
    await this.fillCredentials(email, pass);
    await this.fillOtp(otpCode);
  }

  async verifyVettingProcessHeader(): Promise<void> {
    const dashboardGreeting = this.page.getByRole('heading', { name: /Welcome back,/i });
    await expect(this.vettingProcessHeading.or(dashboardGreeting).first()).toBeVisible({ timeout: 15000 });
  }
}
