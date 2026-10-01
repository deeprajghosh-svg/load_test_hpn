import { test, expect, Browser, BrowserContext, Page } from '@playwright/test';
import * as path from 'path';
import { ContractorOnboardingPage } from '../../pages/contractor-onboarding.page';
import { LoginPage } from '../../pages/login.page';
import { ContractorVettingPage } from '../../pages/contractor-vetting.page';
import { AdminApprovalPage } from '../../pages/admin-approval.page';
import { ContractorSettingsPage } from '../../pages/contractor-settings.page';
import { BillingPage } from '../../pages/billing.page';
import {
  ensureGroupsInitialized,
  getRandomGroup,
  getRandomZip,
  saveActiveContractor,
  ActiveContractor
} from '../../utils/group-allocator';

const ADMIN_URL = process.env.ADMIN_URL || 'https://hpn-prod-b4fgbcexdcenheht.a03.azurefd.net';
const CONTRACTOR_URL = process.env.CONTRACTOR_URL || 'https://contractor-frontend-hughgqdbhggne4a2.a03.azurefd.net';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'hpnadmin@yopmail.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Test@1234';
const STATIC_OTP = process.env.TEST_OTP || '733702';
const CONTRACTOR_PASSWORD = process.env.TEST_PASSWORD || 'Test@1234';
const PARALLEL_COUNT = parseInt(process.env.PARALLEL_COUNT || '1', 10);

const VETTING_UPLOADS = {
  additionalFiles: path.resolve(process.cwd(), 'data/uploads/additional_files.pdf'),
  businessRegistration: path.resolve(process.cwd(), 'data/uploads/business_registration.pdf'),
  generalLiability: path.resolve(process.cwd(), 'data/uploads/general_liability_insurance.pdf'),
  identityVerification: path.resolve(process.cwd(), 'data/uploads/identity_verification.pdf'),
  selfieVerification: path.resolve(process.cwd(), 'data/uploads/selfie_verification.pdf'),
  tradeLicense: path.resolve(process.cwd(), 'data/uploads/trade_license.pdf'),
  workersCompensation: path.resolve(process.cwd(), 'data/uploads/workers_compensation.pdf'),
};

interface ActivatedContractor {
  groupId: number;
  groupName: string;
  zipCode: string;
  trade: string;
  email: string;
  fullName: string;
  companyName: string;
  context: BrowserContext;
  page: Page;
  secondaryTrade?: string;
  tertiaryTrade?: string;
}

