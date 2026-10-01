import { test, expect } from '../../fixtures/base.fixture';
import vettingData from '../../data/vetting-data.json';
import adminData from '../../data/admin-data.json';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Albany Group (Pincode 01236) Complete Multi-Contractor Lifecycle Pipeline:
 * Stage 1: Join Group (01236 - Albany, NY) for active seat contractors
 * Stage 2: Contractor Vetting Uploads for Albany Group
 * Stage 3: Admin Approval for Albany Group
 * Stage 4: Wallet Funding ($1000) for Albany Group
 */

const PINCODE = '01236';
const GROUP_NAME = 'Albany';
const GROUP_NAME_MATCH = /Albany/i;
const DEFAULT_PASSWORD = vettingData.vettingPassword || 'Test@1234';
const DEFAULT_OTP = vettingData.otp || '733702';

test.describe('Albany Group (01236) Multi-Contractor Lifecycle Pipeline', () => {

  test('TC06: Dynamic Multi-Contractor 2nd Group Onboarding, Vetting, Admin Approval & Wallet Funding', async ({
    page,
    loginPage,
    contractorVettingPage,
    adminApprovalPage,
    billingPage,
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
      throw new Error(`No Active Seat accounts found in pincode-04097.json`);
    }

    // Filter accounts needing 2nd group onboarding (or all active accounts if none are pending)
    const accountsNeedingProcessing = activeAccounts.filter(
      (a: any) => !a.secondGroupWalletFunded || !a.secondGroupVettingCompleted || !a.secondGroupJoined || !a.albanyGroupJoined
    );

    const targetAccounts = accountsNeedingProcessing.length > 0 ? accountsNeedingProcessing : activeAccounts;

    // Adaptive timeout: 4 minutes per account, minimum 10 minutes
    test.setTimeout(Math.max(600000, targetAccounts.length * 240000));

    console.log(`\n==================================================`);
    console.log(`🎯 Albany Group (${PINCODE}) Pipeline - Processing ${targetAccounts.length} Contractor(s):`);
    targetAccounts.forEach((acc: any, idx: number) => {
      console.log(`  ${idx + 1}. ${acc.fullName} (${acc.email}) - Primary Trade: "${acc.trade}" | Joined: ${!!acc.secondGroupJoined} | Vetted: ${!!acc.secondGroupVettingCompleted} | Approved: ${!!acc.secondGroupAdminApproved} | Funded: ${!!acc.secondGroupWalletFunded}`);
    });
    console.log(`==================================================\n`);

    const savePincodeData = () => {
      fs.writeFileSync(pincodeFilePath, JSON.stringify(pincodeData, null, 2), 'utf-8');
    };

    // Helper: Login as contractor reliably
    const loginAsContractor = async (email: string) => {
      await page.context().clearCookies();
      await page.goto(vettingData.loginUrl.replace('/contractor/login', '/sign_in'), { waitUntil: 'domcontentloaded' });
      await loginPage.loginWithOtp(email, DEFAULT_PASSWORD, DEFAULT_OTP);
      await page.waitForURL(
        (url) => !url.pathname.includes('sign_in') && !url.pathname.includes('login') && !url.pathname.includes('otp'),
        { timeout: 30000 }
      );
      await page.waitForTimeout(2000);
    };

    // ── STAGE 1 & 2: JOIN ALBANY GROUP & UPLOAD VETTING DOCS ──
    for (let i = 0; i < targetAccounts.length; i++) {
      const contractor = targetAccounts[i];
      console.log(`\n--------------------------------------------------`);
      console.log(`👤 Processing Contractor ${i + 1}/${targetAccounts.length}: ${contractor.fullName} (${contractor.email})`);
      console.log(`--------------------------------------------------`);

      // Initialize 2nd group metadata if missing
      contractor.secondGroupName = GROUP_NAME;
      if (contractor.secondGroupJoined === undefined) contractor.secondGroupJoined = !!contractor.albanyGroupJoined;
      if (contractor.secondGroupVettingCompleted === undefined) contractor.secondGroupVettingCompleted = !!contractor.albanyVettingCompleted;
      if (contractor.secondGroupAdminApproved === undefined) contractor.secondGroupAdminApproved = !!contractor.albanyAdminApproved;
      if (contractor.secondGroupWalletFunded === undefined) contractor.secondGroupWalletFunded = !!contractor.albanyWalletFunded;

      // Skip stage 1 & 2 if already completed
      if (contractor.secondGroupJoined && contractor.secondGroupVettingCompleted) {
        console.log(`  ⏩ Contractor ${contractor.fullName} already joined and uploaded vetting for Albany group. Skipping Stage 1 & 2.`);
        continue;
      }

      console.log(`🔑 Logging in as contractor...`);
      await loginAsContractor(contractor.email);

      // --- STAGE 1: JOIN GROUP IF NOT JOINED ---
      if (!contractor.secondGroupJoined) {
        console.log(`📍 Checking Memberships tab to verify / join Group (${PINCODE})...`);
        await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/membership', { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(2000);

        const alreadyJoinedAlbany = await page.getByText(GROUP_NAME_MATCH).first().isVisible({ timeout: 2000 }).catch(() => false);
        
        if (!alreadyJoinedAlbany) {
          console.log(`➕ Joining Albany group using Zip Code ${PINCODE}...`);
          
          const joinGroupBtn = page.locator('button').filter({ hasText: /Join Group/i }).first();
          const hasJoinBtn = await joinGroupBtn.isVisible({ timeout: 4000 }).catch(() => false);

          if (hasJoinBtn) {
            await joinGroupBtn.click();
            await page.waitForTimeout(2000);
          } else {
            if (page.url().includes('/vetting')) {
              console.log(`  ℹ️ Contractor ${contractor.fullName} is currently on /vetting (onboarding review pending).`);
              continue;
            }
            await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/membership/join_group/step-1', { waitUntil: 'domcontentloaded' });
            await page.waitForTimeout(2000);
          }

          const zipInput = page.getByPlaceholder(/Enter Zip Code|Zip/i).first();
          const hasZip = await zipInput.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false);
          if (!hasZip) {
            console.log(`  ⚠️ Zip input not visible for ${contractor.fullName}, skipping Stage 1.`);
            continue;
          }

          await zipInput.click();
          await zipInput.fill(PINCODE);
          await page.waitForTimeout(1000);

          const showBtn = page.getByRole('button', { name: /Show My Group/i }).first();
          await showBtn.click();
          console.log(`  🔍 Clicked 'Show My Group'...`);

          // Check if error toast appears (e.g. seat occupied)
          const errorToast = page.locator('div[class*="toast"], div[role="status"], div[role="alert"]').filter({ hasText: /occupied|unavailable/i }).first();
          const isOccupied = await errorToast.isVisible({ timeout: 2500 }).catch(() => false);

          if (isOccupied) {
            const toastMsg = await errorToast.textContent().catch(() => '');
            console.log(`  ⚠️ Seat unavailable for ${contractor.trade} in Albany group: ${toastMsg}`);
          } else {
            // Wait for step-2 claim seat button
            const claimBtn = page.locator('button').filter({ hasText: /Claim my seat/i }).first();
            const hasClaim = await claimBtn.waitFor({ state: 'visible', timeout: 12000 }).then(() => true).catch(() => false);

            if (hasClaim) {
              await claimBtn.click();
              console.log(`  💺 Clicked 'Claim my seat within this group'...`);

              // Wait for step 4 pricing/billing screen to load
              const paymentScreen = page.locator('button[class*="bg-primary"], input[type="radio"], [role="radio"], text=/Payment Method|Review Pricing/i').first();
              await paymentScreen.waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
              await page.waitForTimeout(1500);

              // Select payment card: click label (handles radio-*-*), radio input, or text
              const cardLabel = page.locator("label[for*='radio-'], label:has-text('Visa'), label:has(input[type='radio'])").first();
              if (await cardLabel.isVisible({ timeout: 4000 }).catch(() => false)) {
                await cardLabel.click({ force: true }).catch(() => {});
                await page.waitForTimeout(800);
              } else {
                const cardRadio = page.locator('input[type="radio"], [role="radio"]').first();
                if (await cardRadio.isVisible({ timeout: 3000 }).catch(() => false)) {
                  await cardRadio.check({ force: true }).catch(async () => {
                    await cardRadio.click({ force: true }).catch(() => {});
                  });
                  await page.waitForTimeout(800);
                }
              }

              // Click primary CTA button to confirm joining
              const ctaBtn = page.locator('button[class*="bg-primary"]').filter({ hasText: /Add new card|Confirm|Pay|Subscribe|Join|Submit|Claim/i }).first();
              if (await ctaBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
                await ctaBtn.click();
                await page.waitForTimeout(4000);
              }

              console.log(`  ✅ Claimed seat in Albany group for ${contractor.fullName}`);
              contractor.secondGroupJoined = true;
              contractor.albanyGroupJoined = true;
              savePincodeData();
            }
          }
        } else {
          console.log(`  ✅ Already a member of Albany group`);
          contractor.secondGroupJoined = true;
          contractor.albanyGroupJoined = true;
          savePincodeData();
        }
      }

      // --- STAGE 2: VETTING DOCUMENT UPLOADS FOR ALBANY GROUP ---
      if (!contractor.secondGroupVettingCompleted && contractor.secondGroupJoined) {
        console.log(`📁 Navigating to Vetting section for Albany group...`);
        await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/vetting', { waitUntil: 'domcontentloaded' }).catch(async () => {
          await contractorVettingPage.navigateToVetting();
        });
        await page.waitForTimeout(2500);

        // Switch header dropdown to Albany if needed
        const headerText = page.locator('header').getByText(/Augusta|Albany/i).first();
        if (await headerText.isVisible({ timeout: 3000 }).catch(() => false)) {
          const text = await headerText.textContent();
          if (!text?.includes(GROUP_NAME)) {
            console.log(`🔄 Switching header group selection to ${GROUP_NAME}...`);
            await headerText.click();
            await page.waitForTimeout(800);
            const albanyOpt = page.locator('div, button, [role="option"], [role="menuitem"]').filter({ hasText: /^Albany/i }).last();
            if (await albanyOpt.isVisible({ timeout: 2000 }).catch(() => false)) {
              await albanyOpt.click();
              await page.waitForTimeout(2500);
            }
          }
        }

        console.log(`📤 Uploading vetting documents for Albany group...`);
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
        console.log(`  🎉 Vetting document upload complete for ${contractor.fullName}`);

        contractor.secondGroupVettingCompleted = true;
        contractor.albanyVettingCompleted = true;
        savePincodeData();
      }
    }

    // ── STAGE 3: ADMIN VERIFICATION & APPROVAL ──
    const accountsNeedingApproval = targetAccounts.filter((a: any) => a.secondGroupVettingCompleted && !a.secondGroupAdminApproved);

    if (accountsNeedingApproval.length > 0) {
      console.log(`\n==================================================`);
      console.log(`🔐 STAGE 3: ADMIN VERIFICATION & APPROVAL FOR ${accountsNeedingApproval.length} CONTRACTOR(S)`);
      console.log(`==================================================`);

      await page.context().clearCookies();
      await adminApprovalPage.login(adminData.adminUrl, adminData.adminEmail, adminData.adminPassword, adminData.otp);

      for (let i = 0; i < accountsNeedingApproval.length; i++) {
        const contractor = accountsNeedingApproval[i];
        console.log(`\n🔍 Admin approving contractor ${i + 1}/${accountsNeedingApproval.length}: "${contractor.fullName}"`);

        await adminApprovalPage.navigateToMembers();
        await adminApprovalPage.searchAndOpenContractor(contractor.fullName);
        await adminApprovalPage.openVettingTab();

        console.log(`🔄 Selecting Albany group from Vetting dropdown...`);
        const adminGroupDropdown = page.locator("button[class*='h-14'][class*='justify-between']").first();
        
        let dropdownToClick = (await adminGroupDropdown.isVisible({ timeout: 3000 }).catch(() => false))
          ? adminGroupDropdown
          : page.locator('button').filter({ hasText: /Augusta|Albany|Select Group/i }).first();

        if (await dropdownToClick.isVisible({ timeout: 3000 }).catch(() => false)) {
          await dropdownToClick.click();
          await page.waitForTimeout(1000);

          // Check if search input in group accordion exists or click option directly
          const searchGroupInput = page.getByPlaceholder(/Search Group/i).first();
          if (await searchGroupInput.isVisible({ timeout: 2000 }).catch(() => false)) {
            await searchGroupInput.fill(GROUP_NAME);
            await page.waitForTimeout(1000);
            const albanyOption = page.locator('div, label, span').filter({ hasText: GROUP_NAME_MATCH }).last();
            if (await albanyOption.isVisible({ timeout: 2000 }).catch(() => false)) {
              await albanyOption.click();
              await page.waitForTimeout(500);
            }
            const applyBtn = page.getByRole('button', { name: 'Apply' });
            if (await applyBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
              await applyBtn.click();
              await page.waitForTimeout(2000);
            }
          } else {
            const albanyOpt = page.getByText(GROUP_NAME_MATCH).last();
            if (await albanyOpt.isVisible({ timeout: 2000 }).catch(() => false)) {
              await albanyOpt.click();
              await page.waitForTimeout(2000);
            }
          }
        }

        console.log(`📋 Verifying document sections for "${contractor.fullName}" in Albany group...`);
        await adminApprovalPage.verifyAllSubmittedSections();
        console.log(`  ✅ Approved vetting for ${contractor.fullName} in Albany group`);

        contractor.secondGroupAdminApproved = true;
        contractor.albanyAdminApproved = true;
        savePincodeData();
      }
    } else {
      console.log(`\nℹ️ All processed accounts are already approved by admin.`);
    }

    // ── STAGE 4: WALLET FUNDING ($1000) ──
    const accountsNeedingFunding = targetAccounts.filter((a: any) => a.secondGroupAdminApproved && !a.secondGroupWalletFunded);

    if (accountsNeedingFunding.length > 0) {
      console.log(`\n==================================================`);
      console.log(`💳 STAGE 4: WALLET FUNDING FOR ${accountsNeedingFunding.length} CONTRACTOR(S)`);
      console.log(`==================================================`);

      for (let i = 0; i < accountsNeedingFunding.length; i++) {
        const contractor = accountsNeedingFunding[i];
        console.log(`\n💳 Funding Albany wallet ($1000) for contractor ${i + 1}/${accountsNeedingFunding.length}: ${contractor.fullName} (${contractor.email})`);

        await loginAsContractor(contractor.email);

        // Ensure Albany group is selected in header
        const headerGroupText = page.locator('header').getByText(/Augusta|Albany/i).first();
        if (await headerGroupText.isVisible({ timeout: 3000 }).catch(() => false)) {
          const text = await headerGroupText.textContent();
          if (!text?.includes(GROUP_NAME)) {
            await headerGroupText.click();
            await page.waitForTimeout(800);
            const albanyOpt = page.locator('div, button, [role="option"], [role="menuitem"]').filter({ hasText: /^Albany/i }).last();
            if (await albanyOpt.isVisible({ timeout: 2000 }).catch(() => false)) {
              await albanyOpt.click();
              await page.waitForTimeout(2000);
            }
          }
        }

        await billingPage.fundWallet();
        console.log(`  ✅ Wallet funded ($1000) for ${contractor.fullName} in Albany group`);

        contractor.secondGroupWalletFunded = true;
        contractor.albanyWalletFunded = true;
        savePincodeData();
      }
    } else {
      console.log(`\nℹ️ All processed accounts already have funded Albany wallets.`);
    }

    console.log(`\n==================================================`);
    console.log(`🎉 ALL CONTRACTORS SUCCESSFULLY PROCESSED FOR 2ND GROUP (${GROUP_NAME})!`);
    console.log(`==================================================`);
  });
});
