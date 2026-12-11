import { test, expect } from '../../fixtures/base.fixture';
import contractorData from '../../data/contractor-data.json';
import { getZipInfo, getZipsByGroup } from '../../utils/zip-allocator';
import { createGuerrillaInbox, waitForOtpFromGuerrillaMail } from '../../utils/guerrilla-mail';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Generates a unique personal full name every run from extended name lists.
 */
function generateUniqueFullName(): string {
  const firsts = contractorData.sampleFirstNames || ['Sarah', 'Marcus', 'Elena', 'David', 'Rachel', 'Alexander'];
  const lasts = contractorData.sampleLastNames || ['Jenkins', 'Vance', 'Sterling', 'Mercer', 'Hawthorne', 'Kensington'];
  const randomFirst = firsts[Math.floor(Math.random() * firsts.length)];
  const randomLast = lasts[Math.floor(Math.random() * lasts.length)];
  return `${randomFirst} ${randomLast}`;
}

/**
 * Generates a unique 10-digit US phone number per onboarding attempt.
 */
function generateUniquePhone(): string {
  const area = Math.floor(200 + Math.random() * 700);
  const prefix = Math.floor(200 + Math.random() * 700);
  const line = Math.floor(1000 + Math.random() * 9000);
  return `${area}${prefix}${line}`;
}

/**
 * Generates a unique, meaningful company profile tailored to the specific trade.
 */
function generateMeaningfulCompanyData(tradeName: string, baseCompany: typeof contractorData.company, fullName?: string) {
  const cleanTrade = tradeName.split(/[—\-]/)[0].trim();

  const prefixes = contractorData.companyPrefixes || [
    'Pinnacle', 'Vanguard', 'Heritage', 'Keystone', 'Benchmark', 'Prestige', 'Cornerstone',
    'Summit', 'Precision', 'Titan', 'Apex', 'Elite', 'Mastercraft', 'ProCraft', 'Signature'
  ];

  const descriptors = contractorData.companyDescriptors || [
    'Solutions', 'Services', 'Craftsmanship', 'Design & Build', 'Pro Specialists', 'Contracting Group'
  ];

  const suffixes = contractorData.companySuffixes || ['LLC', 'Inc.', 'Co.', 'Group LLC'];

  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  const descriptor = descriptors[Math.floor(Math.random() * descriptors.length)];
  const suffix = suffixes[Math.floor(Math.random() * suffixes.length)];

  const companyName = `${prefix} ${cleanTrade} ${descriptor} ${suffix}`;
  const dbaName = `${prefix} ${cleanTrade}`;
  const websiteSlug = `${prefix}${cleanTrade}`.toLowerCase().replace(/[^a-z0-9]/g, '');
  const website = `https://www.${websiteSlug}.com`;

  return {
    ...baseCompany,
    fullName,
    companyName,
    dbaName,
    website,
  };
}

