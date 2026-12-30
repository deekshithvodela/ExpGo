import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function findChromiumExecutable() {
  const cacheDir = path.join(os.homedir(), '.cache', 'ms-playwright');
  for (const candidate of [
    path.join(cacheDir, 'chromium_headless_shell-1248', 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
    path.join(cacheDir, 'chromium_headless_shell-1234', 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
    path.join(cacheDir, 'chromium-1248', 'chrome-linux64', 'chrome'),
    path.join(cacheDir, 'chromium-1234', 'chrome-linux64', 'chrome'),
  ]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Preview server did not start at ${url}`);
}

async function assertNoHorizontalOverflow(page, label) {
  const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflowPx > 0) {
    throw new Error(`Horizontal overflow on ${label}: +${overflowPx}px`);
  }
}

async function assertNoCopyrightLeak(page, screenName) {
  const body = await page.textContent('body');
  if (body?.includes('Deekshith Vodela') || body?.includes('MIT License')) {
    throw new Error(`Copyright notice must NOT appear on ${screenName}`);
  }
}

async function signInSandboxOAuth(page, loginUrl, readyTestId) {
  await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });
  await page.click('[data-testid="google-oauth-btn"]');
  await page.waitForSelector(`[data-testid="${readyTestId}"]`);
}

async function optionalSmokeScreenshot(page, filename) {
  const dir = process.env.SMOKE_SCREENSHOT_DIR;
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, filename) });
}

async function main() {
  const port = 4173;
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    stdio: 'ignore',
    detached: true,
  });

  try {
    await waitForServer(baseUrl);
    const executablePath = findChromiumExecutable();
    const browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });

    const pageErrors = [];
    const consoleErrors = [];

    const context = await browser.newContext({
      viewport: { width: 360, height: 800 },
      geolocation: { latitude: 17.95, longitude: 79.55, accuracy: 15 },
      permissions: ['geolocation'],
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Mobile (360px): Unified 5-Portal Landing -> Admin Topbar Check -> Walk Studio & Map Mode Switch
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="landing-page"]');
    const portalCounts = await page.evaluate(() => ({
      links: document.querySelectorAll('[data-testid^="portal-link-"]').length,
      demos: document.querySelectorAll('[data-testid^="quick-demo-"]').length,
    }));
    if (portalCounts.links !== 5 || portalCounts.demos !== 5) {
      throw new Error(`Expected 5 portal links & demos on Landing, got ${JSON.stringify(portalCounts)}`);
    }
    await assertNoCopyrightLeak(page, 'LandingPage');
    await page.click('[data-testid="quick-demo-admin"]');
    await page.waitForURL('**/admin');

    const topbarOverlap = await page.evaluate(() => {
      const brand = document.querySelector('.plasma-topbar .badge-crimson')?.getBoundingClientRect();
      const net = document.querySelector('[data-testid="network-status-badge"]')?.getBoundingClientRect();
      return Boolean(brand && net && brand.right > net.left - 2);
    });
    if (topbarOverlap) throw new Error('Mobile 360px topbar badges overlapped visually');

    await page.waitForSelector('[data-testid="mobile-admin-launcher"]');
    await assertNoHorizontalOverflow(page, '/admin mobile launcher');
    await page.click('[data-testid="mobile-admin-menu-map"]');
    await page.waitForSelector('.pogo-fullscreen');
    await page.waitForSelector('[data-testid="studio-gps-telemetry"]');

    // Live GPS movement + compass heading cone across overview and 3D modes
    await context.setGeolocation({ latitude: 17.999, longitude: 79.5896, accuracy: 20 });
    await page.click('[data-testid="studio-refresh-gps-btn"]');
    await page.waitForSelector('[data-testid="studio-gps-telemetry"]:has-text("17.99900")');
    await context.setGeolocation({ latitude: 18.00145, longitude: 79.59125, accuracy: 38 });
    await page.click('[data-testid="studio-refresh-gps-btn"]');
    await page.waitForSelector('[data-testid="studio-gps-telemetry"]:has-text("18.00145")');

    await page.click('[data-testid="map-mode-overview-btn"]');
    await page.waitForSelector('[data-testid="overview-delegate-dot"]');
    await page.evaluate(() => {
      const ev = new Event('deviceorientationabsolute');
      Object.defineProperty(ev, 'alpha', { value: 270 });
      Object.defineProperty(ev, 'absolute', { value: true });
      window.dispatchEvent(ev);
    });
    await page.waitForSelector('[data-testid="overview-heading-cone"][data-heading="90"]');
    const dotCoords = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="overview-delegate-dot"]');
      return { lat: el?.getAttribute('data-lat'), lng: el?.getAttribute('data-lng') };
    });
    if (dotCoords.lat !== '18.001450' || dotCoords.lng !== '79.591250') {
      throw new Error(`Expected overview dot at 18.001450, 79.591250; got ${JSON.stringify(dotCoords)}`);
    }
    await page.click('[data-testid="map-mode-pogo-btn"]');
    const hasWebglStage = (await page.locator('[data-testid="pogo-webgl-stage"]').count()) > 0;
    if (hasWebglStage) {
      await page.waitForSelector('[data-testid="avatar-heading-cone"][data-heading="90"]');
      const stageBearingBefore = await page.getAttribute('[data-testid="pogo-webgl-stage"]', 'data-bearing');
      // Dispatch rapid upright gyro updates — character cone must rotate while map bearing stays locked
      await page.evaluate(async () => {
        const send = (alpha, beta, gamma) => {
          const ev = new Event('deviceorientationabsolute');
          Object.defineProperty(ev, 'alpha', { value: alpha });
          Object.defineProperty(ev, 'beta', { value: beta });
          Object.defineProperty(ev, 'gamma', { value: gamma });
          Object.defineProperty(ev, 'absolute', { value: true });
          window.dispatchEvent(ev);
        };
        send(180, 82, 3);
        await new Promise((r) => setTimeout(r, 120));
        send(90, 88, 5);
        await new Promise((r) => setTimeout(r, 120));
        send(90, 88, 5);
      });
      await page.waitForTimeout(450);
      const coneHeadingAfter = Number(
        await page.getAttribute('[data-testid="avatar-heading-cone"]', 'data-heading')
      );
      const stageBearingAfter = await page.getAttribute('[data-testid="pogo-webgl-stage"]', 'data-bearing');
      if (coneHeadingAfter === 90) {
        throw new Error(`Expected character heading cone to turn away from 90° under gyro events; got ${coneHeadingAfter}`);
      }
      if (!stageBearingBefore || stageBearingBefore !== stageBearingAfter) {
        throw new Error(
          `Expected map bearing to stay locked during gyro events; before=${stageBearingBefore}, after=${stageBearingAfter}`
        );
      }
    }

    // Walk Mode: auto-clearing label, single unified scroll sheet, minimize -> expand, sample locations
    await page.click('[data-testid="toggle-panel-survey-btn"]');
    await page.waitForSelector('[data-testid="minimize-walk-btn"]');
    await page.fill('[data-testid="survey-pin-label-input"]', 'Temp Spot #1');
    const dropStart = Date.now();
    await page.click('[data-testid="drop-gps-survey-pin-btn"]');
    await page.waitForSelector('[data-testid="captured-pins-list"]', { timeout: 2500 });
    if ((await page.inputValue('[data-testid="survey-pin-label-input"]')) !== '') {
      throw new Error('Expected survey label input to auto-clear after saving pin');
    }
    if (Date.now() - dropStart > 1500) {
      throw new Error('GPS survey pin drop exceeded 1500ms budget');
    }
    await assertNoHorizontalOverflow(page, 'Mobile Walk Studio');
    const walkScrollOk = await page.evaluate(() => {
      const sheet = document.querySelector('[data-testid="field-gps-recorder"]');
      const pinsList = document.querySelector('[data-testid="captured-pins-list"]');
      return (
        sheet &&
        getComputedStyle(sheet).overflowY === 'auto' &&
        pinsList &&
        getComputedStyle(pinsList).overflowY !== 'auto' &&
        getComputedStyle(pinsList).overflowY !== 'scroll'
      );
    });
    if (!walkScrollOk) throw new Error('Expected single unified scroll sheet in Walk Studio');

    await page.click('[data-testid="clear-survey-draft-btn"]');
    await page.click('[data-testid="minimize-walk-btn"]');
    await page.waitForSelector('[data-testid="walk-minimized-bar"]');
    await page.click('[data-testid="expand-walk-btn"]');
    await page.click('[data-testid="toggle-panel-survey-btn"]');
    await page.click('[data-testid="toggle-panel-locations-btn"]');
    await page.click('[data-testid="load-sample-locations-btn"]');
    await page.waitForSelector('text=Kakatiya Auditorium');
    await page.click('[data-testid="close-campus-map-btn"]');
    await page.click('[data-testid="staff-signout-btn"]');

    // 2. Mobile Delegate Card -> Coarse ±2000m Guard, Indoor Fused/Manual Fallbacks & 3D Skill Center Flow
    await context.setGeolocation({ latitude: 18.0005, longitude: 79.5906, accuracy: 2000 });
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.click('[data-testid="sandbox-delegate-demo-btn"]');
    await page.waitForURL('**/KRITI_DEMO_ANANYA');
    await page.waitForSelector('[data-testid="delegate-experience-page"]');

    // First-visit artwork-only "Choose Your Card" prompt -> persists directly & topbar I/II toggles Style 1 <-> Style 2
    await page.waitForSelector('[data-testid="avatar-onboarding-modal"]');
    const modalText = (await page.textContent('[data-testid="avatar-onboarding-modal"]')) || '';
    if (!modalText.includes('Choose Your Card')) {
      throw new Error(`Expected "Choose Your Card" heading, got: ${modalText}`);
    }
    if (/\b(male|female)\b/i.test(modalText) || /[♂♀]/.test(modalText)) {
      throw new Error(`Expected gender-inclusive card modal without Male/Female/♂/♀, got: ${modalText}`);
    }
    await page.click('[data-testid="avatar-choice-female"]');
    await page.waitForSelector('[data-testid="avatar-onboarding-modal"]', { state: 'detached' });
    await page.waitForSelector('[data-testid="avatar-switch-btn"][aria-label*="Style 2"]');
    const switchText = (await page.textContent('[data-testid="avatar-switch-btn"]')) || '';
    if (/[♂♀]/.test(switchText) || !switchText.includes('I') || !switchText.includes('II')) {
      throw new Error(`Expected neutral I/II toggle pill, got: ${switchText}`);
    }
    if ((await page.locator('.collector-pass-frame [data-testid="avatar-switch-btn"]').count()) !== 0) {
      throw new Error('Expected card toggle to live in navbar, NOT inside collector pass card');
    }
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="delegate-experience-page"]');
    if ((await page.locator('[data-testid="avatar-onboarding-modal"]').count()) !== 0) {
      throw new Error('Expected onboarding card modal to stay closed after saving selection');
    }
    await page.click('[data-testid="avatar-switch-btn"]');
    await page.waitForSelector('[data-testid="avatar-switch-btn"][aria-label*="Style 1"]');
    await page.click('[data-testid="avatar-switch-btn"]');
    await page.waitForSelector('[data-testid="avatar-switch-btn"][aria-label*="Style 2"]');

    await assertNoHorizontalOverflow(page, 'Delegate Card (360px)');
    await page.click('[data-testid="open-campus-map-btn"]');
    await page.waitForSelector('[data-testid="location-permission-prompt"]');
    const coarseBanner = await page.textContent('[data-testid="geofence-status-banner"]');
    if (!coarseBanner || coarseBanner.includes('On KMC Campus') || !coarseBanner.includes('2000')) {
      throw new Error(`Expected coarse ±2000m warning, got: ${coarseBanner}`);
    }
    await page.click('[data-testid="dismiss-gps-prompt-btn"]');
    await page.waitForSelector('text=Basic Map (±2000m)');

    await context.setGeolocation({ latitude: 17.95, longitude: 79.55, accuracy: 15 });
    await page.click('[data-testid="retry-gps-btn"]');
    await page.waitForSelector('[data-testid="open-maps-to-kmc-btn"]');

    // Dual-stream Fused fallback when high-accuracy GNSS stalls indoors + manual Set Spot landmark anchor
    for (const scenario of ['fused', 'manual']) {
      const subPage = await context.newPage();
      subPage.on('pageerror', (err) => pageErrors.push(err.message));
      if (scenario === 'fused') {
        await subPage.addInitScript(() => {
          const fakePos = {
            coords: { latitude: 18.00228, longitude: 79.59122, accuracy: 28, altitude: null, altitudeAccuracy: null, heading: null, speed: null },
            timestamp: Date.now(),
          };
          navigator.geolocation.watchPosition = (ok, _err, opts) => {
            if (opts?.enableHighAccuracy) return 9991;
            setTimeout(() => ok(fakePos), 25);
            return 9992;
          };
          navigator.geolocation.getCurrentPosition = (ok, _err, opts) => {
            if (!opts?.enableHighAccuracy) setTimeout(() => ok(fakePos), 15);
          };
          navigator.geolocation.clearWatch = () => { };
        });
      } else {
        await subPage.addInitScript(() => {
          navigator.geolocation.watchPosition = () => 9993;
          navigator.geolocation.getCurrentPosition = () => { };
          navigator.geolocation.clearWatch = () => { };
        });
      }
      await subPage.goto(baseUrl, { waitUntil: 'domcontentloaded' });
      await subPage.click('[data-testid="sandbox-delegate-demo-btn"]');
      await subPage.click('[data-testid="open-campus-map-btn"]');
      if (scenario === 'fused') {
        await subPage.waitForSelector('[data-testid="geofence-status-banner"]:has-text("Wi-Fi/Fused ±28m")');
      } else {
        await subPage.click('[data-testid="toggle-manual-anchor-btn"]');
        await subPage.click('[data-testid="manual-anchor-kakatiya-auditorium"]');
        await subPage.waitForSelector('[data-testid="geofence-status-banner"]:has-text("Pinned at Kakatiya Auditorium")');
      }
      await subPage.close();
    }

    if ((await page.locator('[data-testid="pogo-center-orb"]').count()) !== 0) {
      throw new Error('Expected Pokeball orb to be removed');
    }

    if ((await page.locator('[data-testid="map-nav-target-select"]').count()) !== 0) {
      throw new Error('Expected top building selection dropdown to be removed');
    }
    // Bottom-right 8 Buildings drawer -> verify compact 8-building list & Google Maps 3-state sheet
    await page.click('[data-testid="pogo-radar-trigger-btn"]');
    await page.waitForSelector('[data-testid="pogo-radar-drawer"]');
    const radarItems = await page.$$eval('[data-testid="pogo-radar-drawer"] button.pogo-radar-row', (els) =>
      els.map((el) => el.textContent?.trim() ?? '')
    );
    if (radarItems.length !== 8) {
      throw new Error(`Expected 8 buildings in radar drawer, got: ${JSON.stringify(radarItems)}`);
    }
    for (const txt of radarItems) {
      if (/gym|mgmss|speciality|pmssy|nursing|tb|guest|hostel|dissection|anatomy/i.test(txt)) {
        throw new Error(`Excluded item leaked into radar drawer: ${txt}`);
      }
    }
    await page.click('[data-testid="radar-building-main-building"]');
    await page.waitForSelector('[data-testid="inapp-turn-banner"]');
    await page.waitForSelector('[data-testid="building-directions-steps"]');
    if ((await page.locator('[data-testid="simulate-walk-step-btn"]').count()) !== 0) {
      throw new Error('Expected Step simulator button to be removed');
    }
    // Google Maps 3-state sheet: Expanded -> Hide -> Minimized (preserves route!) -> Restore -> End
    await page.click('[data-testid="toggle-directions-steps-btn"]');
    await page.click('[data-testid="toggle-turn-collapse-btn"]');
    if ((await page.locator('[data-testid="inapp-turn-banner"]').count()) === 0) {
      throw new Error('Collapsing directions must keep top next-turn pill active');
    }
    await page.click('[data-testid="pogo-radar-trigger-btn"]');
    await page.click('[data-testid="toggle-directions-steps-btn"]');
    await page.waitForSelector('[data-testid="building-directions-steps"]');
    await assertNoHorizontalOverflow(page, 'Directions Expanded Sheet (360px)');
    await page.click('[data-testid="toggle-directions-steps-btn"]');
    if ((await page.$$('a[href*="google.com/maps/dir"]')).length > 0) {
      throw new Error('Unexpected external Google Maps link found');
    }
    await page.click('[data-testid="end-route-btn"]');
    if ((await page.locator('[data-testid="inapp-turn-banner"]').count()) !== 0) {
      throw new Error('Expected explicit End button to clear active route');
    }
    // Dismissible geofence banner (X)
    await page.click('[data-testid="dismiss-geofence-banner-btn"]');
    if ((await page.locator('[data-testid="geofence-status-banner"]').count()) !== 0) {
      throw new Error('Expected X button to dismiss geofence status banner');
    }

    // Skill Center multi-floor selector + room browser (no indoor directions) + North snap
    await page.click('[data-testid="toggle-skillcenter-floors-btn"]');
    await page.waitForSelector('[data-testid="indoor-floor-selector"]');
    if (hasWebglStage) {
      await page.click('[data-testid="indoor-poi-poi-g-lift"]');
      await page.waitForSelector('[data-testid="indoor-room-inspector"]:has-text("Working Lift (G)")');
      await page.click('[data-testid="inspector-jump-floor-2"]');
      await page.waitForSelector('[data-testid="indoor-floor-banner"]:has-text("2nd Floor (2F)")');
      await page.click('[data-testid="indoor-poi-poi-2-skilllab"]');
      if ((await page.locator('[data-testid="indoor-route-here-btn"]').count()) !== 0) {
        throw new Error('Expected indoor directions button to be removed');
      }
      await page.click('[data-testid="close-indoor-inspector-btn"]');
    }
    await assertNoHorizontalOverflow(page, 'Indoor Floor Selector (360px)');
    await page.click('[data-testid="toggle-skillcenter-floors-btn"]');
    await page.click('[data-testid="pogo-radar-trigger-btn"]');
    await page.click('[data-testid="radar-building-main-building"]');
    await page.click('[data-testid="map-mode-overview-btn"]');
    await page.waitForSelector('[data-testid="zoomed-out-overview-map"]');
    if ((await page.locator('[data-testid="inapp-turn-banner"]').count()) === 0) {
      throw new Error('Active route failed to persist in Overview mode');
    }
    // 2D mode switch preserves current zoom/location; minimize sheet so Recenter rail is clickable, then fit full campus before clicking Library
    await page.click('[data-testid="inapp-turn-banner"]');
    await page.waitForTimeout(250);
    await page.click('[data-testid="map-recenter-btn"]');
    await page.waitForTimeout(600);
    // Clickable building name tag in overview -> opens card -> Directions shows turn steps
    await page.click('[data-testid="building-tag-library"]');
    await page.waitForSelector('[data-testid="building-nav-card"]:has-text("Library")');
    await page.click('[data-testid="building-directions-btn"]');
    await page.waitForSelector('[data-testid="building-directions-steps"]');
    await page.waitForSelector('[data-testid="route-directions-sheet"]:has-text("Library")');
    const libStepCount = await page.locator('[data-testid="building-directions-steps"] li').count();
    if (libStepCount > 5) {
      throw new Error(`Expected concise Library directions (<= 5 steps), got ${libStepCount}`);
    }

    // 3. Unauthorized OAuth Reset & Operational Staff Portals (Hospitality, Food, Attendance, Gamification)
    await page.goto(`${baseUrl}/hospitality/login`, { waitUntil: 'domcontentloaded' });
    await page.click('[data-testid="toggle-sandbox-auth-tests"]');
    await page.click('[data-testid="test-unauthorized-oauth-btn"]');
    await page.waitForSelector('[data-testid="unauthorized-email-screen"]:has-text("outsider@gmail.com")');
    await page.click('[data-testid="use-another-account-btn"]');
    await page.click('[data-testid="google-oauth-btn"]');
    await page.waitForSelector('[data-testid="hospitality-page"]');
    await page.fill('[data-testid="unassigned-hash-search-input"]', 'UNASSIGNED_01');
    await page.click('[data-testid="unassigned-hash-search-btn"]');
    await page.waitForSelector('[data-testid="pick-unassigned-KRITI_UNASSIGNED_01"]');
    await page.click('[data-testid="staff-signout-btn"]');

    await signInSandboxOAuth(page, `${baseUrl}/food/login`, 'catering-page');
    await page.fill('[data-testid="manual-qr-input"]', 'KRITI_DEMO_ANANYA');
    await page.click('[data-testid="manual-qr-submit"]');
    await page.click('[data-testid="catering-redeem-btn"]');
    await page.waitForSelector('[data-testid="catering-result-card"]');
    await page.fill('[data-testid="manual-qr-input"]', 'KRITI_DEMO_ANANYA');
    await page.click('[data-testid="manual-qr-submit"]');
    await page.waitForSelector('[data-testid="catering-already-redeemed"]');
    await page.click('[data-testid="staff-signout-btn"]');

    await signInSandboxOAuth(page, `${baseUrl}/attendance/login`, 'attendance-page');
    await page.fill('[data-testid="manual-qr-input"]', 'KRITI_DEMO_ANANYA');
    await page.click('[data-testid="manual-qr-submit"]');
    await page.waitForSelector('text=Checked In:');
    await page.click('[data-testid="staff-signout-btn"]');

    await signInSandboxOAuth(page, `${baseUrl}/gamification/login`, 'gamification-desk-page');
    await page.selectOption('[data-testid="gamification-activity-select"]', 'gact-3');
    await page.fill('[data-testid="gamification-seconds-input"]', '18.45');
    await page.fill('[data-testid="manual-qr-input"]', 'KRITI_DEMO_ANANYA');
    await page.click('[data-testid="manual-qr-submit"]');
    await page.waitForSelector('text=Time: 18.45s');
    await page.click('[data-testid="staff-signout-btn"]');

    // 4. Desktop Admin (1280px): Overview 1:1 Tap Alignment, Survey ZIP, Location CRUD, QR Prefix & Stamp Codes
    await page.setViewportSize({ width: 1280, height: 800 });
    await signInSandboxOAuth(page, `${baseUrl}/admin/login`, 'admin-dashboard-page');
    await page.click('[data-testid="admin-tab-map"]');
    await page.click('[data-testid="map-mode-overview-btn"]');
    await page.waitForSelector('[data-testid="zoomed-out-overview-map"]');
    await page.click('[data-testid="toggle-panel-survey-btn"]');
    await page.selectOption('[data-testid="survey-pin-tag-select"]', '');
    await page.setInputFiles('[data-testid="survey-photo-upload-input"]', {
      name: 'tree-photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(SAMPLE_PNG_BASE64, 'base64'),
    });
    await page.fill('[data-testid="survey-pin-label-input"]', '#B14 Tree Test');

    const overviewBox = await page.locator('[data-testid="zoomed-out-overview-map"]').boundingBox();
    const stageBox = await page.locator('.overview-map-stage').boundingBox();
    if (!overviewBox || !stageBox) throw new Error('Missing overview map bounding box');
    const tapX = stageBox.x + stageBox.width * 0.45;
    const tapY = Math.max(stageBox.y + 60, overviewBox.y + 215);
    await page.mouse.click(tapX, tapY);
    if ((await page.locator('[data-testid="add-location-form"]').count()) !== 0) {
      throw new Error('Tapping map in Walk Mode unexpectedly switched to Add Location');
    }
    await page.waitForSelector('[data-testid="picked-coord-marker"]');
    const pinAlignDelta = await page.evaluate(
      ({ expectedX, expectedY }) => {
        const r = document.querySelector('[data-testid="picked-coord-marker"]')?.getBoundingClientRect();
        return r ? { dx: Math.abs(r.left + r.width / 2 - expectedX), dy: Math.abs(r.top + r.height / 2 - expectedY) } : null;
      },
      { expectedX: tapX, expectedY: tapY }
    );
    if (!pinAlignDelta || pinAlignDelta.dx > 4 || pinAlignDelta.dy > 4) {
      throw new Error(`Overview marker misaligned: ${JSON.stringify(pinAlignDelta)}`);
    }
    const [zipDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.click('[data-testid="export-walk-bundle-btn"]'),
    ]);
    if (!zipDownload.suggestedFilename().endsWith('.zip')) {
      throw new Error(`Expected .zip download, got: ${zipDownload.suggestedFilename()}`);
    }
    await page.click('[data-testid="clear-survey-draft-btn"]');
    await page.click('[data-testid="toggle-panel-survey-btn"]');

    await page.mouse.click(stageBox.x + stageBox.width * 0.52, Math.max(stageBox.y + 65, overviewBox.y + 230));
    await page.click('[data-testid="open-add-from-pin-btn"]');
    await page.waitForSelector('[data-testid="add-location-form"]');
    const pickedLat = await page.inputValue('[data-testid="map-loc-lat-input"]');
    if (!pickedLat.startsWith('18.00') && !pickedLat.startsWith('17.99')) {
      throw new Error(`Expected real KMC latitude, got: ${pickedLat}`);
    }
    await page.fill('[data-testid="map-loc-type-input"]', 'Simulation Block');
    await page.setInputFiles('[data-testid="map-icon-file-input"]', {
      name: 'test-icon.png',
      mimeType: 'image/png',
      buffer: Buffer.from(SAMPLE_PNG_BASE64, 'base64'),
    });
    await page.fill('[data-testid="map-loc-name-input"]', 'KMC Library Block');
    await page.click('[data-testid="save-map-location-btn"]');
    await page.waitForSelector('text=Campus location saved to database');
    await page.click('[data-testid="locations-manager-panel"] tr:has-text("KMC Library Block") button:has-text("Delete")');
    await page.waitForSelector('text=Deleted location "KMC Library Block"');
    await assertNoHorizontalOverflow(page, 'Desktop Admin (1280px)');

    // QR custom prefix resolution + reserved prefix guard + Stamp rotation
    await page.click('[data-testid="admin-tab-qr"]');
    await page.fill('[data-testid="admin-qr-tab"] input[type="number"][max="1000"]', '1');
    await page.fill('[data-testid="admin-qr-tab"] form:nth-of-type(2) input:not([type="number"])', 'DAY1LIVE');
    await page.click('[data-testid="admin-qr-tab"] button:has-text("Generate")');
    await page.waitForSelector('text=DAY1LIVE');
    const urlCell = await page.textContent('[data-testid="admin-qr-tab"] table tbody tr:first-child td:nth-child(4)');
    const freshToken = (urlCell ?? '').split('/').filter(Boolean).pop();
    if (!freshToken) throw new Error(`Failed to extract fresh token from: ${urlCell}`);

    await page.goto(`${baseUrl}/pass/${freshToken}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=Unactivated KRITI Card');
    await page.goto(`${baseUrl}/food/not-a-token`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="landing-page"]');

    await page.goto(`${baseUrl}/admin`, { waitUntil: 'domcontentloaded' });
    await page.click('[data-testid="admin-tab-events_stamps"]');
    await page.fill('[data-testid="stamp-code-input-st-explorer"]', 'OLDLEAK1');
    await page.click('[data-testid="stamp-code-save-st-explorer"]');
    await page.waitForSelector('text=Old leaked code invalidated');
    await page.fill('[data-testid="stamp-code-input-st-explorer"]', 'NEWCODE2');
    await page.click('[data-testid="stamp-code-save-st-explorer"]');
    await page.waitForSelector('[data-testid="stamp-code-status-st-explorer"]:has-text("NEWCODE2")');

    // 5. Desktop Delegate Card: Stamp Code Claim + Main Bldg (G) / Sports Aud (G) Cutaways + License Isolation
    await page.goto(`${baseUrl}/KRITI_DEMO_ANANYA`, { waitUntil: 'domcontentloaded' });
    await assertNoCopyrightLeak(page, 'Delegate Pass');
    await page.click('[data-testid="delegate-tab-stamps"]');
    await page.fill('[data-testid="delegate-stamp-code-input"]', 'OLDLEAK1');
    await page.click('[data-testid="delegate-stamp-code-btn"]');
    await page.waitForSelector('text=Invalid or rotated stamp code');
    await page.fill('[data-testid="delegate-stamp-code-input"]', 'NEWCODE2');
    await page.click('[data-testid="delegate-stamp-code-btn"]');
    await page.waitForSelector('text=Unlocked stamp "Campus Explorer"!');

    await page.click('[data-testid="open-campus-map-btn"]');
    await page.waitForSelector('[data-testid="kmc-campus-map"]');
    await optionalSmokeScreenshot(page, 'e2e-campus-31deg-overview.png');

    await page.click('[data-testid="toggle-skillcenter-floors-btn"]');
    await page.click('[data-testid="switch-indoor-main-bldg-btn"]');
    await page.waitForSelector('[data-testid="indoor-floor-banner"]:has-text("Main Building"):has-text("(G)")');
    if ((await page.locator('[data-testid="indoor-floor-selector"] button').count()) !== 1) {
      throw new Error('Expected Ground Floor Only (1 button) for Main Building');
    }
    await optionalSmokeScreenshot(page, 'e2e-mainbldg-ground-cutaway.png');

    await page.click('[data-testid="switch-indoor-skill-center-btn"]');
    if ((await page.locator('[data-testid="indoor-floor-selector"] button').count()) !== 3) {
      throw new Error('Expected 3 floors (2F/1F/G) for Skill Center');
    }

    await page.click('[data-testid="switch-indoor-sports-aud-btn"]');
    await page.waitForSelector('[data-testid="indoor-floor-banner"]:has-text("Sports Auditorium"):has-text("(G)")');
    if ((await page.locator('[data-testid="indoor-route-here-btn"]').count()) !== 0) {
      throw new Error('Unexpected indoor directions button on Sports Auditorium');
    }
    await optionalSmokeScreenshot(page, 'e2e-sports-auditorium-cutaway.png');

    await page.goto(`${baseUrl}/admin`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="admin-dashboard-page"]');
    await assertNoCopyrightLeak(page, 'Admin Dashboard');
    await page.click('[data-testid="staff-signout-btn"]');
    await page.waitForSelector('[data-testid="login-license-notice"]');
    if ((await page.getAttribute('[data-testid="login-copyright-link"]', 'href')) !== 'https://www.linkedin.com/in/deekshithvodela/') {
      throw new Error('Missing or incorrect LinkedIn href on login copyright notice');
    }

    await browser.close();
    if (pageErrors.length > 0 || consoleErrors.length > 0) {
      throw new Error(`Runtime errors: pageErrors=${JSON.stringify(pageErrors)}, consoleErrors=${JSON.stringify(consoleErrors)}`);
    }

    console.log('Playwright E2E optimized smoke verification PASSED (0 console/page errors).');
  } finally {
    if (server.pid) {
      try {
        process.kill(-server.pid, 'SIGTERM');
      } catch {
        server.kill('SIGTERM');
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
