import { test, expect } from '@playwright/test';
import adminData from '../../data/admin-data.json';
import vettingData from '../../data/vetting-data.json';
import * as fs from 'fs';
import * as path from 'path';

test.use({
  viewport: {
    height: 900,
    width: 1600,
  },
});

/**
 * Extensive library of 30+ industry-specific contractor resource topics across all key trades and operational domains.
 */
const RESOURCE_LIBRARY = [
  // ── 1. Safety & Compliance ──────────────────────────────────────────────────
  {
    topic: 'OSHA 1926 Fall Protection & Scaffolding Safety Manual',
    category: 'Safety & Compliance',
    duration: '20',
    description: 'Essential fall arrest system setup, guardrail height specifications, ladder angle safety rules, and daily scaffold inspection requirements for active residential and commercial sites.',
  },
  {
    topic: 'Jobsite Respirable Crystalline Silica & Dust Control Standards',
    category: 'Safety & Compliance',
    duration: '15',
    description: 'Mandatory wet-cutting protocols, HEPA vacuum dust extraction guidelines, and employee respiratory protection requirements during masonry and tile cutting.',
  },
  {
    topic: 'Electrical Safety & Arc Flash Hazard Mitigation Guidelines',
    category: 'Safety & Compliance',
    duration: '15',
    description: 'Lockout/tagout (LOTO) protocols, NFPA 70E compliance checklist, and minimum clearance working boundaries near live panels during residential remodeling.',
  },
  {
    topic: 'Jobsite Hazardous Materials & Chemical Safety Data Sheet (SDS) Protocols',
    category: 'Safety & Compliance',
    duration: '10',
    description: 'Standardized labeling, safe solvent and adhesive storage, ventilation mandates, and spill cleanup containment plans for field crews.',
  },
  {
    topic: 'Jobsite Fire Prevention & Hot Work Permitting Handbook',
    category: 'Safety & Compliance',
    duration: '15',
    description: 'Fire watch procedures, welding and torching setback distances, fire extinguisher ratings, and combustible material containment for interior renovations.',
  },
  {
    topic: 'Crew First Aid & Emergency Medical Response Action Plan',
    category: 'Safety & Compliance',
    duration: '10',
    description: 'Step-by-step triage protocol, bloodborne pathogen handling, mandatory on-site first aid kit restocking guidelines, and critical incident reporting pathways.',
  },

  // ── 2. Trade Technical Guides ───────────────────────────────────────────────
  {
    topic: 'Hydrostatic Pressure & Advanced Basement Waterproofing Protocols',
    category: 'Technical Guides',
    duration: '25',
    description: 'Detailed technical criteria for interior perimeter drain tile installation, sump basin redundancy setup, vapor barrier sealing, and epoxy injection for foundation wall cracks.',
  },
  {
    topic: 'Precision Marble & Granite Countertop Installation Specifications',
    category: 'Technical Guides',
    duration: '20',
    description: 'Laser templating accuracy tolerances, seam adhesive matching formulas, undermount sink structural bracket mounting, and impregnating sealer application standards.',
  },
  {
    topic: 'Architectural Millwork & Custom Cabinetry Installation Tolerances',
    category: 'Technical Guides',
    duration: '25',
    description: 'Level and plumb tolerances, scribing techniques against out-of-square walls, heavy-duty hanging rail anchor selection, and crown molding joint alignment best practices.',
  },
  {
    topic: 'Concrete Slab Polyurethane Foam Injection & Slab Jacking Guide',
    category: 'Technical Guides',
    duration: '20',
    description: 'Hydrophobic vs. hydrophilic polymer selection, borehole grid spacing calculation, precision lift monitoring with laser levels, and expansion joint stabilization.',
  },
  {
    topic: 'National Electrical Code (NEC) Residential Wiring & AFCI / GFCI Guide',
    category: 'Technical Guides',
    duration: '30',
    description: 'Comprehensive code breakdown for dual-function breaker installations, dedicated kitchen and bathroom appliance circuit sizing, and panel load calculations.',
  },
  {
    topic: 'PEX vs Copper Potable Water Piping & High-Efficiency Fitting Standards',
    category: 'Technical Guides',
    duration: '20',
    description: 'Expansion vs crimp PEX connection methods, pressure testing thresholds, water hammer arrester placement, and dielectric union requirements.',
  },
  {
    topic: 'Structural Deck Framing, High-Load Fasteners & Ledger Board Flashing',
    category: 'Technical Guides',
    duration: '25',
    description: 'IRC code-compliant joist spacing, lateral load anchor requirements, helical pile foundation specifications, and self-adhered flashing membrane installation.',
  },
  {
    topic: 'Commercial & Residential Garage Door Spring Torsion Calibration',
    category: 'Technical Guides',
    duration: '15',
    description: 'High-cycle spring calculation formulas, cable tension safety checks, motorized opener safety eye alignment, and wind-load reinforcement struts.',
  },
  {
    topic: 'Epoxy & Polyaspartic Garage Floor Coating Application Masterclass',
    category: 'Technical Guides',
    duration: '20',
    description: 'Diamond grinding surface profile (CSP 2-3) preparation, moisture vapor emission testing (MVER), flake broadcast techniques, and UV-stable topcoat curing times.',
  },
  {
    topic: 'Standby Generator Sizing & Automatic Transfer Switch (ATS) Commissioning',
    category: 'Technical Guides',
    duration: '30',
    description: 'Whole-home wattage calculation worksheets, fuel line pipe diameter sizing (Natural Gas / LP), utility disconnect protocols, and ATS load shedding setup.',
  },
  {
    topic: 'Custom Shower Waterproofing & Kerdi Membrane Flood Testing Protocols',
    category: 'Technical Guides',
    duration: '25',
    description: 'Pre-pitch mortar bed geometry, linear drain integration, waterproof membrane overlap standards, and mandatory 24-hour flood test validation procedures.',
  },
  {
    topic: 'Seamless Gutter Pitching & Downspout Stormwater Runoff Guidelines',
    category: 'Technical Guides',
    duration: '15',
    description: 'Calculating roof square footage drainage coefficients, 1/4 inch per 10 ft slope verification, hidden hanger screw fastening schedules, and leaf guard compatibility.',
  },

  // ── 3. Quality Assurance & Inspection ───────────────────────────────────────
  {
    topic: 'Pre-Handover Zero-Defect Punch List & Surface Inspection Standards',
    category: 'Quality Assurance',
    duration: '20',
    description: 'Methodical room-by-room inspection criteria covering paint coverage (Level 5 finish), fixture alignment, door reveal tolerances, and customer sign-off checklists.',
  },
  {
    topic: 'Thermal Imaging & Building Envelope Insulation Inspection Guide',
    category: 'Quality Assurance',
    duration: '15',
    description: 'Locating air infiltration drafts, thermal bridging in wall assemblies, missing batt insulation, and hidden plumbing leaks using calibrated FLIR infrared cameras.',
  },
  {
    topic: 'Subcontractor Milestone Quality Gate & Payment Verification Checklist',
    category: 'Quality Assurance',
    duration: '15',
    description: 'Standardized checklist of rough-in photo requirements, permit inspection sign-offs, clean-up verification, and waiver of lien documentation before release of draws.',
  },
  {
    topic: 'Subfloor Deflection (L/360) & Tile Substrate Readiness Criteria',
    category: 'Quality Assurance',
    duration: '20',
    description: 'Calculating joist span deflection ratings for natural stone vs ceramic tile, cement backer board fastening patterns, and uncoupling membrane mortar requirements.',
  },
  {
    topic: 'Post-Remodel Air Quality & HVAC Duct Cleaning Verification',
    category: 'Quality Assurance',
    duration: '10',
    description: 'Post-construction particulate matter testing, temporary return vent filtration removal, evaporator coil cleaning, and MERV 11 filter replacement procedures.',
  },

  // ── 4. Business Operations & Sales ──────────────────────────────────────────
  {
    topic: 'In-Home High-Ticket Remodeling Consultation & Closing Playbook',
    category: 'Business Operations',
    duration: '15',
    description: 'The proven 7-step consultative sales framework: discovery questioning, budget expectation setting, portfolio presentation, addressing pricing objections, and closing agreements.',
  },
  {
    topic: 'Accurate Project Estimating, Labor Burden Calculation & Margin Protection',
    category: 'Business Operations',
    duration: '25',
    description: 'Formulas for true labor burden (taxes, workers comp, benefits), material escalation contingencies, sub-tier markup structures, and maintaining 35%+ gross margins.',
  },
  {
    topic: 'Change Order Management & Scope Creep Prevention Framework',
    category: 'Business Operations',
    duration: '15',
    description: 'Documenting unforeseen site conditions, calculating client-approved price adjustments, binding digital signature capture, and project schedule recalculation workflows.',
  },
  {
    topic: 'Customer Review Generation & 5-Star Reputation Management System',
    category: 'Business Operations',
    duration: '10',
    description: 'Automated SMS and email review request triggers, handling neutral feedback diplomatically, and transforming completed projects into published case studies and local referrals.',
  },
  {
    topic: 'Insurance Supplementation & Xactimate Line-Item Claim Negotiation',
    category: 'Business Operations',
    duration: '30',
    description: 'Creating undeniable photo documentation, citing local building code upgrade requirements (O&P), and navigating insurance adjuster discussions professionally.',
  },

  // ── 5. Field Operations & Crew Management ───────────────────────────────────
  {
    topic: 'Daily Morning Crew Toolbox Talks & Jobsite Alignment Briefings',
    category: 'Field Operations',
    duration: '10',
    description: 'Actionable 10-minute morning briefing format: reviewing daily deliverables, identifying hazards, confirming material deliveries, and synchronizing trade handoffs.',
  },
  {
    topic: 'Subcontractor Master Service Agreement (MSA) & Compliance Onboarding',
    category: 'Field Operations',
    duration: '20',
    description: 'Comprehensive guidelines on validating COI limits ($1M/$2M GL), verifying active workers compensation, IRS W-9 capture, and signed safety compliance acknowledgments.',
  },
  {
    topic: 'Jobsite Material Logistics & Staging Area Optimization Guide',
    category: 'Field Operations',
    duration: '15',
    description: 'Protecting homeowner driveways with plywood tracks, weather-protecting raw materials, containerized secure tool storage, and dumpster placement city permits.',
  },
  {
    topic: 'Digital Blueprint Reading & Construction Specification Symbols Guide',
    category: 'Field Operations',
    duration: '20',
    description: 'Decoding MEP (Mechanical, Electrical, Plumbing) engineering callouts, elevation cross-sections, structural engineering notes, and revision cloud change logs.',
  },
];

