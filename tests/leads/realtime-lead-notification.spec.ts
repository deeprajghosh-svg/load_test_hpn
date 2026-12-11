import { test, expect, Page, BrowserContext } from '@playwright/test';
import { LoginPage } from '../../pages/login.page';
import { ReferralLeadPage } from '../../pages/referral-lead.page';
import { attachGuerrillaInbox, checkGuerrillaInbox, waitForOtpFromGuerrillaMail } from '../../utils/guerrilla-mail';

const CONTRACTOR_URL = process.env.CONTRACTOR_URL || 'http://dev-contractor-g9g7fbgjhbh8abdc.a03.azurefd.net';
const PASSWORD = process.env.TEST_PASSWORD || 'Test@1234';

// Same two active Worcester County (01005) accounts as worcester-lead-ui-flow.spec.ts
const SENDER = { email: 'hpkpfrel@guerrillamailblock.com', name: 'Ashley Carlisle' };
const RECEIVER = {
  email: 'ylssgsry@guerrillamailblock.com',
  name: 'Christian Kingsley',
  trade: 'Bathroom Remodeling — One Day',
};

async function login(page: Page, email: string): Promise<void> {
  const loginPage = new LoginPage(page);
  const inbox = await attachGuerrillaInbox(email);
  const existing = await checkGuerrillaInbox(inbox.sidToken).catch(() => []);
  const excludeMailIds = new Set(existing.map((m) => String(m.mail_id)));

  await page.goto(`${CONTRACTOR_URL}/sign_in`, { waitUntil: 'domcontentloaded' });
  await loginPage.fillCredentials(email, PASSWORD);
  const { otp } = await waitForOtpFromGuerrillaMail(inbox.sidToken, {
    timeoutMs: 90000,
    pollIntervalMs: 3000,
    excludeMailIds,
  });
  console.log(`🔑 OTP for ${email}: ${otp}`);
  await loginPage.fillOtp(otp);
  await page.waitForURL(
    (u) => !u.pathname.includes('sign_in') && !u.pathname.includes('login') && !u.pathname.includes('otp'),
    { timeout: 30000 }
  );
  await page.waitForTimeout(2000);
}

/** Text of anything that looks like a notification badge / toast on the page. */
async function notificationSnapshot(page: Page) {
  return page.evaluate(() => {
    const txt = (els: Element[]) => els.map((e) => (e as HTMLElement).innerText.trim()).filter(Boolean);
    const toasts = txt(
      Array.from(
        document.querySelectorAll('[data-sonner-toast], [role="status"], [role="alert"], .Toastify__toast, [class*="toast" i]')
      )
    );
    const header = document.querySelector('header, nav') || document.body;
    const bellButtons = Array.from(header.querySelectorAll('button, a')).filter((b) => {
      const label = `${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''} ${b.getAttribute('href') || ''}`;
      const svg = b.querySelector('svg');
      return /notif|bell/i.test(label) || (svg && /bell/i.test(svg.getAttribute('class') || ''));
    });
    const bells = bellButtons.map((b) => b.outerHTML.replace(/<path[^>]*>/g, '').slice(0, 600));
    return { toasts, bells };
  });
}

