import { test, expect } from '../../fixtures/base.fixture';
import vettingData from '../../data/vetting-data.json';
import * as fs from 'fs';
import * as path from 'path';

const PINCODE = '01236';
const GROUP_NAME = 'Albany';
const DEFAULT_PASSWORD = vettingData.vettingPassword || 'Test@1234';
const DEFAULT_OTP = vettingData.otp || '733702';

test.describe('Albany Group (01236) - Step 1: Join Group', () => {

  test('TC06-A: Dynamic Multi-Contractor Join Albany, NY Group (01236)', async ({
    page,
    loginPage,
  }) => {
    const pincodeFilePath = path.resolve(process.cwd(), 'data/pincode-04097.json');
    if (!fs.existsSync(pincodeFilePath)) {
      throw new Error(`File ${pincodeFilePath} not found.`);
    }

    const pincodeData = JSON.parse(fs.readFileSync(pincodeFilePath, 'utf-8'));
    const activeAccounts = (pincodeData.registeredAccounts || []).filter(
      (a: any) => a.status === 'Active Seat' && a.email
    );

    if (activeAccounts.length === 0) {
      throw new Error(`No Active Seat accounts in pincode-04097.json`);
    }

    const pendingAccounts = activeAccounts.filter(
      (a: any) => !a.secondGroupJoined && !a.albanyGroupJoined
    );

    const selectedAccounts = pendingAccounts.length > 0 ? pendingAccounts : activeAccounts;
    test.setTimeout(Math.max(300000, selectedAccounts.length * 90000));

    console.log(`\n==================================================`);
    console.log(`📌 STEP 1: JOINING ALBANY GROUP (${PINCODE}) FOR ${selectedAccounts.length} CONTRACTOR(S)`);
    console.log(`==================================================`);

    const savePincodeData = () => {
      fs.writeFileSync(pincodeFilePath, JSON.stringify(pincodeData, null, 2), 'utf-8');
    };

    for (let i = 0; i < selectedAccounts.length; i++) {
      const contractor = selectedAccounts[i];
      console.log(`\n👤 Contractor ${i + 1}/${selectedAccounts.length}: ${contractor.fullName} (${contractor.email})`);

      contractor.secondGroupName = GROUP_NAME;
      if (contractor.secondGroupJoined || contractor.albanyGroupJoined) {
        console.log(`  ✅ Already marked as joined Albany group. Skipping.`);
        continue;
      }

      await page.context().clearCookies();
      await page.goto(vettingData.loginUrl.replace('/contractor/login', '/sign_in'), { waitUntil: 'domcontentloaded' });
      
      console.log(`  🔑 Logging in as ${contractor.email}...`);
      await loginPage.loginWithOtp(contractor.email, DEFAULT_PASSWORD, DEFAULT_OTP);
      await page.waitForURL((url) => !url.pathname.includes('sign_in') && !url.pathname.includes('login'), { timeout: 20000 });
      await page.waitForTimeout(1500);

      // Check Memberships page first
      console.log(`  📍 Navigating to /memberships page...`);
      await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/memberships', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1500);

      const isAlbanyInMemberships = await page.getByText(/Albany, NY/i).first().isVisible({ timeout: 2000 }).catch(() => false);

      if (!isAlbanyInMemberships) {
        console.log(`  ➕ Clicking '+ Join Group' button...`);
        const joinGroupBtn = page.getByRole('button', { name: /Join Group/i }).first();
        if (await joinGroupBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
          await joinGroupBtn.click();
          await page.waitForTimeout(1000);
        } else {
          await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/apply-to-join', { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(1000);
        }

        console.log(`  🔢 Entering Zip Code: ${PINCODE}`);
        const zipInput = page.locator('input[placeholder*="Zip"], input[placeholder*="digits"], input[name="zipCode"]').first();
        await zipInput.waitFor({ state: 'visible', timeout: 5000 });
        await zipInput.fill(PINCODE);
        await page.waitForTimeout(500);

        console.log(`  🔍 Clicking 'Show My Group'...`);
        const showGroupBtn = page.getByRole('button', { name: /Show My Group|Search/i }).first();
        await showGroupBtn.click();
        await page.waitForTimeout(2000);

        console.log(`  💺 Clicking 'Claim my seat within this group'...`);
        const claimSeatBtn = page.locator('button').filter({ hasText: /Claim my seat|Apply/i }).first();
        await claimSeatBtn.waitFor({ state: 'visible', timeout: 8000 });
        await claimSeatBtn.click();
        await page.waitForTimeout(2000);

        const existingCardRadio = page.locator('input[type="radio"], [role="radio"], button').filter({ hasText: /Visa|ending|Primary/i }).first();
        if (await existingCardRadio.isVisible({ timeout: 4000 }).catch(() => false)) {
          console.log(`  💳 Selecting existing payment method...`);
          await existingCardRadio.click();
          await page.waitForTimeout(1000);
        }

        const confirmPayBtn = page.getByRole('button', { name: /Add new card|Confirm|Pay/i }).first();
        if (await confirmPayBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
          console.log(`  💳 Confirming payment method...`);
          await confirmPayBtn.click();
          await page.waitForTimeout(2000);
        }

        console.log(`  ✅ Successfully joined Albany, NY group for ${contractor.fullName}`);
      } else {
        console.log(`  ✅ Already a member of Albany, NY group`);
      }

      contractor.secondGroupJoined = true;
      contractor.albanyGroupJoined = true;
      savePincodeData();
    }

    console.log(`\n==================================================`);
    console.log(`🎉 STEP 1 COMPLETE: All target contractors joined Albany, NY group!`);
    console.log(`==================================================`);
  });
});
