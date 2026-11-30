import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const browser = await launchBrowser();
try {
  const page = await browser.newPage();
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  await page.addInitScript(() => {
    window.__contactCopies = [];
    window.__contactDocument = Math.random();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText(value) { window.__contactCopies.push(value); return Promise.resolve(); } } });
  });
  const activate = async locator => {
    await locator.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await locator.click();
  };
  await page.goto(base + '/services?category=vital-records', { waitUntil: 'domcontentloaded' });
  await page.getByRole('status').filter({ hasText: 'Certificates & Vital Records' }).waitFor();
  await page.locator('main a[href^="/services/"]').first().click();
  await page.getByRole('heading', { name: 'Requirements', exact: true }).waitFor();
  assert.match(await page.locator('main').innerText(), /991-0807/, 'CCRO contact comes from the 2026 charter office directory');
  assert.doesNotMatch(await page.locator('main').innerText(), /991-2345|1 - 3 Working Days/);
  assert.match(await page.getByRole('link', { name: 'Office contact source', exact: true }).getAttribute('href'), /#page=762$/);
  await page.goto(base + '/contact/disaster', { waitUntil: 'domcontentloaded' });
  assert.ok(await page.locator('a[href="tel:0629559601"]').count());
  assert.equal(await page.locator('a[href="tel:0629959601"]').count(), 0);
  assert.ok(await page.locator('[data-copy-phone="(062) 955-9601"]').count());
  assert.equal(await page.getByText('ZCDRRMO Disaster Office', { exact: true }).locator('..').getByRole('button', { name: 'Copy (062) 955-9601', exact: true }).count(), 1, 'The hotline-grid copy control has an accessible action and number');
  assert.match(await page.locator('main').innerText(), /Coordinates and entrances have not been verified/);
  await page.goto(base + '/');
  const documentIdentity = await page.evaluate(() => window.__contactDocument);
  for (let cycle = 0; cycle < 3; cycle++) {
    await activate(page.getByRole('link', { name: /Browse Services/ }).first());
    await page.getByRole('textbox', { name: 'Search city services', exact: true }).waitFor();
    await activate(page.getByRole('link', { name: 'Better Zamboanga City Homepage', exact: true }));
    await page.getByRole('button', { name: 'Copy (062) 955-9601', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.__contactDocument), documentIdentity, 'Exercise Astro navigation rather than a full page reload');
    await activate(page.getByRole('button', { name: 'Copy (062) 955-9601', exact: true }));
    await page.waitForFunction(count => window.__contactCopies.length === count, cycle + 1);
    assert.deepEqual(await page.evaluate(() => window.__contactCopies), Array(cycle + 1).fill('(062) 955-9601'), 'Copy once after each of three returned Home sections');
  }
  await activate(page.getByRole('link', { name: 'View Complete Station & Hotline Directory', exact: true }));
  await activate(page.getByRole('button', { name: 'Copy (062) 955-9601', exact: true }).first());
  await page.waitForFunction(() => window.__contactCopies.length === 4);
  assert.equal((await page.evaluate(() => window.__contactCopies)).length, 4, 'The home handler does not duplicate disaster-page copy writes');
  console.log('PASS: charter-backed service and rescue contacts, source page/date and removal of unsupported timing');
} finally {
  await browser.close();
}