test.describe('Real-time lead notification', () => {
  test.setTimeout(420000);

  test('Receiver gets a live notification when Sender creates a referral lead', async ({ browser }) => {
    const ctxB: BrowserContext = await browser.newContext();
    const ctxA: BrowserContext = await browser.newContext();
    const pageB = await ctxB.newPage();
    const pageA = await ctxA.newPage();

    // ── Instrument receiver: websockets, SSE, polling ─────────────────────
    const wsFrames: { t: number; url: string; data: string }[] = [];
    const wsUrls: string[] = [];
    pageB.on('websocket', (ws) => {
      wsUrls.push(ws.url());
      console.log(`🔌 [B] WebSocket opened: ${ws.url()}`);
      ws.on('framereceived', (f) => {
        const data = typeof f.payload === 'string' ? f.payload : f.payload.toString('utf8');
        wsFrames.push({ t: Date.now(), url: ws.url(), data: data.slice(0, 500) });
      });
      ws.on('close', () => console.log(`🔌 [B] WebSocket closed: ${ws.url()}`));
    });
    const bRequests: { t: number; method: string; url: string; type: string }[] = [];
    let bAuth: Record<string, string> = {};
    pageB.on('request', (r) => {
      if (/\/v1\/notifications/.test(r.url())) {
        const h = r.headers();
        if (h['authorization']) bAuth = { authorization: h['authorization'] };
        if (h['cookie']) bAuth.cookie = h['cookie'];
      }
      if (['xhr', 'fetch', 'eventsource', 'websocket'].includes(r.resourceType())) {
        bRequests.push({ t: Date.now(), method: r.method(), url: r.url(), type: r.resourceType() });
      }
    });

    // ── 1. Receiver logs in and parks on dashboard ────────────────────────
    console.log('\n=== 1. Receiver (B) logs in and waits on dashboard ===');
    await login(pageB, RECEIVER.email);
    await pageB.goto(`${CONTRACTOR_URL}/dashboard`, { waitUntil: 'domcontentloaded' });
    await pageB.waitForTimeout(4000);
    const before = await notificationSnapshot(pageB);
    console.log('🔔 [B] Before:', JSON.stringify(before));
    await pageB.screenshot({ path: 'test-results/realtime-B-before.png', fullPage: true });
    const bUrlBefore = pageB.url();
    const API = 'https://weavers-demo-f7d2avbwgffyashh.eastus2-01.azurewebsites.net/v1/notifications';
    const notifApi = async (tag: string) => {
      const c = await pageB.request.get(`${API}/unread-count`, { headers: bAuth });
      const l = await pageB.request.get(`${API}?page=1&limit=5`, { headers: bAuth });
      const lt = await l.text();
      console.log(`🛰️  [B API ${tag}] unread-count ${c.status()}: ${(await c.text()).slice(0, 200)}`);
      console.log(`🛰️  [B API ${tag}] list ${l.status()}: ${lt.slice(0, 700)}`);
      return lt;
    };
    console.log(`🔐 [B] auth captured: ${Object.keys(bAuth).join(',') || 'none'}`);
    await notifApi('before');
    console.log('🧩 [B] header buttons:', await pageB.evaluate(() =>
      Array.from(document.querySelectorAll('header button, nav button, header a[href*="notif"]')).slice(0, 8)
        .map((b) => b.outerHTML.replace(/<path[^>]*>/g, '').slice(0, 250))));

    // ── 2. Sender logs in and creates referral lead for B's trade ─────────
    console.log('\n=== 2. Sender (A) creates referral lead ===');
    await login(pageA, SENDER.email);
    const ref = new ReferralLeadPage(pageA);
    await ref.navigateToCreateReferral();
    const uid = Date.now().toString().slice(-4);
    const framesBeforeCreate = wsFrames.length;
    const reqsBeforeCreate = bRequests.length;
    const [createResp] = await Promise.all([
      pageA
        .waitForResponse((r) => r.request().method() === 'POST' && /lead|referral/i.test(r.url()), { timeout: 30000 })
        .catch(() => null),
      ref.createReferralLead({
        firstName: 'Realtime',
        lastName: `Notif${uid}`,
        phone: `(508) 555-${uid}`,
        email: `rt_${uid}@guerrillamailblock.com`,
        zipCode: '01005',
        trade: RECEIVER.trade,
      }),
    ]);
    const createdAt = Date.now();
    const leadName = `Realtime Notif${uid}`;
    if (createResp) console.log(`📡 [A] Create lead API: ${createResp.status()} ${createResp.url()}`);
    await pageA.screenshot({ path: 'test-results/realtime-A-after-create.png', fullPage: true });

    // ── 3. Watch B WITHOUT reloading ──────────────────────────────────────
    console.log('\n=== 3. Watching receiver (B) for 45s without reload ===');
    let toastSeen: string | null = null;
    let bellChanged: string | null = null;
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline) {
      const snap = await notificationSnapshot(pageB);
      const newToast = snap.toasts.find((t) => !before.toasts.includes(t));
      if (newToast && !toastSeen) {
        toastSeen = newToast;
        console.log(`🍞 [B] Toast after ${Date.now() - createdAt}ms: "${newToast}"`);
        await pageB.screenshot({ path: 'test-results/realtime-B-toast.png', fullPage: true });
      }
      if (JSON.stringify(snap.bells) !== JSON.stringify(before.bells) && !bellChanged) {
        bellChanged = JSON.stringify(snap.bells);
        console.log(`🔔 [B] Bell changed after ${Date.now() - createdAt}ms: ${bellChanged}`);
      }
      if (toastSeen && bellChanged) break;
      await pageB.waitForTimeout(1000);
    }
    expect(pageB.url(), 'receiver page must not have navigated/reloaded').toBe(bUrlBefore);
    await pageB.screenshot({ path: 'test-results/realtime-B-after.png', fullPage: true });

    const newFrames = wsFrames.slice(framesBeforeCreate);
    const newReqs = bRequests.slice(reqsBeforeCreate);
    console.log(`\n📨 [B] WS URLs: ${JSON.stringify(wsUrls)}`);
    console.log(`📨 [B] WS frames after create: ${newFrames.length}`);
    newFrames.slice(0, 15).forEach((f) => console.log(`   +${f.t - createdAt}ms ${f.data}`));
    console.log(`🌐 [B] XHR/fetch after create: ${newReqs.length}`);
    newReqs.slice(0, 25).forEach((r) => console.log(`   +${r.t - createdAt}ms ${r.type} ${r.method} ${r.url}`));

    // Open bell dropdown if any, to see whether lead appears in the list
    const bell = pageB
      .locator('button[aria-label*="otif" i], a[href*="notification" i], button:has(svg[class*="bell" i]), a:has(svg[class*="bell" i])')
      .first();
    const openBell = async (tag: string) => {
      if (!(await bell.isVisible({ timeout: 3000 }).catch(() => false))) {
        console.log(`🔔 [B] (${tag}) bell not found`);
        return;
      }
      const bodyBefore = await pageB.locator('body').innerText();
      await bell.click();
      await pageB.waitForTimeout(2500);
      await pageB.screenshot({ path: `test-results/realtime-B-bell-${tag}.png` });
      const body = await pageB.locator('body').innerText();
      const added = body.split('\n').filter((l) => l.trim() && !bodyBefore.includes(l)).slice(0, 25);
      console.log(`🔔 [B] (${tag}) panel shows lead "${leadName}": ${body.includes(leadName)}`);
      console.log(`🔔 [B] (${tag}) panel text:\n   ${added.join('\n   ')}`);
      await pageB.keyboard.press('Escape');
    };
    const listAfter = await notifApi('after');
    console.log(`🛰️  [B API] list mentions lead "${leadName}": ${listAfter.includes(leadName) || listAfter.includes(`Notif${uid}`)}`);
    await openBell('no-reload');
    console.log(`📨 [B] Notification-ish requests at load: ${JSON.stringify(
      bRequests.filter((r) => /notif|socket|signalr|hub|negotiate|pusher|firebase|ably|sse|events/i.test(r.url)).map((r) => r.url).slice(0, 10)
    )}`);
    await pageB.reload({ waitUntil: 'domcontentloaded' });
    await pageB.waitForTimeout(4000);
    console.log('🔔 [B] After reload:', JSON.stringify(await notificationSnapshot(pageB)));
    await openBell('after-reload');

    const leadInFrames = newFrames.some((f) => /lead|referral|notif/i.test(f.data));
    console.log(
      `\n===== RESULT =====\n toast: ${toastSeen ?? 'NONE'}\n bell change: ${bellChanged ?? 'NONE'}\n ws frames mentioning lead/notif: ${leadInFrames}`
    );

    await ctxA.close();
    await ctxB.close();
    expect(toastSeen || bellChanged || leadInFrames, 'Receiver got no real-time signal within 45s').toBeTruthy();
  });
});
