import assert from 'node:assert/strict';
import AxeBuilder from '@axe-core/playwright';
import { launchBrowser } from './browser.mjs';

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const engine = (process.env.BROWSER_ENGINE || 'chromium').toLowerCase();
const browser = await launchBrowser();
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  for (const width of [320, 375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + '/zamboanga-city/schools', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'School Directory', level: 1 }).waitFor();
    assert.equal(await page.locator('main').count(), 1, 'one main landmark');
    const basic = page.getByRole('tab', { name: /Basic Education \(DepEd\) · 342/ });
    const higher = page.getByRole('tab', { name: /Higher Education \(CHED\) · 20/ });
    await basic.waitFor();
    assert.equal(await basic.getAttribute('aria-selected'), 'true');
    const count = page.getByText(/^Showing \d+ of \d+$/);
    assert.equal(await count.innerText(), 'Showing 342 of 342');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `no overflow at ${width}`);

    if (width === 320) continue;

    if (engine === 'chromium') {
      // Disable transitions so axe never samples a tab mid-animation between
      // its inactive and active colors (e.g. right after a keyboard tab switch).
      await page.addStyleTag({
        content: 'astro-dev-toolbar { display:none !important; } *, *::before, *::after { transition-duration: 0s !important; animation-duration: 0s !important; }',
      });
      await page.evaluate(() => document.fonts.ready);
      const basicContrast = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
      assert.deepEqual(basicContrast.violations, [], `Basic tab contrast at ${width}px`);
    }

    // Per-record source attribution & roster reconciliation notice are visible in UI
    await page.getByRole('note', { name: 'Source coverage and roster reconciliation notice' }).waitFor();
    await page.getByText('(retrieved 2026-12-06)').first().waitFor();

    // Filters (including updated "ES and JHS" official class)
    await page.getByLabel('Curricular classification').selectOption('ES and JHS');
    assert.equal(await count.innerText(), 'Showing 16 of 342');
    await page.getByLabel('Curricular classification').selectOption('all');
    await page.getByLabel('Level').selectOption('senior_high');
    assert.equal(await count.innerText(), 'Showing 98 of 342');
    await page.getByLabel('Level').selectOption('junior_high');
    assert.equal(await count.innerText(), 'Showing 104 of 342');
    await page.getByLabel('Level').selectOption('all');
    await page.getByLabel('Public / Private').selectOption('Public');
    assert.equal(await count.innerText(), 'Showing 233 of 342');
    await page.getByLabel('Public / Private').selectOption('Private');
    assert.equal(await count.innerText(), 'Showing 109 of 342');
    await page.getByRole('button', { name: 'Reset filters', exact: true }).click();
    assert.equal(await count.innerText(), 'Showing 342 of 342');
    await page.getByLabel('Search').fill('no-such-school-9876');
    await page.getByText('No schools match these filters.').waitFor();
    await page.getByRole('button', { name: 'Reset filters', exact: true }).click();

    // Keyboard: arrow key switches tabs and moves focus; Home/End select first/last
    await basic.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await higher.getAttribute('aria-selected'), 'true');
    assert.equal(await higher.evaluate(node => node === document.activeElement), true, 'focus follows tab');
    assert.equal(await count.innerText(), 'Showing 20 of 20');

    if (engine === 'chromium') {
      await page.evaluate(() => document.fonts.ready);
      const higherContrast = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
      assert.deepEqual(higherContrast.violations, [], `Higher tab contrast at ${width}px`);
    }

    await page.keyboard.press('Home');
    assert.equal(await basic.getAttribute('aria-selected'), 'true', 'Home selects first tab');
    assert.equal(await basic.evaluate(node => node === document.activeElement), true, 'Home moves focus to first tab');
    await page.keyboard.press('End');
    assert.equal(await higher.getAttribute('aria-selected'), 'true', 'End selects last tab');
    assert.equal(await higher.evaluate(node => node === document.activeElement), true, 'End moves focus to last tab');

    // No-op cases a blind toggle would get wrong: Home while already on the
    // first tab, and End while already on the last tab, must not switch away.
    await page.keyboard.press('End');
    assert.equal(await higher.getAttribute('aria-selected'), 'true', 'End while already on last tab stays put');
    await higher.focus();
    await page.keyboard.press('Home');
    assert.equal(await basic.getAttribute('aria-selected'), 'true', 'Home switches from last to first tab');
    await page.keyboard.press('Home');
    assert.equal(await basic.getAttribute('aria-selected'), 'true', 'Home while already on first tab stays put');
    await page.keyboard.press('End');
    assert.equal(await higher.getAttribute('aria-selected'), 'true', 'End switches from first to last tab');

    assert.equal(await page.getByRole('tabpanel').count(), 1);
    await page.getByLabel('CHED type').selectOption({ index: 1 });
    assert.notEqual(await count.innerText(), 'Showing 20 of 20', 'CHED type filter narrows results');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `no higher-tab overflow at ${width}`);
  }

  // Missing data is labelled, never guessed; header nav link exists
  await page.goto(base + '/zamboanga-city/schools', { waitUntil: 'domcontentloaded' });
  await page.getByText('Not listed').first().waitFor();
  await page.locator('#site-header summary').filter({ hasText: /^About the City$/ }).click();
  const link = page.locator('#site-header').getByRole('link', { name: 'School Directory', exact: true });
  await link.waitFor();
  assert.equal(await link.getAttribute('aria-current'), 'page');
  assert.match(await link.textContent(), /School Directory/);
  assert.equal(await link.getAttribute('href'), '/zamboanga-city/schools');

  // Closed classification validation at the client read boundary:
  // an unsupported curricular_classification ("Unknown") must be rejected as malformed.
  const [sampleRecord] = await (await fetch(base + '/api/v1/schools/basic-education.json')).json();
  await page.route('**/api/v1/schools/basic-education.json', route =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify([{ ...sampleRecord, curricular_classification: 'Unknown' }]),
    })
  );
  await page.goto(base + '/zamboanga-city/schools', { waitUntil: 'domcontentloaded' });
  await page.getByRole('alert').filter({ hasText: 'unavailable right now' }).waitFor();

  console.log('PASS: school directory tabs, filters, keyboard Home/End, per-record attribution, axe contrast, closed classification validation, 320/375/1280 layout');
} finally {
  await browser.close();
}