test.describe('Contractor Onboarding & Verification Flow', () => {
  test('TC03: Onboard contractor in an active group (all 5 steps)', async ({
    contractorOnboardingPage,
    loginPage,
  }) => {
    test.setTimeout(180000); // 3 min — may need to try multiple trades

    // 1. Resolve Target Group / ZipCode from env or fallback
    const targetGroup = process.env.GROUP_NAME;
    let zipCode = process.env.ZIP_CODE || contractorData.onboarding.zipCode || '03282';

    if (targetGroup) {
      const groupZips = getZipsByGroup(targetGroup);
      if (groupZips.length > 0) {
        zipCode = groupZips[0];
        console.log(`🎯 Target Group specified: "${targetGroup}" → using ZIP: ${zipCode} (${groupZips.length} total zips in group)`);
      } else {
        console.warn(`⚠️ No ZIP codes found for group "${targetGroup}". Falling back to: ${zipCode}`);
      }
    }

    const zipInfo = getZipInfo(zipCode);
    if (zipInfo) {
      console.log(`📍 Testing Location: ZIP ${zipCode} — ${zipInfo.city}, ${zipInfo.state} (Group: "${zipInfo.groupName}", SDA: "${zipInfo.sdaName}")`);
    }

    const tradesPath = path.resolve(__dirname, '../../data/trades.json');
    const pincodeFilePath = path.resolve(__dirname, `../../data/pincode-${zipCode}.json`);

    const saveTradesData = (masterData: any, currentPincode: string = zipCode) => {
      fs.writeFileSync(tradesPath, JSON.stringify(masterData, null, 2), 'utf8');

      const targetPincodeFilePath = path.resolve(__dirname, `../../data/pincode-${currentPincode}.json`);
      const pincodeAccounts = (masterData.registeredAccounts || []).filter(
        (a: any) => a.pincode === currentPincode
      );
      const pincodeTrades = Array.from(
        new Set(pincodeAccounts.map((a: any) => a.trade))
      );

      const pincodeData = {
        pincode: currentPincode,
        registeredTrades: pincodeTrades,
        registeredAccounts: pincodeAccounts,
      };

      fs.writeFileSync(targetPincodeFilePath, JSON.stringify(pincodeData, null, 2), 'utf8');
    };

    let tradesData = JSON.parse(fs.readFileSync(tradesPath, 'utf8'));

    // Candidate trades for the target pincode
    const currentPincodeData = fs.existsSync(pincodeFilePath)
      ? JSON.parse(fs.readFileSync(pincodeFilePath, 'utf8'))
      : { pincode: zipCode, registeredTrades: [], registeredAccounts: [] };

    const targetTrade = process.env.TARGET_TRADE?.trim();
    let candidates: string[] = targetTrade
      ? [targetTrade]
      : (tradesData.allPrimaryTrades as string[]).filter(
          (t) => !(currentPincodeData.registeredTrades || []).includes(t)
        );

    if (candidates.length === 0) {
      console.log(`All trades were marked registered for ${zipCode}. Resetting registeredTrades list for fresh test run...`);
      currentPincodeData.registeredTrades = [];
      candidates = [...tradesData.allPrimaryTrades];
      saveTradesData(tradesData, zipCode);
    }

    console.log('Trades to try (unregistered):', candidates);

    let activeSeatTrade = '';
    let registeredEmail = '';
    let registeredSidToken = '';
    let registeredFullName = '';
    let registeredZipCode = zipCode;

    const zipCodesToTry = targetGroup ? getZipsByGroup(targetGroup).slice(0, 3) : [zipCode];

    // ── Step 1: Find a trade with an active group seat ──────────────────────
    zipLoop: for (const currentZip of zipCodesToTry) {
      registeredZipCode = currentZip;
      console.log(`\n🔍 Checking availability for Pincode: ${currentZip}`);

      for (const trade of candidates) {
        const inbox = await createGuerrillaInbox();
        const email = inbox.email;
        const fullName = generateUniqueFullName();
        const phone = generateUniquePhone();

        console.log(`\nTrying trade: "${trade}" in ${currentZip} with Guerrilla Mail: ${email} (Name: "${fullName}", Phone: ${phone})`);

        await contractorOnboardingPage.navigateToOnboarding();
        const actualTrade = await contractorOnboardingPage.fillStep1Info({
          ...contractorData.onboarding,
          zipCode: currentZip,
          primaryTrade: trade,
          fullName,
          email,
          phone,
        });

        const hasSeat = await contractorOnboardingPage.claimSeat();

        if (hasSeat) {
          console.log(`✅ Active seat claimed for trade: "${actualTrade}" in zip: ${currentZip}`);
          activeSeatTrade = actualTrade;
          registeredEmail = email;
          registeredSidToken = inbox.sidToken;
          registeredFullName = fullName;
          break zipLoop; // proceed to remaining steps
        } else {
          // No active seat — mark trade as registered/unavailable and move to next trade
          console.log(`⏭ No active seat for "${actualTrade}" in ${currentZip} — waitlisted...`);
          if (!tradesData.registeredTrades.includes(actualTrade)) {
            tradesData.registeredTrades.push(actualTrade);
          }
          saveTradesData(tradesData, currentZip);
        }
      }
    }

    // Fail clearly if no active seat was found across all candidate trades & zipcodes
    expect(
      activeSeatTrade,
      'No active group seat found for any available trade across tested pincodes.'
    ).not.toBe('');

    // ── Step 2: Company Details ──────────────────────────────────────────────
    const companyData = generateMeaningfulCompanyData(activeSeatTrade, contractorData.company, registeredFullName);
    console.log(`👤 Contractor Name: "${registeredFullName}"`);
    console.log(`🏢 Registering Company: "${companyData.companyName}" (DBA: "${companyData.dbaName}", Web: ${companyData.website})`);
    await contractorOnboardingPage.fillCompanyDetails(companyData);

    // ── Step 3: Plan / Agreement checkboxes → Authorize Payment button ───────
    await contractorOnboardingPage.selectPlanOptions();

    // ── Step 4: Payment Info ─────────────────────────────────────────────────
    await contractorOnboardingPage.fillPaymentInfo(contractorData.payment, registeredFullName);

    // ── Step 5: Verify "You're in." success screen ───────────────────────────
    await contractorOnboardingPage.verifyOnboardingSuccess();

    // ── Go to Login & verify with real OTP from Guerrilla Mail ──────────────
    await contractorOnboardingPage.clickGoToLogin();

    await loginPage.fillCredentials(
      registeredEmail,
      contractorData.onboarding.password
    );

    console.log(`📧 Waiting for OTP email in Guerrilla Mail (${registeredEmail})...`);
    const { otp: otpCode } = await waitForOtpFromGuerrillaMail(registeredSidToken, {
      timeoutMs: 60000,
      pollIntervalMs: 3000,
    });
    console.log(`🔑 Received OTP from Guerrilla Mail: ${otpCode}`);

    await loginPage.fillOtp(otpCode);

    await loginPage.verifyVettingProcessHeader();

    // ── Persist successful registration to trades.json and pincode JSON ──────
    tradesData = JSON.parse(fs.readFileSync(tradesPath, 'utf8'));
    if (!tradesData.registeredTrades.includes(activeSeatTrade)) {
      tradesData.registeredTrades.push(activeSeatTrade);
    }
    tradesData.availableTrades = (tradesData.availableTrades as string[]).filter(
      (t) => t !== activeSeatTrade
    );
    tradesData.registeredAccounts.push({
      email: registeredEmail,
      guerrillaSidToken: registeredSidToken,
      fullName: companyData.fullName || 'Contractor',
      trade: activeSeatTrade,
      companyName: companyData.companyName,
      status: 'Active Seat',
      registeredAt: new Date().toISOString().split('T')[0],
      pincode: registeredZipCode,
      vettingCompleted: false,
    });
    saveTradesData(tradesData, registeredZipCode);
    console.log(`\n🎉 Onboarding complete — email: ${registeredEmail}, trade: "${activeSeatTrade}", zip: ${registeredZipCode}`);
  });
});
