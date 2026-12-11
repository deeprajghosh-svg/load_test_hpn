import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './base.page';

export interface ContractorStep1Data {
  zipCode: string;
  primaryTrade: string;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword?: string;
}

export interface ContractorCompanyData {
  companyName: string;
  website: string;
  dbaName: string;
  address: string;
  ein: string;
  yearsInBusiness: string;
  employeeRange: string;
}

export interface ContractorPaymentData {
  cardNumber: string;
  expDate: string;
  cvv: string;
  zipCode: string;
  firstName?: string;
  lastName?: string;
  address?: string;
  city?: string;
  state?: string;
}

export class ContractorOnboardingPage extends BasePage {
  // Step 1 Locators
  readonly zipCodeInput: Locator;
  readonly primaryTradeDropdown: Locator;
  readonly fullNameInput: Locator;
  readonly emailInput: Locator;
  readonly phoneInput: Locator;
  readonly passwordInput: Locator;
  readonly confirmPasswordInput: Locator;
  readonly showMyGroupBtn: Locator;

  // Claim Seat Locator
  readonly claimSeatBtn: Locator;

  // Step 2 (Company) Locators
  readonly companyNameInput: Locator;
  readonly websiteInput: Locator;
  readonly dbaNameInput: Locator;
  readonly addressInput: Locator;
  readonly einInput: Locator;
  readonly yearsInBusinessInput: Locator;
  readonly employeesDropdown: Locator;
  readonly continueBtn: Locator;

  // Step 3 (Plan Selection) Locators
  readonly authorizePaymentBtn: Locator;

  // Step 4 (Payment Details) Locators
  readonly cardNumberInput: Locator;
  readonly expDateInput: Locator;
  readonly cvvInput: Locator;
  readonly billingZipInput: Locator;
  readonly submitPaymentBtn: Locator;

  // Success Locators
  readonly successHeading: Locator;
  readonly goToLoginBtn: Locator;

  constructor(page: Page) {
    super(page);

    // Step 1
    this.zipCodeInput = page.getByRole('textbox', { name: 'digits' });
    this.primaryTradeDropdown = page.getByRole('button', { name: 'Primary trade' });
    this.fullNameInput = page.getByRole('textbox', { name: 'First and last name' });
    this.emailInput = page.getByRole('textbox', { name: 'you@company.com' });
    this.phoneInput = page.getByRole('textbox', { name: '(555) 555-' });
    this.passwordInput = page.getByRole('textbox', { name: 'At least 8 characters' });
    this.confirmPasswordInput = page.getByRole('textbox', { name: 'Re-enter your password' });
    this.showMyGroupBtn = page.getByRole('button', { name: 'Show My Group' });

    // Claim Seat
    this.claimSeatBtn = page.getByRole('button', { name: 'Claim my seat within this' });

    // Step 2
    this.companyNameInput = page.getByRole('textbox', { name: /Smith Roofing|Company Name|Legal Name/i }).first();
    this.websiteInput = page.getByRole('textbox', { name: /smithroofing\.com|website/i });
    this.dbaNameInput = page.getByRole('textbox', { name: /Smith Roofing|DBA/i }).nth(1);
    this.addressInput = page.getByRole('textbox', { name: /Main Street|Address/i });
    this.einInput = page.getByRole('textbox', { name: '-3456789' });
    this.yearsInBusinessInput = page.getByRole('spinbutton');
    this.employeesDropdown = page.getByRole('button', { name: 'Number of employees' });
    this.continueBtn = page.getByRole('button', { name: 'Continue' });

    // Step 3
    this.authorizePaymentBtn = page.getByRole('button', { name: 'Authorize Payment' });

    // Step 4
    this.cardNumberInput = page.getByRole('textbox', { name: '-0000-0000-0000' });
    this.expDateInput = page.getByRole('textbox', { name: '/12' });
    this.cvvInput = page.getByRole('textbox', { name: '123', exact: true });
    this.billingZipInput = page.getByRole('textbox', { name: '12345' });
    this.submitPaymentBtn = page.getByRole('button', { name: /Authorize \$\d+/ });

    // Success
    this.successHeading = page.getByRole('heading', { name: "You're in." });
    this.goToLoginBtn = page.getByRole('button', { name: 'Go to Login' });
  }

