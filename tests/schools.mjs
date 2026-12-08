import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const browser = await launchBrowser();
try {
  const page = await browser.newPage();
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  for (const width of [375, 1280]) {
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
    // Filters
    await page.getByLabel('Public / Private').selectOption('Public');
    assert.equal(await count.innerText(), 'Showing 233 of 342');
    await page.getByLabel('Public / Private').selectOption('Private');
    assert.equal(await count.innerText(), 'Showing 109 of 342');
    await page.getByRole('button', { name: 'Reset filters', exact: true }).click();
    assert.equal(await count.innerText(), 'Showing 342 of 342');
    await page.getByLabel('Search').fill('no-such-school-9876');
    await page.getByText('No schools match these filters.').waitFor();
    await page.getByRole('button', { name: 'Reset filters', exact: true }).click();
    // Keyboard: arrow key switches tabs and moves focus
    await basic.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await higher.getAttribute('aria-selected'), 'true');
    assert.equal(await higher.evaluate(node => node === document.activeElement), true, 'focus follows tab');
    assert.equal(await count.innerText(), 'Showing 20 of 20');
    // Home selects the first tab, End the last (not a blind toggle)
    await page.keyboard.press('Home');
    assert.equal(await basic.getAttribute('aria-selected'), 'true', 'Home selects first tab');
    assert.equal(await basic.evaluate(node => node === document.activeElement), true, 'Home moves focus to first tab');
    await page.keyboard.press('End');
    assert.equal(await higher.getAttribute('aria-selected'), 'true', 'End selects last tab');
    assert.equal(await higher.evaluate(node => node === document.activeElement), true, 'End moves focus to last tab');
    assert.equal(await page.getByRole('tabpanel').count(), 1);
    await page.getByLabel('CHED type').selectOption({ index: 1 });
    assert.notEqual(await count.innerText(), 'Showing 20 of 20', 'CHED type filter narrows results');
    // No horizontal overflow
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `no overflow at ${width}`);
  }
  // Missing data is labelled, never guessed
  await page.goto(base + '/zamboanga-city/schools', { waitUntil: 'domcontentloaded' });
  await page.getByText('Not listed').first().waitFor();
  // Header navigation
  const link = page.locator('header a[href="/zamboanga-city/schools"]').first();
  await link.waitFor({ state: 'attached' });
  assert.match(await link.textContent(), /School Directory/);
  const href = await link.getAttribute('href');
  assert.equal(href, '/zamboanga-city/schools');
  console.log('PASS: school directory tabs, filters, keyboard, missing-data labels, 375/1280 layout');
} finally {
  await browser.close();
}