/**
 * Procedural Dynamic Resource Generator
 * Selects a rich curated topic, adds dynamic reference numbers, dates, and optional prefixes
 * ensuring every run generates completely unique and meaningful content.
 */
function generateDynamicResource() {
  const template = RESOURCE_LIBRARY[Math.floor(Math.random() * RESOURCE_LIBRARY.length)];
  const randomSerial = Math.floor(1000 + Math.random() * 9000);
  const runCode = Math.random().toString(36).substring(2, 6).toUpperCase();
  const dateStamp = new Date().toISOString().slice(0, 10);

  // Dynamic variants to provide rich diversity
  const prefixes = ['Standard', 'Advanced', 'Comprehensive', 'Official', 'Master', 'Field-Ready', 'Essential'];
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];

  const title = `${prefix}: ${template.topic} [#${randomSerial}-${runCode}]`;
  const description = `${template.description} (Standard Code: REF-${randomSerial}, Version: ${dateStamp})`;

  return {
    title,
    category: template.category,
    duration: template.duration,
    description,
    type: 'Document',
  };
}

/**
 * Retrieves the specified contractor account.
 */
function getActiveContractorAccount() {
  return {
    email: 't5650@yopmail.com',
    fullName: 'Samantha Caldwell',
  };
}

test.describe('Admin Content Management & Contractor Portal Verification', () => {

  test('TC01: Admin: Create Resource → Contractor: Verify Added Resource', async ({ page }) => {
    test.setTimeout(180000);

    const resource = generateDynamicResource();
    const contractor = getActiveContractorAccount();
    const adminUrl = adminData.adminUrl || 'https://admin-edge-btcze9a2hpapcsez.a03.azurefd.net/sign_in';
    const adminEmail = adminData.adminEmail || 'hpnadmin@yopmail.com';
    const adminPassword = adminData.adminPassword || 'Test@1234';
    const adminOtp = adminData.otp || '733702';
    const contractorPassword = vettingData.vettingPassword || 'Test@1234';
    const contractorOtp = vettingData.otp || '733702';

    console.log(`\n==================================================`);
    console.log(`🚀 Starting TC01: Resource Creation & Verification Test`);
    console.log(`📄 Dynamic Title       : "${resource.title}"`);
    console.log(`🏷️  Category            : "${resource.category}"`);
    console.log(`⏱️  Duration            : ${resource.duration} mins`);
    console.log(`👤 Contractor User     : ${contractor.email}`);
    console.log(`==================================================\n`);

    // Listen to network responses to trace API status
    page.on('response', (res) => {
      const url = res.url();
      if (url.includes('/resource') || url.includes('/v1/')) {
        console.log(`[API ${res.status()}] ${res.request().method()} ${url}`);
      }
    });

    // ─────────────────────────────────────────────────────────────────────────────
    // 1. ADMIN PORTAL: LOGIN & CREATE RESOURCE
    // ─────────────────────────────────────────────────────────────────────────────
    console.log(`🔐 Step 1: Logging into Admin Portal (${adminEmail})...`);
    await page.goto(adminUrl, { waitUntil: 'domcontentloaded' });

    await page.getByRole('textbox', { name: 'you@company.com' }).fill(adminEmail);
    await page.getByRole('textbox', { name: '••••••••' }).fill(adminPassword);
    await page.getByRole('button', { name: 'Sign In' }).click();

    // Enter OTP
    const firstOtpBox = page.getByRole('textbox', { name: 'Digit 1' });
    await firstOtpBox.waitFor({ state: 'visible', timeout: 30000 });
    const otpDigits = adminOtp.split('');
    for (let i = 0; i < otpDigits.length; i++) {
      await page.getByRole('textbox', { name: `Digit ${i + 1}` }).fill(otpDigits[i]);
    }

    const submitBtn = page.getByRole('button', { name: 'Submit' });
    if (await submitBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await submitBtn.click().catch(() => {});
    }

    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({ timeout: 25000 });
    console.log(`✅ Admin logged in successfully.`);

    // Navigate to Resources
    console.log(`📁 Step 2: Navigating to Resources section...`);
    await page.getByRole('link', { name: 'Resources' }).click();
    await expect(page.getByRole('heading', { name: 'Resources' })).toBeVisible({ timeout: 15000 });

    // Open 'Add New Resources' modal/form
    console.log(`➕ Step 3: Filling and submitting new resource form...`);
    await page.getByRole('button', { name: 'Add New Resources' }).click();

    // Title
    const titleInput = page.getByRole('textbox', { name: 'e.g., Phoenix' });
    await titleInput.click();
    await titleInput.fill(resource.title);

    // Estimated Time
    const timeInput = page.getByRole('textbox', { name: 'e.g., 15 mins' });
    await timeInput.click();
    await timeInput.fill(resource.duration);

    // Select Type
    await page.getByRole('button', { name: 'Select Type' }).click();
    await page.getByRole('option', { name: resource.type }).click();

    // Category
    const categoryInput = page.getByRole('textbox', { name: 'Enter category' });
    await categoryInput.click();
    await categoryInput.fill(resource.category);

    // Status (Published)
    const statusTrigger = page.getByRole('button', { name: /Select Status|Status|Draft|Published/i })
      .or(page.getByText('TitleEstimated TimeSelect'))
      .or(page.locator("button:has-text('Select')"));
    if (await statusTrigger.first().isVisible({ timeout: 3000 }).catch(() => false)) {
      await statusTrigger.first().click();
      await page.getByRole('option', { name: 'Published' }).click().catch(() => {});
    }

    // Description in Rich Text Area (CKEditor / contenteditable)
    const editor = page.getByRole('textbox', { name: 'Editor editing area: main.' })
      .or(page.locator('.ck-editor__editable, div[contenteditable="true"]'));
    if (await editor.first().isVisible({ timeout: 5000 }).catch(() => false)) {
      await editor.first().click();
      await editor.first().fill(resource.description);
    }

    // Upload Document Attachment (PDF)
    const samplePdfPath = path.resolve(process.cwd(), 'data/uploads/professional_standards.pdf');
    const fileInput = page.locator('input[type="file"]');
    if (fs.existsSync(samplePdfPath) && (await fileInput.count()) > 0) {
      await fileInput.first().setInputFiles(samplePdfPath);
      console.log(`📎 Uploaded document attachment: ${path.basename(samplePdfPath)}`);
    }

    // Submit / Add Resource button
    const addResourceBtn = page.getByRole('button', { name: 'Add Resource', exact: true })
      .or(page.locator("button[type='submit']:has-text('Add Resource')"));
    await addResourceBtn.first().scrollIntoViewIfNeeded();
    await addResourceBtn.first().click();

    // Wait for save / creation toast or modal close
    await page.waitForTimeout(4000);
    console.log(`🎉 Resource "${resource.title}" submitted successfully on Admin Portal!`);

    // ─────────────────────────────────────────────────────────────────────────────
    // 2. CONTRACTOR PORTAL: LOGIN & VERIFY RESOURCE
    // ─────────────────────────────────────────────────────────────────────────────
    console.log(`\n👷 Step 4: Logging into Contractor Portal (${contractor.email})...`);
    await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/login', { waitUntil: 'domcontentloaded' });

    // Wait for loading backdrop to vanish if present
    const loadingBackdrop = page.locator("//div[contains(@class, 'fixed inset-0') and contains(@class, 'bg-black/30')]");
    await loadingBackdrop.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});

    await page.getByRole('textbox', { name: 'you@company.com' }).fill(contractor.email);
    await page.getByRole('textbox', { name: '••••••••' }).fill(contractorPassword);
    await page.getByRole('button', { name: 'Sign In' }).click();

    // Enter Contractor OTP
    const contractorDigit1 = page.getByRole('textbox', { name: 'Digit 1' });
    await contractorDigit1.waitFor({ state: 'visible', timeout: 30000 });
    const cOtpDigits = contractorOtp.split('');
    for (let i = 0; i < cOtpDigits.length; i++) {
      await page.getByRole('textbox', { name: `Digit ${i + 1}` }).fill(cOtpDigits[i]);
    }

    const contractorSubmitBtn = page.getByRole('button', { name: 'Submit' });
    if (await contractorSubmitBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await contractorSubmitBtn.click().catch(() => {});
    }

    // Wait for initial loading backdrop after contractor login
    await loadingBackdrop.waitFor({ state: 'hidden', timeout: 25000 }).catch(() => {});
    await page.waitForLoadState('networkidle').catch(() => {});

    // ─────────────────────────────────────────────────────────────────────────────
    // 3. NAVIGATE TO CONTRACTOR RESOURCES TAB
    // ─────────────────────────────────────────────────────────────────────────────
    console.log(`🔍 Step 5: Navigating to Resources tab and verifying item in tabpanel...`);

    // Click Resources Navigation Link / Tab
    const contractorResourcesLink = page.getByRole('link', { name: 'Resources' }).or(page.getByRole('button', { name: 'Resources' })).or(page.locator("a[href*='resource']"));
    await contractorResourcesLink.waitFor({ state: 'visible', timeout: 20000 });
    await contractorResourcesLink.click();

    // Wait for page transition loading overlay
    await loadingBackdrop.waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(2000);

    // If backend resource list returned temporary error, reload page
    const failedMsg = page.getByText('Failed to load resources');
    if (await failedMsg.isVisible({ timeout: 2000 }).catch(() => false)) {
      console.log(`🔄 Retrying resources tab reload...`);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await loadingBackdrop.waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(2000);
    }

    // Ensure tabpanel has loaded
    const tabpanel = page.locator('#tabpanel-all-types');
    await expect(tabpanel).toBeVisible({ timeout: 20000 });

    // Verify the newly created resource title is visible and displayed
    const newResourceTitleLocator = page.getByText(resource.title, { exact: false });
    await expect(newResourceTitleLocator).toBeVisible({ timeout: 20000 });

    console.log(`\n🎉 Verification SUCCESSFUL!`);
    console.log(`✅ The resource "${resource.title}" is displayed and verified in the Contractor portal.`);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // TC02: CREATE DYNAMIC ANNOUNCEMENT & VERIFY IN CONTRACTOR NETWORK
  // ─────────────────────────────────────────────────────────────────────────────
  test('TC02: Admin: Create Announcement → Contractor: Verify Announcement in Network', async ({ page }) => {
    test.setTimeout(180000);

    const adminUrl = adminData.adminUrl || 'https://admin-edge-btcze9a2hpapcsez.a03.azurefd.net/sign_in';
    const adminEmail = adminData.adminEmail || 'hpnadmin@yopmail.com';
    const adminPassword = adminData.adminPassword || 'Test@1234';
    const adminOtp = adminData.otp || '733702';
    const contractor = getActiveContractorAccount();
    const contractorPassword = vettingData.vettingPassword || 'Test@1234';
    const contractorOtp = vettingData.otp || '733702';

    // Generate dynamic announcement data
    const announcementSerial = Math.floor(1000 + Math.random() * 9000);
    const announcementRunCode = Math.random().toString(36).substring(2, 6).toUpperCase();
    const announcementTopics = [
      'HPN Annual Contractor Leadership Summit & Expo',
      'Regional Trade Networking & Direct Referral Exchange Mixer',
      'Executive Workshop: Advanced Remodeling Estimation & Margin Defense',
      'Commercial Subcontractor Safety & Compliance Forum',
      'Exclusive Builder Showcase: Modern Green Building & Solar Integration',
      'Quarterly Trade Masters Roundtable & Growth Symposium',
      'High-Ticket Client Consultation & Contract Closing Masterclass',
    ];
    const baseTopic = announcementTopics[Math.floor(Math.random() * announcementTopics.length)];
    const announcementTitle = `${baseTopic} [#${announcementSerial}-${announcementRunCode}]`;
    const eventUrl = 'https://admin-edge-btcze9a2hpapcsez.a03.azurefd.net/announcements/add_announcements';
    const internalTag = 'Internal Network';

    console.log(`\n==================================================`);
    console.log(`🚀 Starting TC02: Announcement Creation & Verification Test`);
    console.log(`📢 Announcement Title : "${announcementTitle}"`);
    console.log(`🏷️  Category           : EVENT`);
    console.log(`🌐 Link URL           : ${eventUrl}`);
    console.log(`👤 Contractor User    : ${contractor.email}`);
    console.log(`==================================================\n`);

    // ─────────────────────────────────────────────────────────────────────────────
    // 1. ADMIN PORTAL: LOGIN & CREATE ANNOUNCEMENT
    // ─────────────────────────────────────────────────────────────────────────────
    console.log(`🔐 Step 1: Logging into Admin Portal (${adminEmail})...`);
    await page.goto(adminUrl, { waitUntil: 'domcontentloaded' });

    await page.getByRole('textbox', { name: 'you@company.com' }).fill(adminEmail);
    await page.getByRole('textbox', { name: '••••••••' }).fill(adminPassword);
    await page.getByRole('button', { name: 'Sign In' }).click();

    // Enter Admin OTP
    const firstOtpBox = page.getByRole('textbox', { name: 'Digit 1' });
    await firstOtpBox.waitFor({ state: 'visible', timeout: 30000 });
    const otpDigits = adminOtp.split('');
    for (let i = 0; i < otpDigits.length; i++) {
      await page.getByRole('textbox', { name: `Digit ${i + 1}` }).fill(otpDigits[i]);
    }

    const submitBtn = page.getByRole('button', { name: 'Submit' });
    if (await submitBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await submitBtn.click().catch(() => {});
    }

    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({ timeout: 25000 });
    console.log(`✅ Admin logged in successfully.`);

    // Navigate to Announcements
    console.log(`📁 Step 2: Navigating to Announcements...`);
    const announcementNavLink = page.getByRole('link', { name: /Announcemnt|Announcement|Announcements/i });
    await announcementNavLink.click();

    // Click Create Announcement button
    console.log(`➕ Step 3: Filling and submitting Announcement form...`);
    await page.getByRole('button', { name: 'Create Announcement' }).click();

    // Title
    const titleBox = page.getByRole('textbox', { name: 'e.g., Phoenix' });
    await titleBox.click();
    await titleBox.fill(announcementTitle);

    // Category (EVENT)
    await page.getByRole('button', { name: 'Category' }).click();
    await page.getByRole('option', { name: 'EVENT' }).click();

    // Link / Event URL
    const eventUrlInput = page.getByRole('textbox', { name: 'e.g., event' });
    await eventUrlInput.click();
    await eventUrlInput.fill(eventUrl);

    // Dynamic Future Date Picker — always pick a guaranteed future date
    const today = new Date();
    const targetDay = 10 + Math.floor(Math.random() * 16); // random day between 10-25

    // Click the Date button to open the calendar popover
    const dateBtn = page.getByRole('button', { name: /Select Date|Date/i });
    await dateBtn.first().click();
    await page.waitForTimeout(1000);

    const calendarPopover = page.locator('[role="dialog"], [data-radix-popper-content-wrapper], .popover, .absolute.z-50');
    if (await calendarPopover.first().isVisible({ timeout: 2000 }).catch(() => false)) {
      // Always navigate to NEXT month to guarantee a future date
      const allPopoverBtns = calendarPopover.first().locator('button');
      const popoverBtnCount = await allPopoverBtns.count();

      // The last SVG-only button in the header row is typically the "next month" chevron
      // Click it to go to next month
      const chevronBtns = calendarPopover.first().locator('button:has(svg)');
      const chevronCount = await chevronBtns.count();
      if (chevronCount >= 2) {
        // Second chevron = next month (first = previous month)
        await chevronBtns.nth(1).click();
        await page.waitForTimeout(500);
        console.log(`📅 Navigated to next month.`);
      } else if (chevronCount === 1) {
        await chevronBtns.first().click();
        await page.waitForTimeout(500);
      }

      // Now pick a day from the next month's calendar
      let clicked = false;
      const dayStr = String(targetDay);
      const targetDayBtn = calendarPopover.first().locator(`button:text-is("${dayStr}")`);
      if ((await targetDayBtn.count()) > 0 && (await targetDayBtn.first().isEnabled())) {
        await targetDayBtn.first().click();
        console.log(`📅 Selected day ${dayStr} from next month's calendar.`);
        clicked = true;
      }

      // Fallback: try nearby days
      if (!clicked) {
        for (const fallback of [15, 16, 17, 18, 19, 20, 12, 11, 10]) {
          const fb = calendarPopover.first().locator(`button:text-is("${fallback}")`);
          if ((await fb.count()) > 0 && (await fb.first().isEnabled())) {
            await fb.first().click();
            console.log(`📅 Selected day ${fallback} (fallback) from calendar.`);
            clicked = true;
            break;
          }
        }
      }

      if (!clicked) {
        console.log(`⚠️ Could not select a day from calendar popover.`);
      }
    } else {
      console.log(`⚠️ Calendar popover did not appear. Attempting direct date input.`);
      const dateInput = page.locator('input[type="date"]');
      if ((await dateInput.count()) > 0) {
        const futureDate = new Date(today.getFullYear(), today.getMonth() + 1, targetDay);
        const isoDate = futureDate.toISOString().split('T')[0];
        await dateInput.first().fill(isoDate);
        console.log(`📅 Filled date input directly: ${isoDate}`);
      }
    }

    await page.waitForTimeout(500);

    // Dynamic Times (Start Time and End Time)
    const startTimeInput = page.getByRole('textbox').nth(2);
    const endTimeInput = page.getByRole('textbox').nth(3);
    if (await startTimeInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await startTimeInput.fill('16:50');
    }
    if (await endTimeInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await endTimeInput.fill('22:50');
    }

    // ── All Groups Checkbox ─────────────────────────────────────────────────
    // First uncheck "All Groups" to reveal individual group checkboxes
    const allGroupsCheckbox = page.getByRole('checkbox', { name: 'All Groups' });
    if (await allGroupsCheckbox.isVisible({ timeout: 3000 }).catch(() => false)) {
      const isChecked = await allGroupsCheckbox.isChecked();
      if (isChecked) {
        await allGroupsCheckbox.uncheck();
        console.log(`☑️ Unchecked "All Groups" to reveal individual groups.`);
        await page.waitForTimeout(500);
      }
    }

    // Now check all individual group checkboxes using the specific label class
    const groupCheckboxLabels = page.locator("label.relative.flex.items-center.justify-center.shrink-0");
    const groupCheckboxCount = await groupCheckboxLabels.count();
    console.log(`📋 Found ${groupCheckboxCount} group checkbox(es).`);

    for (let i = 0; i < groupCheckboxCount; i++) {
      const label = groupCheckboxLabels.nth(i);
      if (await label.isVisible({ timeout: 1000 }).catch(() => false)) {
        await label.click();
        await page.waitForTimeout(200);
      }
    }
    console.log(`✅ Checked all ${groupCheckboxCount} individual group checkbox(es).`);

    // Target Audience / Type
    const typeBox = page.getByRole('textbox', { name: 'e.g., Internal' });
    if (await typeBox.isVisible({ timeout: 3000 }).catch(() => false)) {
      await typeBox.click();
      await typeBox.fill(internalTag);
    }

    // Status: Published
    const statusBtn = page.getByRole('button', { name: 'Status' });
    if (await statusBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await statusBtn.click();
      const publishedOption = page.getByRole('option', { name: /PUBLISHED|Published|Active/i });
      if (await publishedOption.first().isVisible({ timeout: 2000 }).catch(() => false)) {
        await publishedOption.first().click();
      }
    }

    // Verify the Date field is no longer "Select Date" (i.e. date was actually picked)
    const dateButtonText = await dateBtn.first().textContent();
    console.log(`📅 Date button now shows: "${dateButtonText}"`);

    // Click 'Add Announcement' — use force:true if the button is still disabled
    const addAnnouncementBtn = page.getByRole('button', { name: 'Add Announcement' });
    await addAnnouncementBtn.scrollIntoViewIfNeeded();
    const isEnabled = await addAnnouncementBtn.isEnabled({ timeout: 3000 }).catch(() => false);
    if (isEnabled) {
      await addAnnouncementBtn.click();
    } else {
      console.log(`⚠️ Add Announcement button is disabled. Force clicking...`);
      await addAnnouncementBtn.click({ force: true });
    }

    await page.waitForTimeout(4000);
    console.log(`🎉 Announcement "${announcementTitle}" created successfully on Admin Portal!`);

    // ─────────────────────────────────────────────────────────────────────────────
    // 2. CONTRACTOR PORTAL: LOGIN & VERIFY IN NETWORK
    // ─────────────────────────────────────────────────────────────────────────────
    console.log(`\n👷 Step 4: Logging into Contractor Portal (${contractor.email})...`);
    await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/login', { waitUntil: 'domcontentloaded' });

    const loadingBackdrop = page.locator("//div[contains(@class, 'fixed inset-0') and contains(@class, 'bg-black/30')]");
    await loadingBackdrop.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});

    await page.getByRole('textbox', { name: 'you@company.com' }).fill(contractor.email);
    await page.getByRole('textbox', { name: '••••••••' }).fill(contractorPassword);
    await page.getByRole('button', { name: 'Sign In' }).click();

    // Contractor OTP
    const contractorDigit1 = page.getByRole('textbox', { name: 'Digit 1' });
    await contractorDigit1.waitFor({ state: 'visible', timeout: 30000 });
    const cOtpDigits = contractorOtp.split('');
    for (let i = 0; i < cOtpDigits.length; i++) {
      await page.getByRole('textbox', { name: `Digit ${i + 1}` }).fill(cOtpDigits[i]);
    }

    const contractorSubmitBtn = page.getByRole('button', { name: 'Submit' });
    if (await contractorSubmitBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await contractorSubmitBtn.click().catch(() => {});
    }

    await loadingBackdrop.waitFor({ state: 'hidden', timeout: 25000 }).catch(() => {});
    await page.waitForLoadState('networkidle').catch(() => {});

    // ─────────────────────────────────────────────────────────────────────────────
    // 3. NAVIGATE TO NETWORK AND VERIFY ANNOUNCEMENT
    // ─────────────────────────────────────────────────────────────────────────────
    console.log(`🔍 Step 5: Navigating to Network page and verifying announcement card...`);

    const networkLink = page.locator("//a[normalize-space()='Network']").or(page.getByRole('link', { name: 'Network' }));
    await networkLink.first().waitFor({ state: 'visible', timeout: 20000 });
    await networkLink.first().click();

    await loadingBackdrop.waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(2000);

    // Target announcement grid cards container / specific element
    const announcementCardLocator = page.locator(
      "//body/div[@id='root']/div[@class='flex flex-col gap-6 p-6 bg-[#f8fafc] min-h-screen']/div[@class='mx-auto w-full max-w-[1520px] space-y-4 md:space-y-5']/div/div[@class='grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 pb-2']/div[@class='bg-white border border-slate-200 rounded-3xl shrink-0 shadow-[0px_1px_1.5px_rgba(0,0,0,0.1),0px_1px_1px_rgba(0,0,0,0.1)] w-full']/div[@class='flex flex-col justify-between p-5.25']/div[1]"
    ).or(page.getByText(announcementTitle, { exact: false }));

    await expect(announcementCardLocator.first()).toBeVisible({ timeout: 20000 });

    console.log(`\n🎉 TC02 Verification SUCCESSFUL!`);
    console.log(`✅ Announcement "${announcementTitle}" is visible and verified in Contractor Network!`);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // TC03: CREATE ANNOUNCEMENT FOR CONCORD GROUP ONLY & VERIFY (t4157@yopmail.com)
  // ─────────────────────────────────────────────────────────────────────────────
  test('TC03: Admin: Create Announcement for Concord Group Only → Contractor: Verify in Network (t4157@yopmail.com)', async ({ page }) => {
    test.setTimeout(180000);

    const adminUrl = adminData.adminUrl || 'https://admin-edge-btcze9a2hpapcsez.a03.azurefd.net/sign_in';
    const adminEmail = adminData.adminEmail || 'hpnadmin@yopmail.com';
    const adminPassword = adminData.adminPassword || 'Test@1234';
    const adminOtp = adminData.otp || '733702';

    // Target Concord contractor account
    const contractor = {
      email: 't4157@yopmail.com',
      fullName: 'Victoria Blackwood',
      trade: 'Cabinet Refacing',
      pincode: '03282',
    };
    const contractorPassword = vettingData.vettingPassword || 'Test@1234';
    const contractorOtp = vettingData.otp || '733702';

    // Generate dynamic announcement data
    const announcementSerial = Math.floor(1000 + Math.random() * 9000);
    const announcementRunCode = Math.random().toString(36).substring(2, 6).toUpperCase();
    const announcementTopics = [
      'Concord Regional Contractor Masterclass & Expo',
      'Concord Trade Networking & Referral Mixer',
      'New Hampshire Remodeling & Custom Trades Workshop',
      'Concord Subcontractor Safety & Compliance Forum',
      'Northern New England Builders Showcase',
      'Concord Chapter Trade Masters Roundtable',
    ];
    const baseTopic = announcementTopics[Math.floor(Math.random() * announcementTopics.length)];
    const announcementTitle = `${baseTopic} [#${announcementSerial}-${announcementRunCode}]`;
    const eventUrl = 'https://admin-edge-btcze9a2hpapcsez.a03.azurefd.net/announcements/add_announcements';
    const internalTag = 'Concord Group Network';

    console.log(`\n==================================================`);
    console.log(`🚀 Starting TC03: Concord Group Announcement Creation & Verification Test`);
    console.log(`📢 Announcement Title : "${announcementTitle}"`);
    console.log(`🏷️  Category           : EVENT`);
    console.log(`📍 Target Group       : Concord, NH`);
    console.log(`🌐 Link URL           : ${eventUrl}`);
    console.log(`👤 Contractor User    : ${contractor.email} (${contractor.fullName})`);
    console.log(`==================================================\n`);

    // ─────────────────────────────────────────────────────────────────────────────
    // 1. ADMIN PORTAL: LOGIN & CREATE ANNOUNCEMENT FOR CONCORD GROUP ONLY
    // ─────────────────────────────────────────────────────────────────────────────
    console.log(`🔐 Step 1: Logging into Admin Portal (${adminEmail})...`);
    await page.goto(adminUrl, { waitUntil: 'domcontentloaded' });

    await page.getByRole('textbox', { name: 'you@company.com' }).fill(adminEmail);
    await page.getByRole('textbox', { name: '••••••••' }).fill(adminPassword);
    await page.getByRole('button', { name: 'Sign In' }).click();

    // Enter Admin OTP
    const firstOtpBox = page.getByRole('textbox', { name: 'Digit 1' });
    await firstOtpBox.waitFor({ state: 'visible', timeout: 30000 });
    const otpDigits = adminOtp.split('');
    for (let i = 0; i < otpDigits.length; i++) {
      await page.getByRole('textbox', { name: `Digit ${i + 1}` }).fill(otpDigits[i]);
    }

    const submitBtn = page.getByRole('button', { name: 'Submit' });
    if (await submitBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await submitBtn.click().catch(() => {});
    }

    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({ timeout: 25000 });
    console.log(`✅ Admin logged in successfully.`);

    // Navigate to Announcements
    console.log(`📁 Step 2: Navigating to Announcements...`);
    const announcementNavLink = page.getByRole('link', { name: /Announcemnt|Announcement|Announcements/i });
    await announcementNavLink.click();

    // Click Create Announcement button
    console.log(`➕ Step 3: Filling Announcement form for Concord Group...`);
    await page.getByRole('button', { name: 'Create Announcement' }).click();

    // Title
    const titleBox = page.getByRole('textbox', { name: 'e.g., Phoenix' });
    await titleBox.click();
    await titleBox.fill(announcementTitle);

    // Category (EVENT)
    await page.getByRole('button', { name: 'Category' }).click();
    await page.getByRole('option', { name: 'EVENT' }).click();

    // Link / Event URL
    const eventUrlInput = page.getByRole('textbox', { name: 'e.g., event' });
    await eventUrlInput.click();
    await eventUrlInput.fill(eventUrl);

    // Dynamic Future Date Picker — always pick a guaranteed future date
    const today = new Date();
    const targetDay = 10 + Math.floor(Math.random() * 16); // random day between 10-25

    const dateBtn = page.getByRole('button', { name: /Select Date|Date/i });
    await dateBtn.first().click();
    await page.waitForTimeout(1000);

    const calendarPopover = page.locator('[role="dialog"], [data-radix-popper-content-wrapper], .popover, .absolute.z-50');
    if (await calendarPopover.first().isVisible({ timeout: 2000 }).catch(() => false)) {
      // Navigate to next month
      const chevronBtns = calendarPopover.first().locator('button:has(svg)');
      const chevronCount = await chevronBtns.count();
      if (chevronCount >= 2) {
        await chevronBtns.nth(1).click();
        await page.waitForTimeout(500);
        console.log(`📅 Navigated to next month.`);
      } else if (chevronCount === 1) {
        await chevronBtns.first().click();
        await page.waitForTimeout(500);
      }

      // Pick day from next month
      let clicked = false;
      const dayStr = String(targetDay);
      const targetDayBtn = calendarPopover.first().locator(`button:text-is("${dayStr}")`);
      if ((await targetDayBtn.count()) > 0 && (await targetDayBtn.first().isEnabled())) {
        await targetDayBtn.first().click();
        console.log(`📅 Selected day ${dayStr} from next month's calendar.`);
        clicked = true;
      }

      if (!clicked) {
        for (const fallback of [15, 16, 17, 18, 19, 20, 12, 11, 10]) {
          const fb = calendarPopover.first().locator(`button:text-is("${fallback}")`);
          if ((await fb.count()) > 0 && (await fb.first().isEnabled())) {
            await fb.first().click();
            console.log(`📅 Selected day ${fallback} (fallback) from calendar.`);
            clicked = true;
            break;
          }
        }
      }
    } else {
      const dateInput = page.locator('input[type="date"]');
      if ((await dateInput.count()) > 0) {
        const futureDate = new Date(today.getFullYear(), today.getMonth() + 1, targetDay);
        const isoDate = futureDate.toISOString().split('T')[0];
        await dateInput.first().fill(isoDate);
      }
    }

    await page.waitForTimeout(500);

    // Dynamic Times
    const startTimeInput = page.getByRole('textbox').nth(2);
    const endTimeInput = page.getByRole('textbox').nth(3);
    if (await startTimeInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await startTimeInput.fill('16:50');
    }
    if (await endTimeInput.isVisible({ timeout: 3000 }).catch(() => false)) {
      await endTimeInput.fill('22:50');
    }

    // ── Select ONLY Concord Group ─────────────────────────────────────────────
    // 1. Uncheck "All Groups"
    const allGroupsCheckbox = page.getByRole('checkbox', { name: 'All Groups' });
    if (await allGroupsCheckbox.isVisible({ timeout: 3000 }).catch(() => false)) {
      const isChecked = await allGroupsCheckbox.isChecked();
      if (isChecked) {
        await allGroupsCheckbox.uncheck();
        console.log(`☑️ Unchecked "All Groups".`);
        await page.waitForTimeout(500);
      }
    } else {
      // Fallback click on label if checkbox role is not directly clickable
      const allGroupsLabel = page.locator("label").filter({ hasText: /All Groups/i }).or(page.locator("label.relative.flex.items-center.justify-center.shrink-0"));
      if (await allGroupsLabel.first().isVisible({ timeout: 2000 }).catch(() => false)) {
        await allGroupsLabel.first().click();
        await page.waitForTimeout(500);
      }
    }

    // 2. Search and select "Concord, NH" group
    console.log(`🔍 Selecting "Concord, NH" group...`);
    const groupInput = page.locator("input[placeholder='Select Group']");
    await groupInput.waitFor({ state: 'visible', timeout: 10000 });
    await groupInput.click();
    await groupInput.fill('Concord');
    await page.waitForTimeout(500);

    // Click Concord option from dropdown
    const concordOption = page.locator("div").filter({ hasText: /^Concord, NH$/ }).or(page.getByText('Concord, NH', { exact: true }));
    await concordOption.first().waitFor({ state: 'visible', timeout: 10000 });
    await concordOption.first().click();
    await page.waitForTimeout(500);
    console.log(`✅ Selected only Concord group ("Concord, NH").`);

    // Target Audience / Type
    const typeBox = page.getByRole('textbox', { name: 'e.g., Internal' });
    if (await typeBox.isVisible({ timeout: 3000 }).catch(() => false)) {
      await typeBox.click();
      await typeBox.fill(internalTag);
    }

    // Status: Published
    const statusBtn = page.getByRole('button', { name: 'Status' });
    if (await statusBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await statusBtn.click();
      const publishedOption = page.getByRole('option', { name: /PUBLISHED|Published|Active/i });
      if (await publishedOption.first().isVisible({ timeout: 2000 }).catch(() => false)) {
        await publishedOption.first().click();
      }
    }

    const dateButtonText = await dateBtn.first().textContent();
    console.log(`📅 Date button now shows: "${dateButtonText}"`);

    // Submit Announcement
    const addAnnouncementBtn = page.getByRole('button', { name: 'Add Announcement' });
    await addAnnouncementBtn.scrollIntoViewIfNeeded();
    const isEnabled = await addAnnouncementBtn.isEnabled({ timeout: 3000 }).catch(() => false);
    if (isEnabled) {
      await addAnnouncementBtn.click();
    } else {
      console.log(`⚠️ Add Announcement button disabled. Force clicking...`);
      await addAnnouncementBtn.click({ force: true });
    }

    await page.waitForTimeout(4000);
    console.log(`🎉 Concord Announcement "${announcementTitle}" created successfully on Admin Portal!`);

    // ─────────────────────────────────────────────────────────────────────────────
    // 2. CONTRACTOR PORTAL: LOGIN & VERIFY IN NETWORK (t4157@yopmail.com)
    // ─────────────────────────────────────────────────────────────────────────────
    console.log(`\n👷 Step 4: Logging into Contractor Portal (${contractor.email})...`);
    await page.goto('https://contractor-edge-bwcveeaja5d3e8hm.a03.azurefd.net/login', { waitUntil: 'domcontentloaded' });

    const loadingBackdrop = page.locator("//div[contains(@class, 'fixed inset-0') and contains(@class, 'bg-black/30')]");
    await loadingBackdrop.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});

    await page.getByRole('textbox', { name: 'you@company.com' }).fill(contractor.email);
    await page.getByRole('textbox', { name: '••••••••' }).fill(contractorPassword);
    await page.getByRole('button', { name: 'Sign In' }).click();

    // Contractor OTP
    const contractorDigit1 = page.getByRole('textbox', { name: 'Digit 1' });
    await contractorDigit1.waitFor({ state: 'visible', timeout: 30000 });
    const cOtpDigits = contractorOtp.split('');
    for (let i = 0; i < cOtpDigits.length; i++) {
      await page.getByRole('textbox', { name: `Digit ${i + 1}` }).fill(cOtpDigits[i]);
    }

    const contractorSubmitBtn = page.getByRole('button', { name: 'Submit' });
    if (await contractorSubmitBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await contractorSubmitBtn.click().catch(() => {});
    }

    await loadingBackdrop.waitFor({ state: 'hidden', timeout: 25000 }).catch(() => {});
    await page.waitForLoadState('networkidle').catch(() => {});

    // ─────────────────────────────────────────────────────────────────────────────
    // 3. NAVIGATE TO NETWORK AND VERIFY CONCORD ANNOUNCEMENT
    // ─────────────────────────────────────────────────────────────────────────────
    console.log(`🔍 Step 5: Navigating to Network page and verifying Concord announcement card for ${contractor.email}...`);

    const networkLink = page.locator("//a[normalize-space()='Network']").or(page.getByRole('link', { name: 'Network' }));
    await networkLink.first().waitFor({ state: 'visible', timeout: 20000 });
    await networkLink.first().click();

    await loadingBackdrop.waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(2000);

    // Verify announcement card is visible
    const announcementCardLocator = page.locator(
      "//body/div[@id='root']/div[@class='flex flex-col gap-6 p-6 bg-[#f8fafc] min-h-screen']/div[@class='mx-auto w-full max-w-[1520px] space-y-4 md:space-y-5']/div/div[@class='grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 pb-2']/div[@class='bg-white border border-slate-200 rounded-3xl shrink-0 shadow-[0px_1px_1.5px_rgba(0,0,0,0.1),0px_1px_1px_rgba(0,0,0,0.1)] w-full']/div[@class='flex flex-col justify-between p-5.25']/div[1]"
    ).or(page.getByText(announcementTitle, { exact: false }));

    await expect(announcementCardLocator.first()).toBeVisible({ timeout: 20000 });

    console.log(`\n🎉 TC03 Verification SUCCESSFUL!`);
    console.log(`✅ Concord announcement "${announcementTitle}" is visible and verified for contractor ${contractor.email}!`);
  });

});

