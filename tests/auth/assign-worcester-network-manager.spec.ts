import { test, expect } from '../../fixtures/base.fixture';
import adminData from '../../data/admin-data';
import { createGuerrillaInbox, waitForVerificationLinkFromGuerrillaMail } from '../../utils/guerrilla-mail';

test.describe('Admin: Create Network Manager & Assign to Worcester County', () => {
  test.setTimeout(180000);

  test('Create Network Manager user and assign as Group Manager for Worcester County', async ({
    adminApprovalPage,
    page,
  }) => {
    const adminBaseUrl = (process.env.ADMIN_URL || adminData.adminUrl).replace(/\/$/, '');

    // 1. Login as Super Admin (ADMIN_EMAIL from .env, OTP via Guerrilla Mail)
    await adminApprovalPage.login(
      adminBaseUrl,
      adminData.adminEmail,
      adminData.adminPassword,
      adminData.otp
    );

    // 2. Step 1: Go to Admin Users (/admin_users) and click Add Admin (/admin_users/add_users)
    await page.goto(`${adminBaseUrl}/admin_users`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);

    const addAdminBtn = page
      .getByRole('link', { name: /Add Admin/i })
      .or(page.getByRole('button', { name: /Add Admin/i }))
      .first();
    await expect(addAdminBtn).toBeVisible({ timeout: 10000 });
    await addAdminBtn.click();
    await page.waitForURL(/\/admin_users\/add_users/i, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(1500);

    const managerInbox = await createGuerrillaInbox();
    const uid = Math.floor(1000 + Math.random() * 9000);
    const managerName = `Worcester Manager ${uid}`;
    const managerEmail = managerInbox.email;

    console.log(`👤 Creating Network Manager: "${managerName}" (${managerEmail})`);

    // Fill Full Name & Email Address
    const nameInput = page.locator('input[placeholder*="Jonathan Doe" i], input[placeholder*="Full Name" i]').first();
    await expect(nameInput).toBeVisible({ timeout: 10000 });
    await nameInput.fill(managerName);

    const emailInput = page.locator('input[placeholder*="j.doe@hpn.com" i], input[type="email"]').first();
    await emailInput.fill(managerEmail);

    // Select Role: Network Manager
    const roleDropdown = page.getByRole('button', { name: /Super Admin|Network Manager|Select Role|Role/i }).first();
    await roleDropdown.click();
    await page.waitForTimeout(400);
    await page.locator('[role="option"]').filter({ hasText: /Network Manager/i }).first().click();
    await page.waitForTimeout(400);

    // Select Status: Active (if present on form)
    const statusDropdown = page.getByRole('button', { name: /Select Status|Status/i }).first();
    if (await statusDropdown.isVisible({ timeout: 1500 }).catch(() => false)) {
      await statusDropdown.click();
      await page.waitForTimeout(400);
      await page.locator('[role="option"]').filter({ hasText: /^Active$/i }).first().click();
      await page.waitForTimeout(400);
    }

    // Submit form and log API response
    const submitBtn = page
      .getByRole('button', { name: /Add Administrator|Create|Add Admin|Submit|Save/i })
      .first();
    await expect(submitBtn).toBeEnabled({ timeout: 5000 });
    const [createAdminResp] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && /admin|user|invite/i.test(r.url()), { timeout: 15000 }).catch(() => null),
      submitBtn.click(),
    ]);
    await page.waitForTimeout(2000);
    if (createAdminResp) {
      console.log(`📡 Create Admin API: ${createAdminResp.status()} ${createAdminResp.url()}`);
      console.log('📡 Create Admin body:', (await createAdminResp.text().catch(() => '')).slice(0, 300));
    } else {
      console.log('⚠️ No POST response captured after clicking Add Administrator. Current URL:', page.url());
    }
    console.log(`✅ Submitted Network Manager creation for "${managerName}"`);

    // Complete account setup via Guerrilla Mail invite/setup link if received
    try {
      const rawLink = await waitForVerificationLinkFromGuerrillaMail(managerInbox.sidToken, {
        timeoutMs: 25000,
        pollIntervalMs: 3000,
      });
      let setupUrl = rawLink;
      try {
        const resp = await fetch(rawLink, { redirect: 'manual' });
        const loc = resp.headers.get('location');
        if (loc) setupUrl = loc.replace(/([^:])\/\//g, '$1/');
      } catch {}
      console.log(`📧 Setup link received for Network Manager: ${setupUrl.substring(0, 80)}...`);
      const setupCtx = await page.context().browser()!.newContext();
      const setupPage = await setupCtx.newPage();
      await setupPage.goto(setupUrl, { waitUntil: 'domcontentloaded' });
      await setupPage.waitForTimeout(2000);
      const pwInputs = setupPage.locator('input[type="password"]');
      const pwCount = await pwInputs.count();
      for (let i = 0; i < pwCount; i++) {
        await pwInputs.nth(i).fill('Test@1234');
      }
      if (pwCount > 0) {
        const setPwBtn = setupPage.getByRole('button', { name: /Submit|Set Password|Save|Reset|Confirm/i }).first();
        await setPwBtn.click();
        await setupPage.waitForTimeout(2500);
        console.log('✅ Network Manager password set (Test@1234)');
      }
      await setupCtx.close();
    } catch {
      console.log('ℹ️ No immediate setup email needed/received within 25s — proceeding to group assignment');
    }

    // 3. Step 2: Go to Network -> Groups and assign manager to Worcester County
    await adminApprovalPage.networkLink.click();
    await page.waitForTimeout(1000);

    const groupsTab = page
      .getByRole('tab', { name: /Groups/i })
      .or(page.getByRole('link', { name: /Groups/i }))
      .or(page.locator('button, a').filter({ hasText: /^Groups$/i }))
      .first();
    await expect(groupsTab).toBeVisible({ timeout: 10000 });
    await groupsTab.click();
    await page.waitForTimeout(2000);

    // Find Worcester County row and click Edit
    const searchBox = page.locator('input[placeholder*="Search" i]').first();
    if (await searchBox.isVisible({ timeout: 3000 }).catch(() => false)) {
      await searchBox.fill('Worcester');
      await page.waitForTimeout(1500);
    }

    const worcesterRow = page.locator('tbody tr').filter({ hasText: /Worcester/i }).first();
    await expect(worcesterRow).toBeVisible({ timeout: 10000 });
    await worcesterRow.click();
    await page.waitForTimeout(1500);

    // If group detail page has an Edit button, click it
    const editBtn = page.getByRole('button', { name: /Edit/i }).or(page.getByRole('link', { name: /Edit/i })).first();
    if (await editBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await editBtn.click();
      await page.waitForTimeout(1500);
    }

    // Fill Group Manager field ("Search members...")
    const managerInput = page.locator('input[placeholder*="Search members" i]').first();
    await expect(managerInput).toBeVisible({ timeout: 10000 });
    await managerInput.click();
    await managerInput.fill(managerName);
    await page.waitForTimeout(1500);

    const managerOption = page
      .locator('[role="option"], [role="listbox"] button, li, div[class*="cursor-pointer"]')
      .filter({ hasText: new RegExp(managerName, 'i') })
      .first();
    await expect(managerOption).toBeVisible({ timeout: 10000 });
    await managerOption.click();
    await page.waitForTimeout(500);

    // Click Update / Save
    const updateBtn = page.getByRole('button', { name: /^Update$|^Save$/i }).first();
    await expect(updateBtn).toBeEnabled({ timeout: 5000 });
    await updateBtn.click();
    await page.waitForTimeout(2500);

    console.log(`🎉 Assigned "${managerName}" (${managerEmail}) as Group Manager for Worcester County!`);
  });
});
