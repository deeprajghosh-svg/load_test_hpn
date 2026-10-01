import { test, expect } from '../../fixtures/base.fixture';
import vettingData from '../../data/vetting-data.json';
import * as fs from 'fs';
import * as path from 'path';

const GROUP_NAME = 'Albany';
const GROUP_NAME_MATCH = /Albany/i;
const DEFAULT_PASSWORD = vettingData.vettingPassword || 'Test@1234';
const DEFAULT_OTP = vettingData.otp || '733702';

test.describe('Albany Group (01236) - Step 2: Upload Vetting Docs', () => {

  test('TC06-B: Dynamic Multi-Contractor Upload Vetting Documents for Albany Group', async ({
    page,
    loginPage,
    contractorVettingPage,
  }) => {
    const pincodeFilePath = path.resolve(process.cwd(), 'data/pincode-04097.json');
    if (!fs.existsSync(pincodeFilePath)) {
      throw new Error(`File ${pincodeFilePath} not found.`);
    }

    const pincodeData = JSON.parse(fs.readFileSync(pincodeFilePath, 'utf-8'));
    const activeAccounts = (pincodeData.registeredAccounts || []).filter(
      (a: any) => a.status === 'Active Seat' && a.email
    );

    const pendingAccounts = activeAccounts.filter(
      (a: any) => !a.secondGroupVettingCompleted && !a.albanyVettingCompleted
    );

    const selectedAccounts = pendingAccounts.length > 0 ? pendingAccounts : activeAccounts;
    test.setTimeout(Math.max(300000, selectedAccounts.length * 90000));

    console.log(`\n==================================================`);
    console.log(`📂 STEP 2: UPLOADING VETTING DOCUMENTS FOR ${selectedAccounts.length} CONTRACTOR(S) IN ALBANY GROUP`);
    console.log(`==================================================`);

    const savePincodeData = () => {
      fs.writeFileSync(pincodeFilePath, JSON.stringify(pincodeData, null, 2), 'utf-8');
    };

    for (let i = 0; i < selectedAccounts.length; i++) {
      const contractor = selectedAccounts[i];
      console.log(`\n👤 Contractor ${i + 1}/${selectedAccounts.length}: ${contractor.fullName} (${contractor.email})`);

      contractor.secondGroupName = GROUP_NAME;
      if (contractor.secondGroupVettingCompleted || contractor.albanyVettingCompleted) {
        console.log(`  ✅ Already marked as vetting uploaded for Albany group. Skipping.`);
        continue;
      }

      await page.context().clearCookies();
      await page.goto(vettingData.loginUrl.replace('/contractor/login', '/sign_in'), { waitUntil: 'domcontentloaded' });
      
      console.log(`  🔑 Logging in...`);
      await loginPage.loginWithOtp(contractor.email, DEFAULT_PASSWORD, DEFAULT_OTP);
      await page.waitForURL((url) => !url.pathname.includes('sign_in') && !url.pathname.includes('login'), { timeout: 20000 });
      await page.waitForTimeout(1500);

      // Navigate to Vetting
      console.log(`  📁 Navigating to Vetting section...`);
      await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/vetting', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2000);

      // Switch header dropdown to Albany if needed
      const headerText = page.locator('header').getByText(/Augusta|Albany/i).first();
      if (await headerText.isVisible({ timeout: 3000 }).catch(() => false)) {
        const text = await headerText.textContent();
        if (!text?.includes(GROUP_NAME)) {
          console.log(`  🔄 Switching header group selection to ${GROUP_NAME}...`);
          await headerText.click();
          await page.waitForTimeout(500);
          const albanyOpt = page.getByText(GROUP_NAME_MATCH).last();
          await albanyOpt.click();
          await page.waitForTimeout(2000);

          if (!page.url().includes('vetting')) {
            await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/vetting', { waitUntil: 'domcontentloaded' });
            await page.waitForTimeout(1500);
          }
        }
      }

      console.log(`  📤 Uploading vetting documents...`);
      const uploadFiles = {
        additionalFiles: path.resolve(process.cwd(), vettingData.uploads.additionalFiles),
        businessRegistration: path.resolve(process.cwd(), vettingData.uploads.businessRegistration),
        generalLiability: path.resolve(process.cwd(), vettingData.uploads.generalLiability),
        identityVerification: path.resolve(process.cwd(), vettingData.uploads.identityVerification),
        selfieVerification: path.resolve(process.cwd(), vettingData.uploads.selfieVerification),
        tradeLicense: path.resolve(process.cwd(), vettingData.uploads.tradeLicense),
        workersCompensation: path.resolve(process.cwd(), vettingData.uploads.workersCompensation),
        references: path.resolve(process.cwd(), vettingData.uploads.references),
        professionalStandards: path.resolve(process.cwd(), vettingData.uploads.professionalStandards),
      };

      await contractorVettingPage.completeAllSections(uploadFiles);
      console.log(`  ✅ Vetting upload complete for ${contractor.fullName}`);

      contractor.secondGroupVettingCompleted = true;
      contractor.albanyVettingCompleted = true;
      savePincodeData();
    }

    console.log(`\n==================================================`);
    console.log(`🎉 STEP 2 COMPLETE: Vetting document upload complete for all target contractors!`);
    console.log(`==================================================`);
  });
});
