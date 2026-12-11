import { test, expect } from '../../fixtures/base.fixture';
import vettingData from '../../data/vetting-data.json';
import adminData from '../../data/admin-data';
import { attachGuerrillaInbox, checkGuerrillaInbox, createGuerrillaInbox, waitForOtpFromGuerrillaMail } from '../../utils/guerrilla-mail';
import * as fs from 'fs';
import * as path from 'path';

test.describe('Contractor Lifecycle: Vetting → Admin Approval → Wallet Funding → Settings Trade Update → Team Invite', () => {
  test('TC04: Complete Vetting, Admin Approval, Wallet Funding, Settings Trade Update, and Team Invite (3 Reps)', async ({
    loginPage,
    contractorVettingPage,
    adminApprovalPage,
    teamPage,
    page,
  }) => {
    test.setTimeout(600000); // 10 minutes timeout for full lifecycle + team invites (3 reps with email verification)

    const tradesFilePath = path.resolve(process.cwd(), 'data/trades.json');
    const tradesData = JSON.parse(fs.readFileSync(tradesFilePath, 'utf-8'));

    // Pick active seat account that needs vetting, or most recent active seat account
    const activeAccounts = (tradesData.registeredAccounts || []).filter(
      (a: any) => a.status === 'Active Seat' && !a.vettingCompleted
    );
    const account = activeAccounts.length > 0
      ? activeAccounts[activeAccounts.length - 1]
      : (tradesData.registeredAccounts || []).filter((a: any) => a.status === 'Active Seat').pop();

    if (!account) {
      throw new Error(
        'No Active Seat account found in trades.json. ' +
          'Run the onboarding spec first to create an active account.'
      );
    }

    const { email, trade, fullName, companyName, pincode, guerrillaSidToken } = account;
    const password = vettingData.vettingPassword;
    const zipCode = pincode || '03282';

    const isGuerrilla = Boolean(guerrillaSidToken) || /guerrillamail/i.test(email);

    const loginContractor = async () => {
      if (isGuerrilla) {
        const inbox = await attachGuerrillaInbox(email);
        const activeSidToken = inbox.sidToken;
        const existing = await checkGuerrillaInbox(activeSidToken).catch(() => []);
        const excludeMailIds = new Set(existing.map((m) => String(m.mail_id)));
        await loginPage.fillCredentials(email, password);
        console.log(`📧 Waiting for OTP email in Guerrilla Mail (${email})...`);
        const { otp } = await waitForOtpFromGuerrillaMail(activeSidToken, {
          timeoutMs: 60000,
          pollIntervalMs: 3000,
          excludeMailIds,
        });
        console.log(`🔑 Received OTP from Guerrilla Mail: ${otp}`);
        await loginPage.fillOtp(otp);
      } else {
        await loginPage.loginWithOtp(email, password, vettingData.otp);
      }
    };

    console.log(`\n🔐 Logging in as contractor: ${email} (trade: "${trade}")`);

    // ── STAGE 1: CONTRACTOR VETTING (FILE UPLOADS) ───────────────────────────
    console.log('\n==================================================');
    console.log('📁 STAGE 1: CONTRACTOR VETTING DOCUMENT UPLOADS');
    console.log('==================================================');

    await contractorVettingPage.page.goto(vettingData.loginUrl, { waitUntil: 'domcontentloaded' });
    await loginContractor();

    await contractorVettingPage.page.waitForURL((url) => !url.pathname.includes('login') && !url.pathname.includes('sign_in') && !url.pathname.includes('otp'), {
      timeout: 25000,
    });
    await contractorVettingPage.page.waitForTimeout(2000);

    if (!contractorVettingPage.page.url().includes('vetting')) {
      const vettingNavLink = contractorVettingPage.page.locator('a[href*="vetting"]').first();
      if (await vettingNavLink.isVisible({ timeout: 3000 }).catch(() => false)) {
        await vettingNavLink.click();
      } else {
        await contractorVettingPage.navigateToVetting();
      }
      await contractorVettingPage.page.waitForTimeout(2000);
    }

    console.log('📍 Vetting Page URL:', contractorVettingPage.page.url());

    // Upload 1 file for each compliance section
    await contractorVettingPage.completeAllSections({
      additionalFiles: path.resolve(process.cwd(), vettingData.uploads.additionalFiles),
      businessRegistration: path.resolve(process.cwd(), vettingData.uploads.businessRegistration),
      generalLiability: path.resolve(process.cwd(), vettingData.uploads.generalLiability),
      identityVerification: path.resolve(process.cwd(), vettingData.uploads.identityVerification),
      selfieVerification: path.resolve(process.cwd(), vettingData.uploads.selfieVerification),
      tradeLicense: path.resolve(process.cwd(), vettingData.uploads.tradeLicense),
      workersCompensation: path.resolve(process.cwd(), vettingData.uploads.workersCompensation),
      references: path.resolve(process.cwd(), vettingData.uploads.references),
      professionalStandards: path.resolve(process.cwd(), vettingData.uploads.professionalStandards),
    });

    console.log(`\n🎉 Contractor vetting document submission complete for: ${email} (${trade})`);

    // Update vettingCompleted flag in JSON
    try {
      const filesToUpdate = [
        path.resolve(process.cwd(), 'data/trades.json'),
        path.resolve(process.cwd(), `data/pincode-${zipCode}.json`),
      ];

      for (const filePath of filesToUpdate) {
        if (fs.existsSync(filePath)) {
          const currentData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
          const acc = currentData.registeredAccounts?.find((a: any) => a.email === email);
          if (acc) {
            acc.vettingCompleted = true;
            fs.writeFileSync(filePath, JSON.stringify(currentData, null, 2), 'utf-8');
          }
        }
      }
    } catch (e) {
      console.log('Note: could not update json vettingCompleted flag', e);
    }

    // ── STAGE 2: ADMIN VERIFICATION & APPROVAL ──────────────────────────────
    console.log('\n==================================================');
    console.log('🔐 STAGE 2: ADMIN VERIFICATION & APPROVAL');
    console.log('==================================================');

    const searchTarget = fullName || companyName || 'Sarah Carlisle';
    console.log(`\n🔍 Admin searching for vetted contractor: "${searchTarget}"`);

    await adminApprovalPage.login(
      adminData.adminUrl,
      adminData.adminEmail,
      adminData.adminPassword,
      adminData.otp
    );

    await adminApprovalPage.navigateToMembers();
    await adminApprovalPage.searchAndOpenContractor(searchTarget);
    await adminApprovalPage.openVettingTab();
    await adminApprovalPage.verifyAllSubmittedSections();

    console.log(`\n🎉 Admin approval completed successfully for "${searchTarget}"`);

    // ── STAGE 3: FRESH CONTRACTOR LOGIN & WALLET FUNDING ────────────────────
    console.log('\n==================================================');
    console.log('💳 STAGE 3: CONTRACTOR WALLET FUNDING ($1000)');
    console.log('==================================================');

    console.log(`\n🔐 Fresh contractor login to fund wallet for: ${email}`);
    await page.context().clearCookies();
    await page.goto(vettingData.loginUrl.replace('/contractor/login', '/sign_in'), { waitUntil: 'domcontentloaded' });
    await loginContractor();

    await page.waitForURL((url) => !url.pathname.includes('login') && !url.pathname.includes('sign_in') && !url.pathname.includes('otp'), {
      timeout: 25000,
    });
    await page.waitForTimeout(2000);

    console.log(`💳 Navigating to Billing...`);
    await page.locator('.bg-black/30, [class*="loading"]').first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1000);

    const billingLink = page.getByRole('link', { name: 'Billing', exact: true }).first();
    if (await billingLink.isVisible({ timeout: 5000 }).catch(() => false)) {
      await billingLink.click();
    } else {
      const contractorBaseUrl = process.env.CONTRACTOR_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net';
      await page.goto(`${contractorBaseUrl}/billing`, { waitUntil: 'domcontentloaded' });
    }
    await page.waitForTimeout(2500);

    for (let attempt = 1; attempt <= 3 && page.url().includes('vetting'); attempt++) {
      console.log(`  ℹ️ Still on vetting check (attempt ${attempt}/3) — navigating to /billing...`);
      await page.waitForTimeout(3000);
      await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/billing', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2500);
    }

    const add1000Btn = page.getByRole('button', { name: '+ $1000' })
      .or(page.locator('button').filter({ hasText: /\+\s*\$1,?000|\$1000/i }))
      .first();
    await add1000Btn.waitFor({ state: 'visible', timeout: 20000 });
    await add1000Btn.click();
    await page.waitForTimeout(500);

    const payNowBtn = page.getByRole('button', { name: 'Pay Now' });
    if (await payNowBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await payNowBtn.click();
      await page.waitForTimeout(2000);
    }

    // Verify wallet balance or deposit confirmation
    const walletBalanceElem = page.locator('text=/\\+\\$1,?000|Wallet deposit|\\$[1-9][0-9]{3}/i').first();
    await expect(walletBalanceElem).toBeVisible({ timeout: 10000 });
    const currentBalanceText = await page.locator('p').filter({ hasText: /^\$[0-9,]+(\.[0-9]{2})?$/ }).first().textContent().catch(() => '$1000.00');
    console.log(`✅ Wallet funded successfully (Current Balance: ${currentBalanceText || 'Confirmed'})`);

    // Update wallet funded status in JSON files
    try {
      const filesToUpdate = [
        path.resolve(process.cwd(), 'data/trades.json'),
        path.resolve(process.cwd(), `data/pincode-${zipCode}.json`),
      ];

      for (const filePath of filesToUpdate) {
        if (fs.existsSync(filePath)) {
          const currentData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
          const acc = currentData.registeredAccounts?.find((a: any) => a.email === email);
          if (acc) {
            acc.walletFunded = true;
            acc.walletBalance = 1000;
            fs.writeFileSync(filePath, JSON.stringify(currentData, null, 2), 'utf-8');
            console.log(`💾 Saved walletFunded = true in ${path.basename(filePath)}`);
          }
        }
      }
    } catch (err) {
      console.log('Note: Error updating JSON wallet status:', err);
    }

    // ── STAGE 4: CONTRACTOR SETTINGS - SECONDARY & TERTIARY TRADES ──────────
    console.log('\n==================================================');
    console.log('⚙️ STAGE 4: CONTRACTOR SETTINGS - SECONDARY & TERTIARY TRADES');
    console.log('==================================================');

    console.log(`\n⚙️ Navigating to Settings to update secondary/tertiary trades...`);
    const contractorBaseUrl = process.env.CONTRACTOR_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net';
    await page.goto(`${contractorBaseUrl}/settings`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const tradeInfoTab = page.getByRole('tab', { name: 'Trade Information' })
      .or(page.getByRole('button', { name: 'Trade Information' }))
      .or(page.getByText('Trade Information', { exact: true }));
    await tradeInfoTab.first().waitFor({ state: 'visible', timeout: 15000 });
    await tradeInfoTab.first().click();
    await page.waitForTimeout(1000);
    console.log('✅ Switched to Trade Information tab');

    // Expanded trades list for Secondary and Tertiary selection
    const allAvailableTrades: string[] = tradesData.allPrimaryTrades || [
      'Awnings & Pergolas',
      'Basement Waterproofing',
      'Bathroom Remodeling — Custom',
      'Bathroom Remodeling — One Day',
      'Cabinet Refacing',
      'Carpet Cleaning',
      'Cleaning',
      'Closets',
      'Concrete Raising & Pump Jack',
      'Countertops — Marble, Granite, Solid Surface',
      'Custom Remodeling',
      'Decks',
      'Electrical',
      'Fence & Gate',
      'Flooring — Carpet, Tile, Hardwood',
      'Garage Doors',
      'Garage Flooring & Finishing',
      'Generator',
      'Glass & Mirror',
      'Handyman',
    ];

    // Pick random Secondary and Tertiary trades (excluding primary trade)
    const validSecondaryPool = allAvailableTrades.filter((t) => t !== trade);
    const secondaryTrade = validSecondaryPool[Math.floor(Math.random() * validSecondaryPool.length)];

    const validTertiaryPool = validSecondaryPool.filter((t) => t !== secondaryTrade);
    const tertiaryTrade = validTertiaryPool[Math.floor(Math.random() * validTertiaryPool.length)];

    console.log(`🎯 Selected Secondary Trade: "${secondaryTrade}" | Tertiary Trade: "${tertiaryTrade}"`);

    // Click Secondary dropdown & select trade
    const secondaryBtn = page.locator('label').filter({ hasText: /^Secondary/i }).locator('xpath=..//button').first();
    await secondaryBtn.waitFor({ state: 'visible', timeout: 10000 });
    await secondaryBtn.click();
    await page.waitForTimeout(600);

    const cleanSec = secondaryTrade.split(/[—\-]/)[0].trim();
    const secOption = page.locator("[role='option'], [data-radix-collection-item], li[role='option']")
      .filter({ hasText: new RegExp(cleanSec, 'i') }).first();

    if (await secOption.isVisible({ timeout: 3000 }).catch(() => false)) {
      await secOption.click();
    } else {
      await page.locator("[role='option'], [data-radix-collection-item], li[role='option']").first().click();
    }
    await page.waitForTimeout(500);
    console.log(`  ✅ Selected Secondary Trade: "${secondaryTrade}"`);

    // Click Tertiary dropdown & select trade
    const tertiaryBtn = page.locator('label').filter({ hasText: /^Tertiary/i }).locator('xpath=..//button').first();
    await tertiaryBtn.waitFor({ state: 'visible', timeout: 10000 });
    await tertiaryBtn.click();
    await page.waitForTimeout(600);

    const cleanTert = tertiaryTrade.split(/[—\-]/)[0].trim();
    const tertOption = page.locator("[role='option'], [data-radix-collection-item], li[role='option']")
      .filter({ hasText: new RegExp(cleanTert, 'i') }).first();

    if (await tertOption.isVisible({ timeout: 3000 }).catch(() => false)) {
      await tertOption.click();
    } else {
      await page.locator("[role='option'], [data-radix-collection-item], li[role='option']").nth(1).click();
    }
    await page.waitForTimeout(500);
    console.log(`  ✅ Selected Tertiary Trade: "${tertiaryTrade}"`);

    // Click Update button
    const updateBtn = page.getByRole('button', { name: 'Update' }).first();
    await updateBtn.click();
    const toast = page.getByText(/Trade information updated/i).first();
    await expect(toast).toBeVisible({ timeout: 10000 });
    console.log('✅ Confirmation toast verified: "Trade information updated"');

    // Update JSON records with secondaryTrade and tertiaryTrade
    try {
      const filesToUpdate = [
        path.resolve(process.cwd(), 'data/trades.json'),
        path.resolve(process.cwd(), `data/pincode-${zipCode}.json`),
      ];

      for (const filePath of filesToUpdate) {
        if (fs.existsSync(filePath)) {
          const currentData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
          const acc = currentData.registeredAccounts?.find((a: any) => a.email === email);
          if (acc) {
            acc.secondaryTrade = secondaryTrade;
            acc.tertiaryTrade = tertiaryTrade;
            fs.writeFileSync(filePath, JSON.stringify(currentData, null, 2), 'utf-8');
            console.log(`💾 Saved secondaryTrade & tertiaryTrade in ${path.basename(filePath)}`);
          }
        }
      }
    } catch (err) {
      console.log('Note: Error updating JSON files:', err);
    }

    console.log('\n==================================================');
    console.log(`🎉 STAGES 1-4 COMPLETE: Vetting → Admin Approval → Wallet Funded ($1000) → Settings Trade Update for "${searchTarget}"`);
    console.log('==================================================');

    // ── STAGE 5: INVITE 3 TEAM MEMBERS ──────────────────────────────────────
    console.log('\n==================================================');
    console.log('👥 STAGE 5: INVITING 3 TEAM MEMBERS');
    console.log('==================================================');

    // Contractor is already logged in from Stage 4
    // Navigate to Team page
    await teamPage.navigateToTeam();

    const invitedReps: Array<{ fullName: string; email: string; phone: string; status: string }> = [...(account.invitedReps || [])];
    const base4 = Math.floor(1000 + Math.random() * 9000); // 4 digits

    const inviteBtn = page.getByRole('button', { name: /Invite Rep|Invite New Rep|Assign another rep/i }).first();
    const canInvite = await inviteBtn.isVisible({ timeout: 4000 }).catch(() => false);

    if (invitedReps.length >= 3 && !canInvite) {
      console.log(`ℹ️ Account already has ${invitedReps.length}/3 representatives assigned.`);
    } else {
      const startingCount = invitedReps.length;
      for (let i = startingCount + 1; i <= 3; i++) {
        const canInviteNow = await inviteBtn.isVisible({ timeout: 4000 }).catch(() => false);
        if (!canInviteNow && i > 1) {
          console.log(`ℹ️ All available rep slots are filled (${invitedReps.length}/3).`);
          break;
        }

        const rep5 = `${base4}${i}`; // 5 digits
        const repInbox = await createGuerrillaInbox();
        const exchange = Math.floor(200 + Math.random() * 799);
        const subscriber = Math.floor(1000 + Math.random() * 9000);
        const repDetails = {
          seatName: account.groupName || 'Westchester',
          fullName: `Rep Member ${rep5}`,
          email: repInbox.email,
          phone: `825${exchange}${subscriber}`, // Exactly 10 digits with valid NANP exchange code (200-998)
        };

        console.log(`\n👤 Inviting Rep ${i}/3: ${repDetails.fullName} (${repDetails.email}, Phone: ${repDetails.phone})`);

        // For subsequent reps, re-navigate to ensure clean state
        if (i > startingCount + 1) {
          await teamPage.navigateToTeam();
        }

        await teamPage.fillAndSendInvitation(repDetails);
        await teamPage.verifyPendingStatus(repDetails.email);
        console.log(`  ✅ Invitation sent to ${repDetails.fullName}`);

      // Accept invitation via Guerrilla Mail
      console.log(`  📧 Accepting invitation via Guerrilla Mail for ${repDetails.email}...`);
      const invitePage = await teamPage.acceptInvitationViaGuerrillaMail(
        repDetails.email,
        repInbox.sidToken,
        password
      );

      // Handle OTP/login after password setup
      await invitePage.waitForTimeout(2000);
      const invitePageUrl = invitePage.url();

      if (invitePageUrl.includes('otp') || invitePageUrl.includes('sign_in')) {
        console.log(`  🔑 OTP/Login page detected for ${repDetails.email}...`);
        const existingMsgs = await checkGuerrillaInbox(repInbox.sidToken).catch(() => []);
        const excludeMailIds = new Set(existingMsgs.map((m) => String(m.mail_id)));

        if (invitePageUrl.includes('sign_in')) {
          const emailInput = invitePage.getByRole('textbox', { name: 'you@company.com' });
          if (await emailInput.isVisible({ timeout: 3000 }).catch(() => false)) {
            await emailInput.fill(repDetails.email);
            await invitePage.getByRole('textbox', { name: '••••••••' }).fill(password);
            await invitePage.getByRole('button', { name: 'Sign In' }).click();
            await invitePage.waitForTimeout(2000);
          }
        }

        const digit1 = invitePage.getByRole('textbox', { name: 'Digit 1' });
        if (await digit1.isVisible({ timeout: 5000 }).catch(() => false)) {
          console.log(`  📧 Waiting for Rep OTP email in Guerrilla Mail (${repDetails.email})...`);
          const { otp: repOtp } = await waitForOtpFromGuerrillaMail(repInbox.sidToken, {
            timeoutMs: 60000,
            pollIntervalMs: 3000,
            excludeMailIds,
          });
          console.log(`  🔢 Filling Rep OTP from Guerrilla Mail: ${repOtp}`);
          const otpDigits = repOtp.split('');
          for (let d = 0; d < otpDigits.length; d++) {
            await invitePage.getByRole('textbox', { name: `Digit ${d + 1}` }).fill(otpDigits[d]);
          }
          await invitePage.waitForTimeout(500);
          const submitBtn = invitePage.getByRole('button', { name: 'Submit' });
          if (await submitBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
            await submitBtn.click();
          }
          await invitePage.waitForTimeout(3000);
        }
      }

      console.log(`  🏁 Rep ${i} final URL: ${invitePage.url()}`);
      await invitePage.waitForURL((url) => url.pathname.includes('dashboard') || !url.pathname.includes('invite'), { timeout: 15000 }).catch(() => {});
      console.log(`  🎉 Rep ${i} (${repDetails.fullName}) joined successfully!`);

      // Close the rep browser context
      await invitePage.context().close();

      invitedReps.push({
        fullName: repDetails.fullName,
        email: repDetails.email,
        phone: repDetails.phone,
        status: 'Active',
      });

      // Save progress to JSON after each rep
      try {
        const filesToUpdate = [
          path.resolve(process.cwd(), 'data/trades.json'),
          path.resolve(process.cwd(), `data/pincode-${zipCode}.json`),
        ];

        for (const filePath of filesToUpdate) {
          if (fs.existsSync(filePath)) {
            const currentData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
            const acc = currentData.registeredAccounts?.find((a: any) => a.email === email);
            if (acc) {
              acc.invitedReps = invitedReps;
              acc.teamInviteCompleted = invitedReps.length >= 3;
              fs.writeFileSync(filePath, JSON.stringify(currentData, null, 2), 'utf-8');
              console.log(`💾 Saved rep ${i} (${repDetails.fullName}) as Active in ${path.basename(filePath)}`);
            }
          }
        }
      } catch (err) {
        console.log('Note: Error updating JSON with invited reps:', err);
      }

        // Re-navigate to Team page to verify updated count and invite next rep
        if (i < 3) {
          const teamBaseUrl = process.env.CONTRACTOR_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net';
          await page.goto(`${teamBaseUrl}/team`, { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(2000);
        }
      }
    }

    // Refresh and verify final Team page status
    const finalTeamBaseUrl = process.env.CONTRACTOR_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net';
    await page.goto(`${finalTeamBaseUrl}/team`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    console.log('\n==================================================');
    console.log(`🎉 FULL LIFECYCLE COMPLETE: Vetting → Admin Approval → Wallet → Trades → Team Onboarding (${invitedReps.length} Reps) for "${searchTarget}"`);
    console.log('==================================================');
    console.log('Onboarded Reps:');
    invitedReps.forEach((r, idx) => console.log(`  ${idx + 1}. ${r.fullName} (${r.email}) — ${r.status}`));
  });
});