test.describe('Final Pipeline 1: Contractor Activation & Group Setup', () => {
  test.setTimeout(480000); // 8 minutes

  test(`Activate ${PARALLEL_COUNT} contractor(s) end-to-end (Onboard -> Vetting -> Admin Approve -> Trade Settings -> $1000 Wallet)`, async ({ browser }) => {
    ensureGroupsInitialized();
    console.log(`\n===============================================================`);
    console.log(`🚀 STARTING CONTRACTOR ACTIVATION PIPELINE (Count: ${PARALLEL_COUNT})`);
    console.log(`===============================================================`);

    const usedGroupIds: number[] = [];

    // ─────────────────────────────────────────────────────────────
    // STAGE 1: ONBOARDING & VETTING DOCUMENT UPLOAD
    // ─────────────────────────────────────────────────────────────
    const onboardSingleContractor = async (index: number): Promise<ActivatedContractor> => {
      const context = await browser.newContext();
      const page = await context.newPage();
      const onboardingPage = new ContractorOnboardingPage(page);
      const loginPage = new LoginPage(page);
      const vettingPage = new ContractorVettingPage(page);

      // Pick an underpopulated group and zip
      let group = getRandomGroup(usedGroupIds);
      if (!group) group = getRandomGroup([]);
      if (!group) throw new Error('No groups found in group allocator');
      usedGroupIds.push(group.groupId);

      const zipCode = getRandomZip(group.groupId);
      const timestamp = Date.now() + index;
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);

      const names = ['Marcus Vance', 'David Sterling', 'Elena Rostova', 'Nathan Drake', 'Chloe Frazier', 'Arthur Morgan'];
      const chosenName = names[(index + randomSuffix) % names.length] + ` ${randomSuffix}`;
      const email = `contractor_${timestamp}_${randomSuffix}@yopmail.com`;

      console.log(`\n[Contractor ${index + 1}] Target: Group ${group.groupId} (${group.groupName}), ZIP: ${zipCode}`);

      // Query available trades for this ZIP
      const availableTrades = await onboardingPage.getPrimaryTradeOptions(zipCode);
      console.log(`[Contractor ${index + 1}] Available trades found: ${availableTrades.length}`);

      // Select trade that has an available seat
      let selectedTrade = '';
      let seatAvailable = false;

      for (const trade of availableTrades) {
        if (!trade || trade.includes('Select') || trade.trim().length === 0) continue;
        console.log(`[Contractor ${index + 1}] Checking availability for trade: "${trade}" in ZIP ${zipCode}`);

        await onboardingPage.navigateToOnboarding();
        const actualTrade = await onboardingPage.fillStep1Info({
          zipCode,
          primaryTrade: trade,
          fullName: chosenName,
          email,
          phone: '555' + String(randomSuffix).padStart(7, '0'),
          password: CONTRACTOR_PASSWORD,
          confirmPassword: CONTRACTOR_PASSWORD,
        });

        const hasSeat = await onboardingPage.claimSeat();
        if (hasSeat) {
          selectedTrade = actualTrade;
          seatAvailable = true;
          console.log(`  🎉 Seat claimed successfully for trade: "${selectedTrade}"!`);
          break;
        } else {
          console.log(`  ⏭ No active seat for "${actualTrade}" in ${zipCode} — waitlisted... (Not saving to JSON)`);
        }
      }

      if (!seatAvailable || !selectedTrade) {
        throw new Error(`Could not find an open seat for any trade in Group ${group.groupId} (${group.groupName}, ZIP: ${zipCode})`);
      }

      const cleanTrade = selectedTrade.replace(/[^a-zA-Z0-9 ]/g, '').trim();
      const companyName = `${cleanTrade} Experts ${randomSuffix} LLC`;
      const cleanWebsite = `https://www.${cleanTrade.toLowerCase().replace(/\s+/g, '')}${randomSuffix}.com`;

      // Fill Step 2: Company Details
      console.log(`[Contractor ${index + 1}] Filling Step 2: Company Information...`);
      await onboardingPage.fillCompanyDetails({
        companyName,
        website: cleanWebsite,
        dbaName: `${cleanTrade} Pro`,
        address: '100 Business Parkway Suite 200',
        ein: '12-3456789',
        yearsInBusiness: '5',
        employeeRange: '1-5',
      });
      await page.waitForTimeout(1500);

      // Fill Step 3: Plan Agreements
      console.log(`[Contractor ${index + 1}] Accepting Plan Agreements...`);
      await onboardingPage.selectPlanOptions();
      await page.waitForTimeout(2000);

      // Fill Step 4: Authorize.Net Payment
      console.log(`[Contractor ${index + 1}] Filling Step 4: Authorize.Net Payment...`);
      await onboardingPage.fillPaymentInfo({
        cardNumber: '4000002500003155',
        expDate: '12/28',
        cvv: '123',
        cardExpiry: '12/28',
        cardCvc: '123',
        firstName: chosenName.split(' ')[0],
        lastName: chosenName.split(' ').slice(1).join(' ') || 'Contractor',
        address: '100 Business Parkway Suite 200',
        city: group.groupName.split(',')[0].trim(),
        state: group.state || 'ME',
        zipCode,
      }, chosenName);

      // Verify onboarding success
      await onboardingPage.verifyOnboardingSuccess();
      console.log(`[Contractor ${index + 1}] ✅ Onboarding registration and payment completed!`);

      // Stage 1.2: Contractor Login & Vetting Documents Upload
      console.log(`[Contractor ${index + 1}] Logging in to upload vetting documents...`);
      await page.goto(CONTRACTOR_URL, { waitUntil: 'domcontentloaded' });
      await loginPage.loginWithOtp(email, CONTRACTOR_PASSWORD, STATIC_OTP);
      await page.waitForTimeout(3000);

      console.log(`[Contractor ${index + 1}] Navigating to /vetting...`);
      await vettingPage.navigateToVetting();
      await vettingPage.completeAllSections(VETTING_UPLOADS);
      console.log(`[Contractor ${index + 1}] ✅ Vetting documents successfully uploaded!`);

      return {
        groupId: group.groupId,
        groupName: group.groupName,
        zipCode,
        trade: selectedTrade,
        email,
        fullName: chosenName,
        companyName,
        context,
        page
      };
    };

    // Execute Onboarding & Vetting in parallel (if PARALLEL_COUNT=2)
    const onboardingPromises: Promise<ActivatedContractor>[] = [];
    for (let i = 0; i < PARALLEL_COUNT; i++) {
      onboardingPromises.push(onboardSingleContractor(i));
    }
    const activatedList = await Promise.all(onboardingPromises);
    console.log(`\n🎉 All ${activatedList.length} contractor(s) completed onboarding and vetting uploads!`);

    // ─────────────────────────────────────────────────────────────
    // STAGE 2: ADMIN APPROVAL (SINGLE ADMIN SESSION APPROVES ALL)
    // ─────────────────────────────────────────────────────────────
    console.log(`\n===============================================================`);
    console.log(`🔐 STAGE 2: SUPER ADMIN APPROVAL`);
    console.log(`===============================================================`);

    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    const adminApproval = new AdminApprovalPage(adminPage);

    await adminApproval.login(ADMIN_URL, ADMIN_EMAIL, ADMIN_PASSWORD, STATIC_OTP);
    await adminApproval.navigateToMembers();

    for (const c of activatedList) {
      console.log(`\n🔍 Admin approving contractor: "${c.companyName}" (${c.email})...`);
      await adminApproval.searchAndOpenContractor(c.companyName);
      await adminApproval.openVettingTab();
      await adminApproval.verifyAllSubmittedSections();
      console.log(`  ✅ Successfully approved: "${c.companyName}"`);
      await adminApproval.navigateToMembers();
    }
    await adminContext.close();

    // ─────────────────────────────────────────────────────────────
    // STAGE 3: CONTRACTOR SETTINGS (SECONDARY & TERTIARY TRADES) & WALLET FUNDING
    // ─────────────────────────────────────────────────────────────
    console.log(`\n===============================================================`);
    console.log(`⚙️ STAGE 3: POST-APPROVAL SETTINGS & $1000 WALLET FUNDING`);
    console.log(`===============================================================`);

    const setupContractorPostApproval = async (c: ActivatedContractor) => {
      const settingsPage = new ContractorSettingsPage(c.page);
      const billingPage = new BillingPage(c.page);

      // Refresh / navigate to Settings
      const secondaryCandidate = c.trade.includes('Electrical') ? 'Plumbing' : 'Electrical';
      const tertiaryCandidate = c.trade.includes('Painting') ? 'HVAC' : 'Painting';

      await settingsPage.updateSecondaryAndTertiaryTrades(secondaryCandidate, tertiaryCandidate);
      c.secondaryTrade = secondaryCandidate;
      c.tertiaryTrade = tertiaryCandidate;
      console.log(`  ✅ [${c.companyName}] Updated trades: Secondary="${secondaryCandidate}", Tertiary="${tertiaryCandidate}"`);

      // Fund Wallet (+$1000)
      console.log(`  💳 [${c.companyName}] Funding wallet with +$1000...`);
      await billingPage.fundWallet();
      console.log(`  ✅ [${c.companyName}] Wallet funded successfully!`);

      // Save to Group JSON
      const activeRecord: ActiveContractor = {
        email: c.email,
        fullName: c.fullName,
        trade: c.trade,
        companyName: c.companyName,
        status: 'APPROVED',
        registeredAt: new Date().toISOString().split('T')[0],
        pincode: c.zipCode,
        vettingCompleted: true,
        walletFunded: true,
        walletBalance: 1000,
        secondaryTrade: c.secondaryTrade,
        tertiaryTrade: c.tertiaryTrade
      };

      saveActiveContractor(c.groupId, activeRecord);
      console.log(`  💾 [Group ${c.groupId}] Saved active contractor "${c.email}" to group-${c.groupId}.json`);

      await c.context.close();
    };

    // Run setup in parallel for all activated contractors
    await Promise.all(activatedList.map(c => setupContractorPostApproval(c)));

    console.log(`\n===============================================================`);
    console.log(`🎉 CONTRACTOR ACTIVATION PIPELINE COMPLETED SUCCESSFULLY!`);
    console.log(`   Activated: ${activatedList.length} contractor(s) with full vetting & $1000 balance.`);
    console.log(`===============================================================`);
  });
});
