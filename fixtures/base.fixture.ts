import { test as baseTest } from '@playwright/test';
import { LoginPage } from '../pages/login.page';
import { ContractorOnboardingPage } from '../pages/contractor-onboarding.page';
import { ContractorVettingPage } from '../pages/contractor-vetting.page';
import { AdminApprovalPage } from '../pages/admin-approval.page';
import { ContractorSettingsPage } from '../pages/contractor-settings.page';
import { ReferralLeadPage } from '../pages/referral-lead.page';
import { BillingPage } from '../pages/billing.page';
import { TeamPage } from '../pages/team.page';

type CustomFixtures = {
  loginPage: LoginPage;
  contractorOnboardingPage: ContractorOnboardingPage;
  contractorVettingPage: ContractorVettingPage;
  adminApprovalPage: AdminApprovalPage;
  contractorSettingsPage: ContractorSettingsPage;
  referralLeadPage: ReferralLeadPage;
  billingPage: BillingPage;
  teamPage: TeamPage;
};

export const test = baseTest.extend<CustomFixtures>({
  loginPage: async ({ page }, use) => {
    const loginPage = new LoginPage(page);
    await use(loginPage);
  },
  contractorOnboardingPage: async ({ page }, use) => {
    const contractorOnboardingPage = new ContractorOnboardingPage(page);
    await use(contractorOnboardingPage);
  },
  contractorVettingPage: async ({ page }, use) => {
    const contractorVettingPage = new ContractorVettingPage(page);
    await use(contractorVettingPage);
  },
  adminApprovalPage: async ({ page }, use) => {
    const adminApprovalPage = new AdminApprovalPage(page);
    await use(adminApprovalPage);
  },
  contractorSettingsPage: async ({ page }, use) => {
    const contractorSettingsPage = new ContractorSettingsPage(page);
    await use(contractorSettingsPage);
  },
  referralLeadPage: async ({ page }, use) => {
    const referralLeadPage = new ReferralLeadPage(page);
    await use(referralLeadPage);
  },
  billingPage: async ({ page }, use) => {
    const billingPage = new BillingPage(page);
    await use(billingPage);
  },
  teamPage: async ({ page }, use) => {
    const teamPage = new TeamPage(page);
    await use(teamPage);
  },
});

export { expect } from '@playwright/test';
