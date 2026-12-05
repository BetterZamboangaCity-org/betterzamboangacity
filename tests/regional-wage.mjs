import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { launchBrowser } from './browser.mjs';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4321';
const screenshotDir = process.env.SCREENSHOT_DIR;
const browser = await launchBrowser();

try {
  // Verify public v1 API endpoints for minimum-wage and metadata
  const wageApiRes = await fetch(`${baseURL}/api/v1/minimum-wage.json`);
  assert.equal(wageApiRes.status, 200, 'Public v1 minimum-wage asset exists');
  assert.match(wageApiRes.headers.get('content-type') || '', /application\/json/);
  assert.equal(wageApiRes.headers.get('access-control-allow-origin'), '*');
  assert.equal(wageApiRes.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
  const wageApiRows = await wageApiRes.json();
  assert.ok(Array.isArray(wageApiRows) && wageApiRows.length === 5, 'Minimum wage API returns 5 records');
  for (const row of wageApiRows) {
    assert.ok(row.id && row.orderNumber && row.effectiveDate && row.retrievedDate && row.officialOrderUrl);
    assert.ok(typeof row.currentAmount === 'number' && row.currentAmount > 0);
  }
  const byId = new Map(wageApiRows.map((row) => [row.id, row]));
  assert.equal(byId.get('rix-24-non-agriculture')?.currentAmount, 464);
  assert.equal(byId.get('rix-24-non-agriculture')?.appliesToZamboangaCity, true);
  assert.equal(byId.get('rix-24-agriculture')?.currentAmount, 451);
  assert.equal(byId.get('rix-24-agriculture')?.appliesToZamboangaCity, true);
  assert.equal(byId.get('rix-dw-06-chartered-cities')?.currentAmount, 6000);
  assert.equal(byId.get('rix-dw-06-chartered-cities')?.appliesToZamboangaCity, true);

  const metaApiRes = await fetch(`${baseURL}/api/v1/metadata.json`);
  assert.equal(metaApiRes.status, 200);
  const metaApi = await metaApiRes.json();
  assert.equal(metaApi.datasets?.['minimum-wage']?.url, '/api/v1/minimum-wage.json');
  assert.equal(metaApi.datasets?.['minimum-wage']?.recordCount, 5);

  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort(),
  );
  await page.addInitScript(() => {
    window.__wageCopies = [];
    window.__wageDocId = Math.random();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText(value) {
          window.__wageCopies.push(value);
          return Promise.resolve();
        },
      },
    });
  });

  const hydrationErrors = [];
  page.on('console', (message) => {
    if (/hydration|hydrating|server rendered/i.test(message.text())) {
      hydrationErrors.push(message.text());
    }
  });
  page.on('pageerror', (error) => hydrationErrors.push(error.message));

  const visitWagePage = async () => {
    await page.goto(`${baseURL}/zamboanga-city/minimum-wage`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
  };

  await visitWagePage();

  // 1. Independent-portal notice & page heading
  const mainText = await page.locator('#main-content').innerText();
  assert.match(mainText, /This is not an official government website\./);
  await page.getByRole('heading', { name: /Zamboanga City Minimum Wage & Wage Complaints/ }).waitFor();

  // 2. Provenance & Zamboanga City rates
  for (const expected of [
    /Wage Order No\. RIX-24/,
    /RTWPB IX/,
    /1 June 2026/,
    /1 January 2026/,
    /5 December 2026/,
    /₱464\.00/,
    /₱439\.00/,
    /₱414\.00/,
    /Wage Order No\. RIX-23/,
    /12 December 2024/,
    /₱451\.00/,
    /₱426\.00/,
    /₱401\.00/,
    /Wage Order No\. RIX-DW-06/,
    /20 May 2026/,
    /₱6,000\.00/,
    /₱5,500\.00/,
    /Wage Order No\. RIX-DW-05/,
    /3 April 2025/,
  ]) {
    assert.match(mainText, expected, `Expected page text to match ${expected}`);
  }

  for (const href of [
    'https://nwpc.dole.gov.ph/wp-content/uploads/2025/12/Wage-Order-No.-RIX-24.pdf',
    'https://nwpc.dole.gov.ph/wp-content/uploads/2026/05/Wage-Order-No.-RIX-DW-06.pdf',
    'https://nwpc.dole.gov.ph/wp-content/uploads/2024/11/Wage-Order-No.-RIX-23.pdf',
    'https://nwpc.dole.gov.ph/wp-content/uploads/2025/03/Wage-Order-No.-RIX-DW-05.pdf',
    'https://nwpc.dole.gov.ph/region-ix/',
    'https://arms.dole.gov.ph/',
    '/api/v1/minimum-wage.json',
  ]) {
    assert.equal(await page.locator(`a[href="${href}"]`).count() > 0, true, `Missing link ${href}`);
  }

  // 3. Complaint guidance: ordered steps, documents, NLRC escalation
  const stepCount = await page.locator('#how-to-complain ol > li').count();
  assert.ok(stepCount >= 6, `Expected at least 6 ordered SEnA steps, found ${stepCount}`);
  assert.match(mainText, /payslips/i);
  assert.match(mainText, /Valid government-issued ID/);
  assert.match(mainText, /Employer details/);
  assert.match(mainText, /30 calendar days/);
  assert.match(mainText, /SEnA Referral/);
  assert.match(mainText, /NLRC Regional Arbitration Branch IX/);

  // 4. Contact honesty & missing-data display
  assert.equal(await page.locator('a[href="tel:1530"]').count() > 0, true);
  assert.match(mainText, /\(062\) 991-2672/);
  assert.match(mainText, /rb9@nwpc\.dole\.gov\.ph/);
  assert.match(mainText, /DOLE Zamboanga City Field Office/);
  assert.match(mainText, /DOLE Regional Office IX/);
  assert.match(mainText, /Conflicting official listings/);
  assert.match(mainText, /Missing — not confirmed in accessible DOLE directory\./);
  assert.match(mainText, /Missing — not listed on the NWPC Region IX page\./);

  // 5. Interactive WageRateChecker via keyboard & pointer
  const checker = page.locator('#wage-checker');
  const payInput = checker.locator('input[type="number"]');
  const statusBox = checker.getByRole('status');

  await payInput.fill('400');
  assert.match(await statusBox.innerText(), /Below minimum wage by ₱64\.00 per day/);
  assert.match(await statusBox.innerText(), /Wage Order No\. RIX-24 · Effective 1 June 2026 · Retrieved 5 December 2026/);
  assert.equal(await statusBox.getByRole('link', { name: 'See how to file a DOLE SEnA complaint' }).getAttribute('href'), '#how-to-complain');

  const firstRadio = checker.locator('input[type="radio"]').first();
  await firstRadio.focus();
  await page.keyboard.press('ArrowDown');
  await payInput.fill('451');
  assert.match(await statusBox.innerText(), /Matches the statutory minimum wage \(₱451\.00 per day\)/);

  await checker.locator('input[type="radio"]').nth(1).focus();
  await page.keyboard.press('ArrowDown');
  await payInput.fill('5000');
  assert.match(await statusBox.innerText(), /Below minimum wage by ₱1,000\.00 per month/);
  assert.match(await statusBox.innerText(), /Wage Order No\. RIX-DW-06 · Effective 20 May 2026 · Retrieved 5 December 2026/);

  await payInput.fill('0');
  assert.match(await statusBox.innerText(), /Enter a pay amount greater than ₱0\.00\./);

  await checker.getByRole('button', { name: 'Clear', exact: true }).click();
  await firstRadio.check();

  // 6. Responsive geometry + axe color-contrast at 320 / 375 / 1280
  for (const width of [320, 375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => ({
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    }));
    assert.ok(overflow.scrollWidth <= width, `${width}px: document overflows to ${overflow.scrollWidth}px`);

    if (width === 375 || width === 1280) {
      const contrast = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
      assert.deepEqual(
        contrast.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
        [],
        `${width}px: color-contrast violations found`,
      );
    }

    if (screenshotDir && (width === 1280 || width === 375)) {
      await mkdir(screenshotDir, { recursive: true });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: `${screenshotDir}/minimum-wage-${width === 1280 ? 'desktop' : 'mobile'}.png`,
        fullPage: true,
      });
    }
  }

  // 7. Keyboard Tab traversal & activation on page controls
  await page.setViewportSize({ width: 1280, height: 900 });
  const skipLink = page.getByRole('link', { name: 'Skip to main content', exact: true });
  await skipLink.focus();
  assert.equal(await skipLink.evaluate((el) => el === document.activeElement), true);
  await page.locator('nav[aria-label="On this page"] a[href="#how-to-complain"]').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.location.hash === '#how-to-complain');

  // 8. Copy phone buttons across repeated Astro client navigation (no duplicate listeners)
  await page.goto(`${baseURL}/`, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
  const docId = await page.evaluate(() => window.__wageDocId);

  const openMinimumWageFromHeader = async () => {
    const citySummary = page.getByRole('navigation', { name: 'Main Navigation' }).locator('summary').filter({ hasText: /^Zamboanga City/ });
    await citySummary.click();
    await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('link', { name: 'Minimum Wage', exact: true }).click();
    await page.waitForURL('**/zamboanga-city/minimum-wage', { waitUntil: 'commit' });
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]') && !!document.getElementById('regional-wage-page'));
  };

  await openMinimumWageFromHeader();
  assert.equal(await page.evaluate(() => window.__wageDocId), docId, 'Astro navigation must preserve document identity');

  const copy1530 = page.getByRole('button', { name: 'Copy 1530', exact: true });
  await copy1530.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await copy1530.click();
  await page.waitForFunction(() => window.__wageCopies.length === 1);

  await page.getByRole('link', { name: 'Better Zamboanga City Homepage', exact: true }).click();
  await page.waitForURL(`${baseURL}/`, { waitUntil: 'commit' });
  await openMinimumWageFromHeader();
  assert.equal(await page.evaluate(() => window.__wageDocId), docId, 'Second Astro navigation must preserve document identity');

  const copyRtwpb = page.getByRole('button', { name: 'Copy (062) 991-2672', exact: true });
  await copyRtwpb.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await copyRtwpb.click();
  await page.waitForFunction(() => window.__wageCopies.length === 2);
  assert.deepEqual(await page.evaluate(() => window.__wageCopies), ['1530', '(062) 991-2672']);

  assert.deepEqual(hydrationErrors, [], 'No hydration warnings or uncaught page errors');
  console.log('PASS: regional minimum wage v1 API, page rates, provenance, complaint guide, interactive checker, keyboard/responsive/contrast, and Astro navigation copy lifecycle');
} finally {
  await browser.close();
}
