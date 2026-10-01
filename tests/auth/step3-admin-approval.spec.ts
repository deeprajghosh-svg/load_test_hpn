import { test, expect } from '../../fixtures/base.fixture';
import adminData from '../../data/admin-data.json';
import * as fs from 'fs';
import * as path from 'path';

const GROUP_NAME_MATCH = /Albany/i;

test.describe('Albany Group (01236) - Step 3: Admin Approval', () => {

  test('TC06-C: Dynamic Multi-Contractor Admin Verification & Approval for Albany Group', async ({
    page,
    adminApprovalPage,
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
      (a: any) => a.secondGroupVettingCompleted && (!a.secondGroupAdminApproved || !a.albanyAdminApproved)
    );

    const selectedAccounts = pendingAccounts.length > 0 ? pendingAccounts : activeAccounts;
    test.setTimeout(Math.max(300000, selectedAccounts.length * 60000));

    console.log(`\n==================================================`);
    console.log(`🔐 STEP 3: ADMIN VERIFICATION & APPROVAL FOR ${selectedAccounts.length} CONTRACTOR(S) IN ALBANY GROUP`);
    console.log(`==================================================`);

    const savePincodeData = () => {
      fs.writeFileSync(pincodeFilePath, JSON.stringify(pincodeData, null, 2), 'utf-8');
    };

    await page.context().clearCookies();
    await adminApprovalPage.login(adminData.adminUrl, adminData.adminEmail, adminData.adminPassword, adminData.otp);

    for (let i = 0; i < selectedAccounts.length; i++) {
      const contractor = selectedAccounts[i];
      console.log(`\n🔍 Admin approving contractor ${i + 1}/${selectedAccounts.length}: "${contractor.fullName}"`);

      if (contractor.secondGroupAdminApproved && contractor.albanyAdminApproved) {
        console.log(`  ✅ Already marked as admin approved for Albany group. Skipping.`);
        continue;
      }

      await adminApprovalPage.navigateToMembers();
      await adminApprovalPage.searchAndOpenContractor(contractor.fullName);
      await adminApprovalPage.openVettingTab();

      // Select Albany group from dropdown under Vetting tab
      console.log(`  🔄 Selecting Albany group from Vetting dropdown...`);
      const adminGroupDropdown = page.locator("button[class*='h-14'][class*='justify-between']").first();
      
      let dropdownToClick = (await adminGroupDropdown.isVisible({ timeout: 3000 }).catch(() => false))
        ? adminGroupDropdown
        : page.locator('button').filter({ hasText: /Augusta|Albany|Select Group/i }).first();

      await dropdownToClick.click();
      await page.waitForTimeout(500);

      const albanyOpt = page.getByText(GROUP_NAME_MATCH).last();
      await albanyOpt.click();
      await page.waitForTimeout(2000);

      console.log(`  📋 Verifying document sections for "${contractor.fullName}" in Albany group...`);
      await adminApprovalPage.verifyAllSubmittedSections();
      console.log(`  ✅ Approved vetting for ${contractor.fullName} in Albany group`);

      contractor.secondGroupAdminApproved = true;
      contractor.albanyAdminApproved = true;
      savePincodeData();
    }

    console.log(`\n==================================================`);
    console.log(`🎉 STEP 3 COMPLETE: Admin approval complete for all target contractors in Albany group!`);
    console.log(`==================================================`);
  });
});
