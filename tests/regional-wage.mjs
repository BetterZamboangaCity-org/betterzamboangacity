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
    assert.equal(row.psgcCode, '0900000000');
    assert.equal(row.psgcCorrespondenceCode, '090000000');
    assert.ok(Array.isArray(row.previousOrders) && row.previousOrders.length >= 1);
    assert.ok(typeof row.currentAmount === 'number' && row.currentAmount > 0);
  }
  const byId = new Map(wageApiRows.map((row) => [row.id, row]));
  assert.equal(byId.get('rix-24-non-agriculture')?.currentAmount, 464);
  assert.equal(byId.get('rix-24-non-agriculture')?.appliesToZamboangaCity, true);
  assert.equal(byId.get('rix-24-agriculture')?.currentAmount, 451);
  assert.equal(byId.get('rix-24-agriculture')?.appliesToZamboangaCity, true);
  assert.equal(byId.get('rix-dw-06-chartered-cities')?.currentAmount, 6000);
  assert.equal(byId.get('rix-dw-06-chartered-cities')?.appliesToZamboangaCity, true);
  assert.equal(byId.get('rix-dw-06-sulu-first-class')?.previousOrders.length, 1);
  assert.equal(byId.get('rix-dw-06-sulu-first-class')?.previousOrders[0].orderNumber, 'Wage Order No. BARMM-DW-01');
  assert.equal(byId.get('rix-dw-06-sulu-first-class')?.previousOrders[0].effectiveDate, '2024-09-19');
  assert.equal(
    byId.get('rix-dw-06-sulu-first-class')?.previousOrders[0].officialOrderUrl,
    'https://nwpc.dole.gov.ph/wp-content/uploads/2024/09/WO-No.-BARMM-DW-01.pdf',
  );
  assert.equal(byId.get('rix-dw-06-other-municipalities')?.previousOrders.length, 2);

  const metaApiRes = await fetch(`${baseURL}/api/v1/metadata.json`);
  assert.equal(metaApiRes.status, 200);
  const metaApi = await metaApiRes.json();
  assert.equal(metaApi.datasets?.['minimum-wage']?.url, '/api/v1/minimum-wage.json');
  assert.equal(metaApi.datasets?.['minimum-wage']?.recordCount, 5);
  assert.equal(metaApi.datasets?.['minimum-wage']?.capturedAt, '2026-12-07');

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

  // 2. Provenance, Zamboanga City rates, and distinct kasambahay predecessor citations
  for (const expected of [
    /Wage Order No\. RIX-24/,
    /RTWPB IX/,
    /1 June 2026/,
    /1 January 2026/,
    /5 December 2026/,
    /7 December 2026/,
    /normal 8-hour working day/,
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
    /Wage Order No\. BARMM-DW-01/,
    /19 September 2024/,
  ]) {
    assert.match(mainText, expected, `Expected page text to match ${expected}`);
  }

  for (const href of [
    'https://nwpc.dole.gov.ph/wp-content/uploads/2025/12/Wage-Order-No.-RIX-24.pdf',
    'https://nwpc.dole.gov.ph/wp-content/uploads/2026/05/Wage-Order-No.-RIX-DW-06.pdf',
    'https://nwpc.dole.gov.ph/wp-content/uploads/2024/11/Wage-Order-No.-RIX-23.pdf',
    'https://nwpc.dole.gov.ph/wp-content/uploads/2025/03/Wage-Order-No.-RIX-DW-05.pdf',
    'https://nwpc.dole.gov.ph/wp-content/uploads/2024/09/WO-No.-BARMM-DW-01.pdf',
    'https://nwpc.dole.gov.ph/region-ix/',
    'https://nwpc.dole.gov.ph/faqs/',
    'https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/51514',
    'https://nwpc.dole.gov.ph/wp-content/uploads/2023/04/IRR-of-RA-10361-Batas-Kasambahay.pdf',
    'https://arms.dole.gov.ph/',
    '/api/v1/minimum-wage.json',
  ]) {
    assert.equal(await page.locator(`a[href="${href}"]`).count() > 0, true, `Missing link ${href}`);
  }

  const suluRow = page.locator('tr[data-kasambahay-row="sulu-first-class"]');
  const suluRowText = await suluRow.innerText();
  assert.match(suluRowText, /Wage Order No\. BARMM-DW-01/);
  assert.match(suluRowText, /19 September 2024/);
  assert.equal(
    await suluRow.locator('a[href="https://nwpc.dole.gov.ph/wp-content/uploads/2024/09/WO-No.-BARMM-DW-01.pdf"]').count(),
    1,
    'Sulu row links directly to BARMM-DW-01 PDF',
  );
  assert.equal(
    await suluRow.locator('a[href*="Wage-Order-No.-RIX-DW-05.pdf"]').count(),
    0,
    'Sulu row must not link to RIX-DW-05 PDF',
  );

  const otherMunRow = page.locator('tr[data-kasambahay-row="other-municipalities"]');
  const otherMunText = await otherMunRow.innerText();
  assert.match(otherMunText, /Wage Order No\. RIX-DW-05/);
  assert.match(otherMunText, /3 April 2025/);
  assert.match(otherMunText, /Wage Order No\. BARMM-DW-01/);
  assert.match(otherMunText, /19 September 2024/);
  assert.equal(
    await otherMunRow.locator('a[href="https://nwpc.dole.gov.ph/wp-content/uploads/2025/03/Wage-Order-No.-RIX-DW-05.pdf"]').count(),
    1,
  );
  assert.equal(
    await otherMunRow.locator('a[href="https://nwpc.dole.gov.ph/wp-content/uploads/2024/09/WO-No.-BARMM-DW-01.pdf"]').count(),
    1,
  );

  // 3. Complaint guidance: ordered steps, documents, and worker/claim-specific post-SEnA jurisdiction
  const stepItems = page.locator('#how-to-complain ol > li');
  const stepCount = await stepItems.count();
  assert.ok(stepCount >= 6, `Expected at least 6 ordered SEnA steps, found ${stepCount}`);
  const step6Text = await stepItems.nth(5).innerText();
  assert.match(step6Text, /kasambahay.*DOLE Regional Office IX/i);
  assert.match(step6Text, /RA No\. 10361 Sec\. 37/i);
  assert.match(step6Text, /NLRC RAB IX/);

  assert.match(mainText, /payslips/i);
  assert.match(mainText, /Valid government-issued ID/);
  assert.match(mainText, /Employer details/);
  assert.match(mainText, /30 calendar days/);

  const kasambahayPath = page.locator('[data-jurisdiction-path="kasambahay-dole"]');
  const kasambahayPathText = await kasambahayPath.innerText();
  assert.match(kasambahayPathText, /RA No\. 10361, Section 37 & IRR Rule XI/);
  assert.match(kasambahayPathText, /DOLE Regional Office IX/);
  assert.match(kasambahayPathText, /does not go to NLRC/);
  assert.equal(await kasambahayPath.locator('a[href="#contact-dole-ro9"]').count(), 1);
  assert.equal(await kasambahayPath.locator('a[href="#contact-nlrc-rab9"]').count(), 0);

  const privateDolePath = page.locator('[data-jurisdiction-path="private-dole"]');
  const privateDoleText = await privateDolePath.innerText();
  assert.match(privateDoleText, /₱5,000\.00 or less/);
  assert.match(privateDoleText, /without a claim for reinstatement/);
  assert.match(privateDoleText, /Art\. 128/);
  assert.match(privateDoleText, /Art\. 129/);
  assert.equal(await privateDolePath.locator('a[href="#contact-dole-ro9"]').count(), 1);

  const privateNlrcPath = page.locator('[data-jurisdiction-path="private-nlrc"]');
  const privateNlrcText = await privateNlrcPath.innerText();
  assert.match(privateNlrcText, /illegal dismissal/i);
  assert.match(privateNlrcText, /reinstatement/i);
  assert.match(privateNlrcText, /exceeding ₱5,000\.00/);
  assert.match(privateNlrcText, /Article 224/);
  assert.match(privateNlrcText, /NLRC Regional Arbitration Branch IX/);
  assert.equal(await privateNlrcPath.locator('a[href="#contact-nlrc-rab9"]').count(), 1);

  // 4. Contact honesty & missing-data display
  assert.equal(await page.locator('a[href="tel:1530"]').count() > 0, true);
  assert.match(mainText, /\(062\) 991-2672/);
  assert.match(mainText, /rb9@nwpc\.dole\.gov\.ph/);
  assert.match(mainText, /DOLE Zamboanga City Field Office/);
  assert.match(mainText, /DOLE Regional Office IX/);
  assert.match(mainText, /Conflicting official listings/);
  assert.match(mainText, /Missing — not confirmed in accessible DOLE directory\./);
  assert.match(mainText, /Missing — not listed on the NWPC Region IX page\./);

  // 5. Interactive WageRateChecker via keyboard & pointer (hours basis, known zero, invalid inputs, prorating, overtime)
  const checker = page.locator('#wage-checker');
  const hoursInput = checker.getByLabel(/Hours worked for that daily pay/);
  const payInput = checker.getByLabel(/Enter your basic .*pay received/);
  const statusBox = checker.getByRole('status');

  assert.equal(await hoursInput.inputValue(), '8');
  assert.match(await statusBox.innerText(), /normal 8-hour working day/);
  assert.match(await statusBox.innerText(), /blank input is not compared/);

  // Negative & non-numeric pay rejection
  await payInput.fill('-50');
  assert.match(await statusBox.innerText(), /Enter ₱0\.00 or a positive pay amount\./);
  assert.equal(await statusBox.getByRole('link', { name: 'See how to file a DOLE SEnA complaint' }).count(), 0);

  await payInput.fill('abc');
  assert.match(await statusBox.innerText(), /Enter ₱0\.00 or a positive pay amount\./);
  assert.equal(await statusBox.getByRole('link', { name: 'See how to file a DOLE SEnA complaint' }).count(), 0);

  // Known zero pay (unpaid work)
  await payInput.fill('0');
  assert.match(await statusBox.innerText(), /Unpaid work \(₱0\.00 received\): below minimum wage by ₱464\.00 per day/);
  assert.match(await statusBox.innerText(), /Wage Order No\. RIX-24 · Effective 1 June 2026 · Retrieved 5 December 2026/);
  assert.equal(await statusBox.getByRole('link', { name: 'See how to file a DOLE SEnA complaint' }).getAttribute('href'), '#how-to-complain');

  // Positive shortfall (8-hour day) + contrast check in active alert state
  await payInput.fill('400');
  assert.match(await statusBox.innerText(), /Below minimum wage by ₱64\.00 per day/);
  assert.match(await statusBox.innerText(), /normal 8-hour working day/);
  assert.match(await statusBox.innerText(), /Wage Order No\. RIX-24 · Effective 1 June 2026 · Retrieved 5 December 2026/);
  assert.equal(await statusBox.getByRole('link', { name: 'See how to file a DOLE SEnA complaint' }).getAttribute('href'), '#how-to-complain');
  const shortfallContrast = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
  assert.deepEqual(
    shortfallContrast.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
    [],
    'Shortfall state must pass color-contrast',
  );

  // Part-time prorated hours (4 hours => ₱232.00)
  await hoursInput.fill('4');
  await payInput.fill('232');
  assert.match(await statusBox.innerText(), /Matches the prorated minimum wage \(₱232\.00 for 4 hours\)/);

  await payInput.fill('200');
  assert.match(await statusBox.innerText(), /Below prorated minimum wage by ₱32\.00 for 4 hours/);
  assert.equal(await statusBox.getByRole('link', { name: 'See how to file a DOLE SEnA complaint' }).getAttribute('href'), '#how-to-complain');

  await payInput.fill('0');
  assert.match(await statusBox.innerText(), /Unpaid work \(₱0\.00 received\): below prorated minimum wage by ₱232\.00 for 4 hours/);
  assert.equal(await statusBox.getByRole('link', { name: 'See how to file a DOLE SEnA complaint' }).getAttribute('href'), '#how-to-complain');

  // Overtime hours (> 8 hours) + contrast check in amber warning state
  await hoursInput.fill('10');
  await payInput.fill('464');
  assert.match(await statusBox.innerText(), /Meets the 8-hour basic daily minimum \(₱464\.00\), but overtime pay is still required/);
  assert.equal(await statusBox.getByRole('link', { name: 'See how to file a DOLE SEnA complaint' }).getAttribute('href'), '#how-to-complain');
  const overtimeContrast = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
  assert.deepEqual(
    overtimeContrast.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
    [],
    'Overtime warning state must pass color-contrast',
  );

  // Invalid hours validation
  for (const invalidHour of ['0', '-2', 'abc']) {
    await hoursInput.fill(invalidHour);
    assert.match(await statusBox.innerText(), /Enter valid hours worked \(more than 0 and up to 24 hours\)\./);
  }

  // Restore 8 hours, switch to Agriculture via keyboard
  await hoursInput.fill('8');
  const firstRadio = checker.locator('input[type="radio"]').first();
  await firstRadio.focus();
  await page.keyboard.press('ArrowDown');
  await payInput.fill('451');
  assert.match(await statusBox.innerText(), /Matches the statutory minimum wage \(₱451\.00 per day\)/);

  // Switch to Kasambahay via keyboard (hours input not shown for monthly rate)
  await checker.locator('input[type="radio"]').nth(1).focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(await hoursInput.count(), 0, 'Monthly kasambahay selection hides daily hours input');
  await payInput.fill('5000');
  assert.match(await statusBox.innerText(), /Below minimum wage by ₱1,000\.00 per month/);
  assert.match(await statusBox.innerText(), /Wage Order No\. RIX-DW-06 · Effective 20 May 2026 · Retrieved 5 December 2026/);

  await payInput.fill('0');
  assert.match(await statusBox.innerText(), /Unpaid work \(₱0\.00 received\): below minimum wage by ₱6,000\.00 per month/);
  assert.equal(await statusBox.getByRole('link', { name: 'See how to file a DOLE SEnA complaint' }).getAttribute('href'), '#how-to-complain');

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
    const citySummary = page.getByRole('navigation', { name: 'Main Navigation' }).locator('summary').filter({ hasText: /^About the City/ });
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