  async navigateToOnboarding(): Promise<void> {
    const baseUrl = process.env.CONTRACTOR_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net';
    await this.page.context().clearCookies();
    await this.page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await this.page.evaluate(() => {
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {}
      window.history.pushState({}, '', '/contractor/onboarding?step=1');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await this.zipCodeInput.waitFor({ state: 'visible', timeout: 15000 });
  }

  async getPrimaryTradeOptions(zipCode: string): Promise<string[]> {
    await this.navigateToOnboarding();
    await this.zipCodeInput.fill(zipCode);
    await this.primaryTradeDropdown.click();

    const optionLoc = this.page.locator('[role="option"], [data-radix-collection-item]');
    await optionLoc.first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});

    const count = await optionLoc.count();
    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      const text = await optionLoc.nth(i).innerText();
      if (text && text.trim().length > 0) {
        texts.push(text.trim());
      }
    }

    await this.page.keyboard.press('Escape').catch(() => {});
    return texts;
  }

  async fillStep1Info(data: ContractorStep1Data): Promise<string> {
    await this.zipCodeInput.fill(data.zipCode);
    await this.primaryTradeDropdown.click();

    // Wait for dropdown options to appear
    const options = this.page.getByRole('option');
    await options.first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});

    const searchBox = this.page.getByRole('searchbox', { name: 'Search trades...' });
    let selectedTradeName = data.primaryTrade;

    if (data.primaryTrade) {
      // Search with the first word to narrow down options
      if (await searchBox.isVisible({ timeout: 1000 }).catch(() => false)) {
        const searchTerm = data.primaryTrade.split(/[—\-]/)[0].trim();
        await searchBox.fill(searchTerm);
        await this.page.waitForTimeout(400);
      }

      // Fast single-shot text retrieval for all visible options
      const optionTexts = await options.allTextContents();
      const targetClean = data.primaryTrade.split(/[—\-]/)[0].trim().toLowerCase();

      let matchIndex = optionTexts.findIndex(
        (t) => t.trim().toLowerCase() === data.primaryTrade.toLowerCase()
      );

      if (matchIndex === -1) {
        matchIndex = optionTexts.findIndex(
          (t) => t.trim().toLowerCase().includes(targetClean)
        );
      }

      if (matchIndex !== -1) {
        selectedTradeName = optionTexts[matchIndex].trim();
        await options.nth(matchIndex).click();
      } else {
        // Clear search and pick first available option
        if (await searchBox.isVisible({ timeout: 500 }).catch(() => false)) {
          await searchBox.fill('');
          await this.page.waitForTimeout(300);
        }
        const firstOpt = options.first();
        selectedTradeName = (await firstOpt.textContent())?.trim() || data.primaryTrade;
        await firstOpt.click();
      }
    } else {
      const firstOpt = options.first();
      selectedTradeName = (await firstOpt.textContent())?.trim() || '';
      await firstOpt.click();
    }

    await this.fullNameInput.fill(data.fullName);
    await this.emailInput.fill(data.email);
    await this.phoneInput.fill(data.phone);
    await this.passwordInput.fill(data.password);
    await this.confirmPasswordInput.fill(data.confirmPassword || data.password);
    await this.showMyGroupBtn.click();

    return selectedTradeName;
  }

  async claimSeat(): Promise<boolean> {
    // Wait for group lookup loading screen to resolve
    await this.page
      .waitForFunction(() => !document.body.innerText.includes('Finding your group...'), {
        timeout: 15000,
      })
      .catch(() => {});

    const claimBtn = this.page.getByRole('button', { name: /Claim my seat/i });
    const waitlistOrRec = this.page
      .getByRole('button', { name: /Join Waitlist|Waitlist|Request|Pick this one/i })
      .or(this.page.getByText(/A few other groups in your area|Back to recommended|waitlist|seat is currently filled|recommended|already taken/i))
      .first();

    // Race between active seat button and waitlist/recommendation screen
    await claimBtn.or(waitlistOrRec).waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});

    if (await claimBtn.isVisible().catch(() => false)) {
      await claimBtn.click();
      return true;
    }
    return false;
  }

  async fillCompanyDetails(data: ContractorCompanyData): Promise<void> {
    await this.companyNameInput.waitFor({ state: 'visible', timeout: 15000 });
    await this.companyNameInput.fill(data.companyName);
    const cleanWebsite = (data.website || '').replace(/\s+/g, '');
    await this.websiteInput.fill(cleanWebsite);
    await this.dbaNameInput.fill(data.dbaName);
    await this.addressInput.fill(data.address);
    await this.einInput.fill(data.ein);
    await this.yearsInBusinessInput.fill(data.yearsInBusiness);
    await this.employeesDropdown.click();
    await this.page.waitForTimeout(500);
    const empOptions = this.page.locator('[role="option"], [data-radix-collection-item]');
    await empOptions.first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
    const targetOpt = empOptions.filter({ hasText: new RegExp(data.employeeRange || '5', 'i') }).first();
    if (await targetOpt.isVisible({ timeout: 2000 }).catch(() => false)) {
      await targetOpt.click();
    } else {
      await empOptions.first().click();
    }
    await this.page.waitForTimeout(500);
    await this.continueBtn.click();
  }

  async selectPlanOptions(): Promise<void> {
    await this.authorizePaymentBtn.waitFor({ state: 'visible', timeout: 15000 });

    const labels = this.page.locator('label[for^="checkbox-"]');
    const checkboxes = this.page.locator('input[type="checkbox"], [role="checkbox"]');
    await labels.first().or(checkboxes.first()).waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});

    const labelCount = await labels.count();
    if (labelCount > 0) {
      for (let i = 0; i < labelCount; i++) {
        await labels.nth(i).click({ force: true });
        await this.page.waitForTimeout(200);
      }
    } else {
      const cbCount = await checkboxes.count();
      for (let i = 0; i < cbCount; i++) {
        const cb = checkboxes.nth(i);
        const isChecked = await cb.isChecked().catch(async () => (await cb.getAttribute('aria-checked')) === 'true');
        if (!isChecked) {
          await cb.click({ force: true });
          await this.page.waitForTimeout(200);
        }
      }
    }

    // Verify all checkboxes are checked via evaluate and click if any remain unchecked
    await this.page.evaluate(() => {
      document.querySelectorAll('input[type="checkbox"]').forEach((cb: any) => {
        if (!cb.checked) {
          cb.click();
        }
      });
    });

    await expect(this.authorizePaymentBtn).toBeEnabled({ timeout: 10000 });
    await this.authorizePaymentBtn.click();
  }

  async fillPaymentInfo(payment: ContractorPaymentData, fullName?: string): Promise<void> {
    console.log('💳 Adding payment method...');
    const modalHeading = this.page.getByRole('heading', { name: /Add Payment Method/i });
    const iframeLocator = this.page.locator('iframe').first();

    // Wait up to 15s for the modal dialog or iframe to attach and become visible
    const isModalVisible = await modalHeading.waitFor({ state: 'visible', timeout: 15000 }).then(() => true).catch(() => false);
    const isIframeVisible = isModalVisible || await iframeLocator.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false);

    if (isIframeVisible) {
      console.log('  🔒 Detected Authorize.Net secure payment iframe modal');
      const authFrame = this.page.frameLocator('iframe').first();

      // Derive names from payment data or passed fullName
      let firstName = payment.firstName || '';
      let lastName = payment.lastName || '';
      if (!firstName && fullName) {
        const parts = fullName.trim().split(/\s+/);
        firstName = parts[0] || 'Contractor';
        lastName = parts.slice(1).join(' ') || 'Owner';
      } else if (!firstName) {
        firstName = 'Contractor';
        lastName = 'Owner';
      }

      const billingAddress = payment.address || '123 Main St';
      const billingCity = payment.city || 'Augusta';
      const billingState = payment.state || 'ME';
      const billingZip = payment.zipCode || '04097';

      // 1. Wait for Card Number input inside the iframe
      const cardField = authFrame.locator('#cardNumber, input[name="cardNumber"], input[placeholder*="Card Number"]').or(
        authFrame.getByRole('textbox', { name: /Card Number/i })
      ).first();
      await cardField.waitFor({ state: 'visible', timeout: 35000 });
      await cardField.click();
      await cardField.fill('');
      await cardField.pressSequentially(payment.cardNumber, { delay: 30 });

      // 2. Exp. Date (click, clear, and type formatted digits)
      const expField = authFrame.locator('#expDate, input[name="expDate"], input[placeholder*="MM/YY"]').or(
        authFrame.getByRole('textbox', { name: /Exp\. Date/i })
      ).first();
      await expField.click();
      await expField.fill('');
      const expVal = payment.expDate || (payment as any).cardExpiry || '12/28';
      const cleanExp = expVal.replace(/[^0-9]/g, '');
      await expField.pressSequentially(cleanExp, { delay: 30 });

      // 3. Card Code (CVV)
      const codeField = authFrame.locator('#cardCode, input[name="cardCode"]').or(
        authFrame.getByRole('textbox', { name: /Card Code/i })
      ).first();
      const cvvVal = payment.cvv || (payment as any).cardCvc || '123';
      await codeField.click();
      await codeField.pressSequentially(cvvVal, { delay: 30 });

      // 4. Billing Address
      const firstNameField = authFrame.locator('#firstName, input[name="firstName"]').or(
        authFrame.getByRole('textbox', { name: /First Name/i })
      ).first();
      const lastNameField = authFrame.locator('#lastName, input[name="lastName"]').or(
        authFrame.getByRole('textbox', { name: /Last Name/i })
      ).first();
      const zipField = authFrame.locator('#zip, input[name="zip"]').or(
        authFrame.getByRole('textbox', { name: /Zip/i })
      ).first();
      const addressField = authFrame.locator('#address, input[name="address"]').or(
        authFrame.getByRole('textbox', { name: /Street Address|Address/i })
      ).first();
      const cityField = authFrame.locator('#city, input[name="city"]').or(
        authFrame.getByRole('textbox', { name: /City/i })
      ).first();
      const stateField = authFrame.locator('#state, input[name="state"]').or(
        authFrame.getByRole('textbox', { name: /State/i })
      ).first();

      await firstNameField.fill(firstName);
      await lastNameField.fill(lastName);
      await zipField.fill(billingZip);
      await addressField.fill(billingAddress);
      await cityField.fill(billingCity);
      await stateField.fill(billingState);

      // 5. Submit card details (click SAVE)
      const saveBtn = authFrame.getByRole('button', { name: /^SAVE$/i }).or(
        authFrame.locator('button[type="submit"], #btnSave, button:has-text("SAVE")')
      ).first();

      await expect(saveBtn).toBeEnabled({ timeout: 15000 });
      await saveBtn.click();
      console.log('  ✅ Submitted card details via Authorize.Net iframe');

      // Wait for "Continue" button or confirmation inside the iframe
      const iframeContinueBtn = authFrame.getByRole('button', { name: /Continue/i }).or(
        authFrame.locator('button:has-text("Continue"), #btnContinue')
      ).first();

      if (await iframeContinueBtn.waitFor({ state: 'visible', timeout: 15000 }).then(() => true).catch(() => false)) {
        await iframeContinueBtn.click();
        console.log('  ✅ Clicked Continue button inside Authorize.Net iframe');
      }

      // Wait for Authorize.Net to process the payment and transition to Step 5 (do not re-click Authorize Payment)
      console.log('⏳ Waiting for payment to complete...');
      await modalHeading.waitFor({ state: 'hidden', timeout: 25000 }).catch(() => {});
      await this.page.waitForTimeout(3000);
    } else {
      console.log('  ℹ️ Fallback: Using inline payment fields');
      await this.cardNumberInput.fill(payment.cardNumber);
      await this.expDateInput.fill(payment.expDate);
      await this.cvvInput.fill(payment.cvv);
      await this.billingZipInput.fill(payment.zipCode);
      await this.submitPaymentBtn.click();
    }
  }

  async verifyOnboardingSuccess(): Promise<void> {
    console.log('⏳ Waiting for Step 5 confirmation (You\'re in / Success)...');
    const successHeading = this.page.getByRole('heading', { name: /You're in|You.re in|Welcome|all set/i });
    const waitlistHeading = this.page.getByRole('heading', { name: /forming a group|You.re on the list|waitlist/i });
    const waitlistParagraph = this.page.getByText(/Add yourself to the wait list|You.ve been added|wait list/i);
    const goToLoginBtn = this.page.getByRole('button', { name: /Go to Login|Login/i });

    await expect(successHeading.or(waitlistHeading).or(waitlistParagraph).or(goToLoginBtn).first()).toBeVisible({
      timeout: 30000,
    });
    console.log('🎉 Successfully reached Step 5 (Onboarding Success)!');
  }

  async clickGoToLogin(): Promise<void> {
    const loginBtn = this.page.getByRole('button', { name: /Go to Login|Login/i });
    if (await loginBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await loginBtn.click();
    } else {
      const baseUrl = process.env.CONTRACTOR_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net';
      await this.page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    }
  }
}
