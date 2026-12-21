import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

function findChromiumExecutable() {
  const cacheDir = path.join(os.homedir(), '.cache', 'ms-playwright');
  const candidates = [
    path.join(cacheDir, 'chromium_headless_shell-1248', 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
    path.join(cacheDir, 'chromium_headless_shell-1234', 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
    path.join(cacheDir, 'chromium-1248', 'chrome-linux64', 'chrome'),
    path.join(cacheDir, 'chromium-1234', 'chrome-linux64', 'chrome'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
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
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not start at ${url}`);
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
      viewport: { width: 375, height: 812 },
      geolocation: { latitude: 17.95, longitude: 79.55, accuracy: 15 },
      permissions: ['geolocation'],
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Mobile (360px Samsung Galaxy A55): No Topbar Overlap, 1-Tap Dummy Admin -> Mobile Linktree -> Fullscreen 3D Map Studio
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="landing-page"]');
    const portalCounts = await page.evaluate(() => ({
      links: document.querySelectorAll('[data-testid^="portal-link-"]').length,
      demos: document.querySelectorAll('[data-testid^="quick-demo-"]').length,
    }));
    if (portalCounts.links !== 5 || portalCounts.demos !== 5) {
      throw new Error(`Expected unified 5-portal Landing card, got ${JSON.stringify(portalCounts)}`);
    }
    const landingBody = await page.textContent('body');
    if (landingBody?.includes('Deekshith Vodela') || landingBody?.includes('MIT License')) {
      throw new Error('Copyright notice must NOT appear on LandingPage');
    }
    await page.click('[data-testid="quick-demo-admin"]');
    await page.waitForURL('**/admin');

    // Verify topbar brand badge does not overlap online status badge at 360px width
    const topbarOverlap = await page.evaluate(() => {
      const brand = document.querySelector('.plasma-topbar .badge-crimson')?.getBoundingClientRect();
      const net = document.querySelector('[data-testid="network-status-badge"]')?.getBoundingClientRect();
      if (!brand || !net) return false;
      return brand.right > net.left - 2;
    });
    if (topbarOverlap) throw new Error('Mobile 360px topbar badges overlapped visually');

    await page.waitForSelector('[data-testid="mobile-admin-launcher"]');
    const adminLauncherOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    if (adminLauncherOverflow > 0) {
      throw new Error(`Mobile 360px overflow on /admin launcher: +${adminLauncherOverflow}px`);
    }
    await page.click('[data-testid="mobile-admin-menu-map"]');
    await page.waitForSelector('.pogo-fullscreen');
    await page.waitForSelector('[data-testid="close-campus-map-btn"]');
    await page.waitForSelector('[data-testid="studio-gps-telemetry"]');

    // Verify live GPS tracking moves the campus dot freely across campus (never frozen on initial spot)
    await context.setGeolocation({ latitude: 17.99900, longitude: 79.58960, accuracy: 20 });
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
      throw new Error(`Expected live overview red dot to move to 18.001450, 79.591250; got ${JSON.stringify(dotCoords)}`);
    }
    await page.click('[data-testid="map-mode-pogo-btn"]');
    const hasWebglStage = (await page.locator('[data-testid="pogo-webgl-stage"]').count()) > 0;
    if (hasWebglStage) {
      await page.waitForSelector('[data-testid="avatar-heading-cone"][data-heading="90"]');
    }

    // Test Walk Mode GPS drop latency, auto-clearing label input, single-scroll pin list, Minimize -> Mini-Bar -> Expand, Overlays & 360px overflow
    await page.click('[data-testid="toggle-panel-survey-btn"]');
    await page.waitForSelector('[data-testid="minimize-walk-btn"]');
    await page.fill('[data-testid="survey-pin-label-input"]', 'Temp Spot #1');
    const gpsDropStart = Date.now();
    await page.click('[data-testid="drop-gps-survey-pin-btn"]');
    await page.waitForSelector('[data-testid="captured-pins-list"]', { timeout: 2500 });
    const clearedLabelAfterDrop = await page.inputValue('[data-testid="survey-pin-label-input"]');
    if (clearedLabelAfterDrop !== '') {
      throw new Error(`Expected survey label input to auto-clear after saving pin, got: "${clearedLabelAfterDrop}"`);
    }
    const gpsDropElapsedMs = Date.now() - gpsDropStart;
    if (gpsDropElapsedMs > 1500) {
      throw new Error(`Expected fast GPS pin drop (<1500ms), took ${gpsDropElapsedMs}ms`);
    }
    const walkLayoutCheck = await page.evaluate(() => {
      const sheet = document.querySelector('[data-testid="field-gps-recorder"]');
      const pinsList = document.querySelector('[data-testid="captured-pins-list"]');
      const overflowPx = document.documentElement.scrollWidth - window.innerWidth;
      return {
        overflowPx,
        sheetOverflowY: sheet ? getComputedStyle(sheet).overflowY : null,
        pinsOverflowY: pinsList ? getComputedStyle(pinsList).overflowY : null,
        pinCount: document.querySelector('[data-testid="survey-pins-count"]')?.textContent ?? '',
      };
    });
    if (walkLayoutCheck.overflowPx > 0) {
      throw new Error(`Mobile 360px horizontal overflow in Walk Studio: +${walkLayoutCheck.overflowPx}px`);
    }
    if (walkLayoutCheck.sheetOverflowY !== 'auto' || walkLayoutCheck.pinsOverflowY === 'auto' || walkLayoutCheck.pinsOverflowY === 'scroll') {
      throw new Error(`Expected single unified scroll sheet without nested pin list scroll, got: ${JSON.stringify(walkLayoutCheck)}`);
    }
    if (!walkLayoutCheck.pinCount.includes('1')) {
      throw new Error(`Expected 1 GPS pin dropped on mobile Walk Studio, got: ${walkLayoutCheck.pinCount}`);
    }
    await page.click('[data-testid="clear-survey-draft-btn"]');
    await page.click('[data-testid="minimize-walk-btn"]');
    await page.waitForSelector('[data-testid="walk-minimized-bar"]');
    await page.click('[data-testid="expand-walk-btn"]');
    await page.waitForSelector('[data-testid="field-gps-recorder"]');
    await page.click('[data-testid="toggle-panel-survey-btn"]');
    await page.click('[data-testid="toggle-panel-overlays-btn"]');
    await page.waitForSelector('[data-testid="overlays-panel"]');
    await page.click('[data-testid="toggle-panel-overlays-btn"]');
    // Prepare ±2000m coarse lock near KMC centroid to verify Delegate Card never lies "On KMC Campus" and shows Enable / No thanks
    await context.setGeolocation({ latitude: 18.0005, longitude: 79.5906, accuracy: 2000 });

    await page.waitForSelector('[data-testid="toggle-panel-locations-btn"]');
    // Confirm clean slate starts with 0 locations, load samples inside full-view map HUD
    await page.click('[data-testid="toggle-panel-locations-btn"]');
    await page.waitForSelector('[data-testid="load-sample-locations-btn"]');
    await page.click('[data-testid="load-sample-locations-btn"]');
    await page.waitForSelector('text=Kakatiya Auditorium');
    await page.click('[data-testid="close-campus-map-btn"]');
    await page.waitForSelector('[data-testid="mobile-admin-launcher"]');
    await page.click('[data-testid="staff-signout-btn"]');

    // 2. Mobile Landing Page -> Sample Delegate Demo -> Zero Overflow -> Fullscreen 3D Map + In-App Nav + Off-Campus Button
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="landing-page"]');
    await page.click('[data-testid="sandbox-delegate-demo-btn"]');
    await page.waitForURL('**/KRITI_DEMO_ANANYA');
    await page.waitForSelector('[data-testid="delegate-experience-page"]');
    const delegateCardOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    if (delegateCardOverflow > 0) {
      throw new Error(`Mobile 360px overflow on Delegate Card: +${delegateCardOverflow}px`);
    }
    await page.click('[data-testid="open-campus-map-btn"]');
    await page.waitForSelector('.pogo-fullscreen');
    await page.waitForSelector('[data-testid="geofence-status-banner"]');
    // Coarse ±2000m lock MUST show permission prompt (Enable + No thanks) and NOT claim "On KMC Campus"
    await page.waitForSelector('[data-testid="location-permission-prompt"]');
    const coarseBannerText = await page.textContent('[data-testid="geofence-status-banner"]');
    if (!coarseBannerText || coarseBannerText.includes('On KMC Campus') || !coarseBannerText.includes('2000')) {
      throw new Error(`Expected coarse ±2000m warning (never On KMC Campus), got: ${coarseBannerText}`);
    }
    await page.click('[data-testid="dismiss-gps-prompt-btn"]');
    await page.waitForSelector('text=Basic Map (±2000m)');
    // Switch back to off-campus precise geolocation and verify commute button
    await context.setGeolocation({ latitude: 17.95, longitude: 79.55, accuracy: 15 });
    await page.click('[data-testid="retry-gps-btn"]');
    await page.waitForSelector('[data-testid="open-maps-to-kmc-btn"]');

    // Verify dual-stream Fused fallback resolves even when GNSS (enableHighAccuracy: true) hangs indoors, AND Set Spot indoor override works
    const indoorPage = await context.newPage();
    indoorPage.on('pageerror', (err) => pageErrors.push(err.message));
    await indoorPage.addInitScript(() => {
      const geo = navigator.geolocation;
      const fakePos = {
        coords: { latitude: 18.00228, longitude: 79.59122, accuracy: 28, altitude: null, altitudeAccuracy: null, heading: null, speed: null },
        timestamp: Date.now(),
      };
      geo.watchPosition = (ok, _err, opts) => {
        if (opts && opts.enableHighAccuracy) return 9991;
        setTimeout(() => ok(fakePos), 30);
        return 9992;
      };
      geo.getCurrentPosition = (ok, _err, opts) => {
        if (opts && opts.enableHighAccuracy) return;
        setTimeout(() => ok(fakePos), 20);
      };
      geo.clearWatch = () => {};
    });
    await indoorPage.goto(baseUrl, { waitUntil: 'networkidle' });
    await indoorPage.click('[data-testid="sandbox-delegate-demo-btn"]');
    await indoorPage.click('[data-testid="open-campus-map-btn"]');
    await indoorPage.waitForSelector('[data-testid="geofence-status-banner"]:has-text("Wi-Fi/Fused ±28m")');
    await indoorPage.close();

    // Verify Set Spot indoor landmark anchor when GPS stalls at Gate fallback
    const anchorPage = await context.newPage();
    anchorPage.on('pageerror', (err) => pageErrors.push(err.message));
    await anchorPage.addInitScript(() => {
      navigator.geolocation.watchPosition = () => 9993;
      navigator.geolocation.getCurrentPosition = () => {};
      navigator.geolocation.clearWatch = () => {};
    });
    await anchorPage.goto(baseUrl, { waitUntil: 'networkidle' });
    await anchorPage.click('[data-testid="sandbox-delegate-demo-btn"]');
    await anchorPage.click('[data-testid="open-campus-map-btn"]');
    await anchorPage.waitForSelector('[data-testid="toggle-manual-anchor-btn"]');
    await anchorPage.click('[data-testid="toggle-manual-anchor-btn"]');
    await anchorPage.waitForSelector('[data-testid="manual-anchor-picker"]');
    await anchorPage.click('[data-testid="manual-anchor-kakatiya-auditorium"]');
    await anchorPage.waitForSelector('[data-testid="geofence-status-banner"]:has-text("Pinned at Kakatiya Auditorium")');
    await anchorPage.close();
    // Verify Pokeball center orb removed and avatar core + pulse ring share centered coordinates
    const orbCount = await page.locator('[data-testid="pogo-center-orb"]').count();
    if (orbCount !== 0) throw new Error('Expected Pokeball orb to be removed');
    const avatarAlignment = await page.evaluate(() => {
      const core = document.querySelector('[data-testid="delegate-avatar-core"]');
      const pulse = document.querySelector('.delegate-gps-pulse');
      if (!core || !pulse) return null;
      const c = core.getBoundingClientRect();
      const p = pulse.getBoundingClientRect();
      return {
        dx: Math.abs((c.left + c.width / 2) - (p.left + p.width / 2)),
        dy: Math.abs((c.top + c.height / 2) - (p.top + p.height / 2)),
      };
    });
    if (avatarAlignment && (avatarAlignment.dx > 3 || avatarAlignment.dy > 3)) {
      throw new Error(`Avatar dot drifted from pulse center: ${JSON.stringify(avatarAlignment)}`);
    }

    const firstTargetValue = await page.$eval(
      '[data-testid="map-nav-target-select"] option:nth-child(2)',
      (el) => el.getAttribute('value') ?? ''
    );
    await page.selectOption('[data-testid="map-nav-target-select"]', firstTargetValue);
    await page.waitForSelector('[data-testid="inapp-turn-banner"]');
    const bannerText = await page.textContent('[data-testid="inapp-turn-banner"]');

    // Verify Skill Center Floor Selector (G / 1F / 2F), interactive inspector, Lift floor jump, signage cue & routing on mobile 360px
    await page.click('[data-testid="toggle-skillcenter-floors-btn"]');
    await page.waitForSelector('[data-testid="indoor-floor-selector"]');
    await page.waitForSelector('[data-testid="indoor-floor-banner"]');
    if (hasWebglStage) {
      await page.waitForSelector('[data-testid="indoor-poi-poi-g-lift"]');
      await page.click('[data-testid="indoor-poi-poi-g-lift"]');
      await page.waitForSelector('[data-testid="indoor-room-inspector"]:has-text("Working Lift (G)")');
      await page.click('[data-testid="inspector-jump-floor-2"]');
      await page.waitForSelector('[data-testid="indoor-floor-banner"]:has-text("2nd Floor (2F)")');
      await page.click('[data-testid="indoor-poi-poi-2-skilllab"]');
      await page.waitForSelector('[data-testid="indoor-route-here-btn"]');
      await page.waitForSelector('[data-testid="inspector-route-options"]');
      await page.click('[data-testid="indoor-route-here-btn"]');
      await page.waitForSelector('[data-testid="indoor-signage-cue"]');
      await page.waitForSelector('[data-testid="indoor-route-options"]');
      // Verify stairs prioritized before Lift (last option is Lift)
      const optIds = await page.$$eval('[data-testid^="route-opt-"]', (els) =>
        els.map((el) => el.getAttribute('data-testid') ?? '')
      );
      if (optIds[optIds.length - 1] !== 'route-opt-main-lift' || optIds[0]?.includes('main-lift')) {
        throw new Error(`Expected stairs prioritized before Lift, got: ${JSON.stringify(optIds)}`);
      }
      await page.click('[data-testid="route-opt-stair-fl"]');
      await page.waitForSelector('[data-testid="route-opt-stair-fr"]');
      await page.click('[data-testid="map-orbit-toggle-btn"]');
      await page.click('[data-testid="map-rotate-btn"]');
      const northActive = await page.getAttribute('[data-testid="map-rotate-btn"]', 'class');
      if (!northActive?.includes('active')) {
        throw new Error(`Expected map-rotate-btn to snap North (active), got class=${northActive}`);
      }
      await page.click('[data-testid="map-orbit-toggle-btn"]');
      await page.click('[data-testid="close-indoor-inspector-btn"]');
    }
    await page.click('[data-testid="floor-btn-1"]');
    await page.click('[data-testid="floor-btn-2"]');
    await page.selectOption('[data-testid="map-nav-target-select"]', 'poi-2-lec4');
    await page.waitForSelector('[data-testid="indoor-signage-cue"]');
    await page.waitForSelector('[data-testid="indoor-route-options"]');
    const indoorOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    if (indoorOverflow > 0) {
      throw new Error(`Mobile 360px overflow with Indoor Floor Selector active: +${indoorOverflow}px`);
    }
    await page.click('[data-testid="toggle-skillcenter-floors-btn"]');
    await page.selectOption('[data-testid="map-nav-target-select"]', firstTargetValue);
    if (!bannerText || !bannerText.includes('Total:')) {
      throw new Error(`Expected distance summary in turn banner, got: ${bannerText}`);
    }
    const extLinks = await page.$$('a[href*="google.com/maps/dir"]');
    if (extLinks.length > 0) {
      throw new Error('Unexpected external Google Maps link found on in-app map page');
    }
    await page.click('[data-testid="simulate-walk-step-btn"]');
    await page.click('[data-testid="pogo-radar-trigger-btn"]');
    await page.waitForSelector('[data-testid="pogo-radar-drawer"]');
    await page.click('[data-testid="pogo-radar-trigger-btn"]');
    await page.click('[data-testid="map-mode-overview-btn"]');
    await page.waitForSelector('[data-testid="zoomed-out-overview-map"]');
    const targetVal = await page.$eval('[data-testid="map-nav-target-select"]', (el) => el.value);
    if (targetVal !== firstTargetValue) throw new Error(`Map target failed to persist: ${targetVal}`);

    // 3. Unauthorized Google OAuth Screen -> "Use Another Account" Reset (inside Auth Edge-Case drawer in Sandbox)
    await page.goto(`${baseUrl}/hospitality/login`, { waitUntil: 'networkidle' });
    await page.click('[data-testid="toggle-sandbox-auth-tests"]');
    await page.click('[data-testid="test-unauthorized-oauth-btn"]');
    await page.waitForSelector('[data-testid="unauthorized-email-screen"]');
    const unauthText = await page.textContent('[data-testid="unauthorized-email-screen"]');
    if (!unauthText?.includes('outsider@gmail.com')) {
      throw new Error('Expected outsider@gmail.com on unauthorized screen');
    }
    await page.click('[data-testid="use-another-account-btn"]');
    await page.waitForSelector('[data-testid="google-oauth-btn"]');

    // 3. Hospitality Login (Google OAuth Sandbox) -> Unassigned Hash Search & Assign
    await page.click('[data-testid="google-oauth-btn"]');
    await page.waitForSelector('[data-testid="hospitality-page"]');
    await page.fill('[data-testid="unassigned-hash-search-input"]', 'UNASSIGNED_01');
    await page.click('[data-testid="unassigned-hash-search-btn"]');
    await page.click('[data-testid="pick-unassigned-KRITI_UNASSIGNED_01"]');
    await page.waitForSelector('[data-testid="hospitality-card-status"]');
    await page.fill('[data-testid="delegate-search-input"]', 'Priya');
    await page.click('button:has-text("Search")');
    await page.click('button:has-text("Priya Reddy")');
    await page.click('[data-testid="confirm-assign-btn"]');
    await page.waitForSelector('text=Assigned card');
    await page.click('[data-testid="staff-signout-btn"]');
    await page.waitForURL('**/hospitality/login');

    // 4. Food Coupon Login -> Redeem & Duplicate Check
    await page.goto(`${baseUrl}/food/login`, { waitUntil: 'networkidle' });
    await page.click('[data-testid="google-oauth-btn"]');
    await page.waitForSelector('[data-testid="catering-page"]');
    await page.fill('[data-testid="manual-qr-input"]', 'KRITI_DEMO_ANANYA');
    await page.click('[data-testid="manual-qr-submit"]');
    await page.click('[data-testid="catering-redeem-btn"]');
    await page.waitForSelector('[data-testid="catering-result-card"]');
    await page.fill('[data-testid="manual-qr-input"]', 'KRITI_DEMO_ANANYA');
    await page.click('[data-testid="manual-qr-submit"]');
    await page.waitForSelector('[data-testid="catering-already-redeemed"]');
    await page.click('[data-testid="staff-signout-btn"]');

    // 5. Day-Wise Attendance Login (Venue-Free)
    await page.goto(`${baseUrl}/attendance/login`, { waitUntil: 'networkidle' });
    await page.click('[data-testid="google-oauth-btn"]');
    await page.waitForSelector('[data-testid="attendance-page"]');
    await page.fill('[data-testid="manual-qr-input"]', 'KRITI_DEMO_ANANYA');
    await page.click('[data-testid="manual-qr-submit"]');
    await page.waitForSelector('text=Checked In:');
    await page.click('[data-testid="staff-signout-btn"]');

    // 6. Gamification Login -> Timed Event Record
    await page.goto(`${baseUrl}/gamification/login`, { waitUntil: 'networkidle' });
    await page.click('[data-testid="google-oauth-btn"]');
    await page.waitForSelector('[data-testid="gamification-desk-page"]');
    await page.selectOption('[data-testid="gamification-activity-select"]', 'gact-3');
    await page.fill('[data-testid="gamification-seconds-input"]', '18.45');
    await page.fill('[data-testid="manual-qr-input"]', 'KRITI_DEMO_ANANYA');
    await page.click('[data-testid="manual-qr-submit"]');
    await page.waitForSelector('text=Time: 18.45s');
    await page.click('[data-testid="staff-signout-btn"]');

    // 7. Admin Login (Desktop 1280px Sidebar) -> Collapsible Map Drawers, Icon Upload, Survey Pin, Add & Delete Location
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${baseUrl}/admin/login`, { waitUntil: 'networkidle' });
    await page.click('[data-testid="google-oauth-btn"]');
    await page.waitForSelector('[data-testid="admin-dashboard-page"]');

    await page.click('[data-testid="admin-tab-map"]');
    await page.waitForSelector('[data-testid="toggle-panel-add-btn"]');
    await page.waitForSelector('[data-testid="top-export-bundle-btn"]');
    // Switch to Overview mode cleanly to verify exact 1:1 tap-to-pin coordinate alignment
    await page.click('[data-testid="map-mode-overview-btn"]');
    await page.waitForSelector('[data-testid="zoomed-out-overview-map"]');
    // Walk & Survey: tapping map MUST stay in Walk Mode (never jump back to Add Location), support empty tag, attach photo & export ZIP
    await page.click('[data-testid="toggle-panel-survey-btn"]');
    await page.waitForSelector('[data-testid="field-gps-recorder"]');
    await page.waitForSelector('[data-testid="survey-storage-badge"]');
    await page.waitForSelector('[data-testid="survey-camera-hd-btn"]');
    // Confirm optional empty tag option exists and selects cleanly
    await page.selectOption('[data-testid="survey-pin-tag-select"]', '');
    const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    await page.setInputFiles('[data-testid="survey-photo-upload-input"]', {
      name: 'tree-photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(pngBase64, 'base64'),
    });
    await page.waitForSelector('[data-testid="pending-media-strip"]');
    await page.fill('[data-testid="survey-pin-label-input"]', '#B14 Tree Test');
    const overviewBox = await page.locator('[data-testid="zoomed-out-overview-map"]').boundingBox();
    if (!overviewBox) throw new Error('Missing overview map bounding box');
    const stageBox = await page.locator('.overview-map-stage').boundingBox();
    if (!stageBox) throw new Error('Missing overview map stage bounding box');
    const tapX = stageBox.x + stageBox.width * 0.45;
    const tapY = Math.max(stageBox.y + 60, overviewBox.y + 215);
    await page.mouse.click(tapX, tapY);
    // Confirm we are STILL in Walk & Survey and did NOT jump to add-location-form
    const addFormAfterWalkTap = await page.locator('[data-testid="add-location-form"]').count();
    if (addFormAfterWalkTap !== 0) {
      throw new Error('Bug regression: tapping map in Walk & Survey switched back to Add Location!');
    }
    await page.waitForSelector('[data-testid="picked-coord-marker"]');
    const pinAlignDelta = await page.evaluate(
      ({ expectedX, expectedY }) => {
        const marker = document.querySelector('[data-testid="picked-coord-marker"]');
        if (!marker) return null;
        const r = marker.getBoundingClientRect();
        return {
          dx: Math.abs(r.left + r.width / 2 - expectedX),
          dy: Math.abs(r.top + r.height / 2 - expectedY),
        };
      },
      { expectedX: tapX, expectedY: tapY }
    );
    if (!pinAlignDelta || pinAlignDelta.dx > 4 || pinAlignDelta.dy > 4) {
      throw new Error(`Overview marker misaligned from clicked pixel: ${JSON.stringify(pinAlignDelta)}`);
    }
    await page.waitForSelector('[data-testid="captured-pins-list"]');
    const pinBadge = await page.textContent('[data-testid="survey-pins-count"]');
    if (!pinBadge || !pinBadge.includes('1')) {
      throw new Error(`Expected 1 saved survey pin, got: ${pinBadge}`);
    }
    const [zipDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.click('[data-testid="export-walk-bundle-btn"]'),
    ]);
    if (!zipDownload.suggestedFilename().endsWith('.zip')) {
      throw new Error(`Expected .zip bundle download, got: ${zipDownload.suggestedFilename()}`);
    }
    await page.click('[data-testid="clear-survey-draft-btn"]');

    // Close Walk & Survey, tap map -> shows compact 1-line bar (NO auto popup!), click "+ Save Spot" to open form cleanly
    await page.click('[data-testid="toggle-panel-survey-btn"]');
    await page.mouse.click(stageBox.x + stageBox.width * 0.52, Math.max(stageBox.y + 65, overviewBox.y + 230));
    await page.waitForSelector('[data-testid="map-picked-action-bar"]');
    const autoPopupCount = await page.locator('[data-testid="add-location-form"]').count();
    if (autoPopupCount !== 0) {
      throw new Error('Unexpected auto-popup of Add Location form on map tap');
    }
    await page.click('[data-testid="open-add-from-pin-btn"]');
    await page.waitForSelector('[data-testid="add-location-form"]');
    const pickedLat = await page.inputValue('[data-testid="map-loc-lat-input"]');
    if (!pickedLat.startsWith('18.00') && !pickedLat.startsWith('17.99')) {
      throw new Error(`Expected real KMC latitude near 18.00, got: ${pickedLat}`);
    }
    await page.waitForSelector('[data-testid="capture-gps-btn"]');
    await page.fill('[data-testid="map-loc-type-input"]', 'Simulation Block');
    await page.setInputFiles('[data-testid="map-icon-file-input"]', {
      name: 'test-icon.png',
      mimeType: 'image/png',
      buffer: Buffer.from(pngBase64, 'base64'),
    });
    await page.waitForSelector('[data-testid="map-icon-preview"]');
    await page.fill('[data-testid="map-loc-name-input"]', 'KMC Library Block');
    await page.click('[data-testid="save-map-location-btn"]');
    await page.waitForSelector('text=Campus location saved to database');

    // Verify Locations manager panel opens and can Delete the newly added location cleanly
    await page.waitForSelector('[data-testid="locations-manager-panel"]');
    await page.click('[data-testid="locations-manager-panel"] tr:has-text("KMC Library Block") button:has-text("Delete")');
    await page.waitForSelector('text=Deleted location "KMC Library Block"');

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    if (desktopOverflow) throw new Error('Horizontal overflow detected on desktop viewport (1280px)');

    // 8. Admin QR Tab -> Custom Prefix Route (/pass/<token>), Reserved Prefix Guard & Event-Day Live Lookup
    await page.click('[data-testid="admin-tab-qr"]');
    await page.waitForSelector('[data-testid="qr-live-readiness-note"]');
    await page.waitForSelector('[data-testid="qr-batch-filter-input"]');
    await page.waitForSelector('[data-testid="qr-status-filter-select"]');

    // Generate an emergency Day-1 card via UI and immediately resolve it under a custom 2-segment prefix
    await page.fill('[data-testid="admin-qr-tab"] input[type="number"][max="1000"]', '1');
    await page.fill('[data-testid="admin-qr-tab"] form:nth-of-type(2) input:not([type="number"])', 'DAY1LIVE');
    await page.click('[data-testid="admin-qr-tab"] button:has-text("Generate")');
    await page.waitForSelector('text=DAY1LIVE');
    const firstUrlText = await page.textContent('[data-testid="admin-qr-tab"] table tbody tr:first-child td:nth-child(4)');
    const freshToken = (firstUrlText ?? '').split('/').filter(Boolean).pop();
    if (!freshToken) throw new Error(`Failed to extract fresh token from QR table row: ${firstUrlText}`);

    await page.goto(`${baseUrl}/pass/${freshToken}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('text=Unactivated KRITI Card');

    // Reserved namespace prefix (/food/not-a-token) must redirect to Landing rather than resolving a card
    await page.goto(`${baseUrl}/food/not-a-token`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="landing-page"]');

    // 9. Admin Events & Stamps -> Rotate Stamp Claim Code -> Reject Leaked Old Code -> Claim New Code on Delegate Card
    await page.goto(`${baseUrl}/admin`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="admin-dashboard-page"]');
    await page.click('[data-testid="admin-tab-events_stamps"]');
    await page.waitForSelector('[data-testid="stamp-code-input-st-explorer"]');
    await page.fill('[data-testid="stamp-code-input-st-explorer"]', 'OLDLEAK1');
    await page.click('[data-testid="stamp-code-save-st-explorer"]');
    await page.waitForSelector('text=Old leaked code invalidated');
    await page.fill('[data-testid="stamp-code-input-st-explorer"]', 'NEWCODE2');
    await page.click('[data-testid="stamp-code-save-st-explorer"]');
    await page.waitForSelector('[data-testid="stamp-code-copy-st-explorer"]');
    const stampBadgeText = await page.textContent('[data-testid="stamp-code-status-st-explorer"]');
    if (!stampBadgeText?.includes('NEWCODE2')) {
      throw new Error(`Expected visible stamp claim code NEWCODE2 in badge, got: ${stampBadgeText}`);
    }

    await page.goto(`${baseUrl}/KRITI_DEMO_ANANYA`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="delegate-stamp-code-input"]');
    await page.fill('[data-testid="delegate-stamp-code-input"]', 'OLDLEAK1');
    await page.click('[data-testid="delegate-stamp-code-btn"]');
    await page.waitForSelector('text=Invalid or rotated stamp code');
    await page.fill('[data-testid="delegate-stamp-code-input"]', 'NEWCODE2');
    await page.click('[data-testid="delegate-stamp-code-btn"]');
    await page.waitForSelector('text=Unlocked stamp "Campus Explorer"!');

    // 10. Verify KMC Main Building Ground Floor Only Cutaway, 8-Courtyard Open Slab, & Screenshot
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${baseUrl}/KRITI_DEMO_ANANYA`, { waitUntil: 'networkidle' });
    await page.click('[data-testid="open-campus-map-btn"]');
    await page.waitForSelector('[data-testid="kmc-campus-map"]');
    await page.click('[data-testid="map-zoom-out-btn"]');
    await page.click('[data-testid="map-zoom-out-btn"]');
    await page.waitForTimeout(600);
    await page.screenshot({
      path: '/home/drover/.gemini/antigravity/brain/9ac31e33-8247-4ec1-9978-e9668f43cb57/scratch/e2e-campus-31deg-overview.png',
    });
    await page.selectOption('[data-testid="map-nav-target-select"]', 'poi-mb-phys-hall');
    await page.waitForSelector('[data-testid="indoor-floor-banner"]');
    const mainBldgBannerText = await page.textContent('[data-testid="indoor-floor-banner"]');
    if (!mainBldgBannerText?.includes('Main Building') || !mainBldgBannerText?.includes('(G)')) {
      throw new Error(`Expected Main Building Ground Floor banner, got: ${mainBldgBannerText}`);
    }
    const floorBtnsCount = await page.locator('[data-testid="indoor-floor-selector"] button').count();
    if (floorBtnsCount !== 1) {
      throw new Error(`Expected Ground Floor Only (1 button) for Main Building, got ${floorBtnsCount}`);
    }
    await page.waitForSelector('[data-testid="indoor-poi-poi-mb-vrdl"]');
    await page.waitForSelector('[data-testid="indoor-poi-poi-mb-phys-hall"]');
    await page.waitForTimeout(700);
    await page.screenshot({
      path: '/home/drover/.gemini/antigravity/brain/9ac31e33-8247-4ec1-9978-e9668f43cb57/scratch/e2e-mainbldg-ground-cutaway.png',
    });

    // Switch quickly to Skill Center from cutaway banner & confirm 3 floors return
    await page.click('[data-testid="switch-indoor-skill-center-btn"]');
    const scBtnsCount = await page.locator('[data-testid="indoor-floor-selector"] button').count();
    if (scBtnsCount !== 3) {
      throw new Error(`Expected 3 floors (2F/1F/G) when switching to Skill Center, got ${scBtnsCount}`);
    }

    // Switch to Sports Auditorium (G Only), select Stage, & confirm Main Entrance is preferred first
    await page.click('[data-testid="switch-indoor-sports-aud-btn"]');
    await page.waitForSelector('[data-testid="indoor-poi-poi-sa-main-entry"]');
    await page.waitForSelector('[data-testid="indoor-poi-poi-sa-stage"]');
    const audBannerText = await page.textContent('[data-testid="indoor-floor-banner"]');
    if (!audBannerText?.includes('Sports Auditorium') || !audBannerText?.includes('(G)')) {
      throw new Error(`Expected Sports Auditorium Ground Floor banner, got: ${audBannerText}`);
    }
    const audFloorBtns = await page.locator('[data-testid="indoor-floor-selector"] button').count();
    if (audFloorBtns !== 1) {
      throw new Error(`Expected Ground Floor Only (1 button) for Sports Auditorium, got ${audFloorBtns}`);
    }
    await page.selectOption('[data-testid="map-nav-target-select"]', 'poi-sa-stage');
    await page.waitForSelector('[data-testid="route-opt-main-entrance"]');
    await page.waitForTimeout(500);
    await page.screenshot({
      path: '/home/drover/.gemini/antigravity/brain/9ac31e33-8247-4ec1-9978-e9668f43cb57/scratch/e2e-sports-auditorium-cutaway.png',
    });

    // 11. Verify Copyright & MIT License appears ONLY on Login pages (with LinkedIn href) and nowhere else
    const delegateBody = await page.textContent('body');
    if (delegateBody?.includes('Deekshith Vodela') || delegateBody?.includes('MIT License')) {
      throw new Error('Copyright notice must NOT appear on Delegate Pass');
    }
    await page.goto(`${baseUrl}/admin`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-testid="admin-dashboard-page"]');
    const adminBody = await page.textContent('body');
    if (adminBody?.includes('Deekshith Vodela') || adminBody?.includes('MIT License')) {
      throw new Error('Copyright notice must NOT appear on Admin dashboard');
    }
    await page.click('[data-testid="staff-signout-btn"]');
    await page.waitForSelector('[data-testid="login-license-notice"]');
    const copyrightHref = await page.getAttribute('[data-testid="login-copyright-link"]', 'href');
    if (copyrightHref !== 'https://www.linkedin.com/in/deekshithvodela/') {
      throw new Error(`Unexpected login copyright href: ${copyrightHref}`);
    }

    await browser.close();

    if (pageErrors.length > 0 || consoleErrors.length > 0) {
      throw new Error(`Runtime errors: pageErrors=${JSON.stringify(pageErrors)}, consoleErrors=${JSON.stringify(consoleErrors)}`);
    }

    console.log('Playwright E2E Phase 10 verification PASSED (OAuth + unauthorized screen, unassigned hash search, day attendance, timed gamification, map icon upload + location add, custom prefix live hash lookup, reserved route guard, 375px + 1280px, zero errors).');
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
