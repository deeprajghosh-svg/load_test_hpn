import { test, expect } from '../../fixtures/base.fixture';
import vettingData from '../../data/vetting-data.json';
import * as fs from 'fs';
import * as path from 'path';

const BASE_URL = 'https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net';
const DEFAULT_PASSWORD = vettingData.vettingPassword || 'Test@1234';
const DEFAULT_OTP = vettingData.otp || '733702';

/**
 * Resolves the contractor/manager email to invite reps for:
 * 1. CLI/Env variable: CONTRACTOR_EMAIL or MANAGER_EMAIL
 * 2. Active contractor account from data/trades.json
 * 3. Default fallback email
 */
function getTargetContractorEmail(): { email: string; fullName?: string; seatName?: string } {
  const envEmail = process.env.CONTRACTOR_EMAIL || process.env.MANAGER_EMAIL;
  if (envEmail) {
    return { email: envEmail.trim() };
  }

  // Fallback to data/trades.json if available
  try {
    const tradesPath = path.resolve(process.cwd(), 'data/trades.json');
    if (fs.existsSync(tradesPath)) {
      const tradesData = JSON.parse(fs.readFileSync(tradesPath, 'utf8'));
      const activeAccount = (tradesData.registeredAccounts || [])
        .filter((a: any) => a.status === 'Active Seat' || a.vettingCompleted)
        .pop();
      if (activeAccount?.email) {
        return {
          email: activeAccount.email,
          fullName: activeAccount.fullName,
          seatName: activeAccount.pincode ? `Seat (${activeAccount.pincode})` : undefined,
        };
      }
    }
  } catch (err) {
    // Ignore and fallback
  }

  return { email: 't6928@yopmail.com' };
}

test.describe('Team - Invite Rep & Accept Invitation', () => {

  test('TC-TEAM-01: Invite 1 Rep for Contractor and Accept Invitation via Yopmail', async ({
    page,
    loginPage,
    teamPage,
  }) => {
    test.setTimeout(180000); // 3 min timeout for full flow

    const targetContractor = getTargetContractorEmail();
    const MANAGER_EMAIL = targetContractor.email;

    // Dynamic unique rep details for this run
    const uniqueId = Date.now().toString().slice(-5);
    const exchange = Math.floor(200 + Math.random() * 799);
    const subscriber = Math.floor(1000 + Math.random() * 9000);
    const REP_DETAILS = {
      seatName: process.env.SEAT_NAME || targetContractor.seatName || 'Westchester',
      fullName: `Rep Member ${uniqueId}`,
      email: `rep${uniqueId}@yopmail.com`,
      phone: `825${exchange}${subscriber}`,
    };

    // ===== STEP 1: Login as Manager =====
    console.log('\n==================================================');
    console.log(`📌 STEP 1: Logging in as Contractor: ${MANAGER_EMAIL}`);
    console.log('==================================================');

    await page.goto(`${BASE_URL}/sign_in`, { waitUntil: 'domcontentloaded' });
    await loginPage.loginWithOtp(MANAGER_EMAIL, DEFAULT_PASSWORD, DEFAULT_OTP);
    await page.waitForURL((url) => !url.pathname.includes('sign_in'), { timeout: 20000 });
    await page.waitForTimeout(1500);
    console.log(`✅ Contractor logged in successfully (${MANAGER_EMAIL})`);

    // ===== STEP 2: Navigate to Team & Invite 1 Rep =====
    console.log('\n==================================================');
    console.log(`📌 STEP 2: Inviting 1 Rep (${REP_DETAILS.fullName}) on Team page...`);
    console.log('==================================================');

    await teamPage.navigateToTeam();
    await teamPage.fillAndSendInvitation(REP_DETAILS);
    await teamPage.verifyPendingStatus();
    console.log(`✅ 1 Rep Invitation sent to ${REP_DETAILS.fullName} (${REP_DETAILS.email})`);

    // ===== STEP 3: Accept Invitation via Yopmail =====
    console.log('\n==================================================');
    console.log('📌 STEP 3: Accepting invitation via Yopmail...');
    console.log('==================================================');

    const popupPage = await teamPage.acceptInvitationViaYopmail(
      REP_DETAILS.email,
      DEFAULT_PASSWORD,
      DEFAULT_OTP
    );

    // After password setup, the rep may need to login with OTP
    // Check if we landed on OTP page or dashboard
    await popupPage.waitForTimeout(2000);
    const currentUrl = popupPage.url();

    if (currentUrl.includes('otp') || currentUrl.includes('sign_in')) {
      console.log('  🔑 OTP/Login page detected after invitation acceptance...');

      // If redirected to sign_in, fill credentials first
      if (currentUrl.includes('sign_in')) {
        const emailInput = popupPage.getByRole('textbox', { name: 'you@company.com' });
        if (await emailInput.isVisible({ timeout: 3000 }).catch(() => false)) {
          await emailInput.fill(REP_DETAILS.email);
          await popupPage.getByRole('textbox', { name: '••••••••' }).fill(DEFAULT_PASSWORD);
          await popupPage.getByRole('button', { name: 'Sign In' }).click();
          await popupPage.waitForTimeout(2000);
        }
      }

      // Fill OTP (static: 733702)
      const digit1 = popupPage.getByRole('textbox', { name: 'Digit 1' });
      if (await digit1.isVisible({ timeout: 5000 }).catch(() => false)) {
        console.log('  🔢 Filling static OTP: 733702');
        for (let i = 0; i < DEFAULT_OTP.length; i++) {
          await popupPage.getByRole('textbox', { name: `Digit ${i + 1}` }).fill(DEFAULT_OTP[i]);
        }
        await popupPage.waitForTimeout(500);

        const submitBtn = popupPage.getByRole('button', { name: 'Submit' });
        if (await submitBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
          await submitBtn.click();
        }
        await popupPage.waitForTimeout(3000);
      }
    }

    console.log(`  🏁 Final URL: ${popupPage.url()}`);
    console.log('\n==================================================');
    console.log('🎉 COMPLETE: Rep invited and invitation accepted!');
    console.log('==================================================');
  });
});
