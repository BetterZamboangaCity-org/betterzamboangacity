import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import elections from '../src/content/city-officials/zamboanga_city_officials.json' with { type: 'json' };
import portraits from '../src/content/city-officials/portraits.json' with { type: 'json' };
import { launchBrowser } from './browser.mjs';

const baseURL = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://127.0.0.1:4321';
const mayorName = 'OLASO, KHYMER TAING';
const photoPath = '/images/officials/khymer-olaso.webp';
const viceMayorName = 'CLIMACO, BENG GARCIA';
const expected = [
  ['MAYOR', mayorName, photoPath],
  ['VICE MAYOR', viceMayorName, '/images/officials/beng-climaco.webp'],
];
assert.deepEqual(readdirSync(new URL('../public/images/officials/', import.meta.url)).sort(), ['beng-climaco.webp', 'khymer-olaso.webp']);
assert.equal(portraits.length, 2);
for (const [position, name, path] of expected) {
  const portrait = portraits.find(row => row.position === position);
  assert.deepEqual([portrait.year, portrait.fullName, portrait.photoUrl], [2025, name, path]);
  const file = readFileSync(new URL('../public' + path, import.meta.url));
  assert.equal(createHash('sha256').update(file).digest('hex'), portrait.sha256);
}

const browser = await launchBrowser();
try {
  const page = await browser.newPage({ baseURL });
  const cityRequests = [];
  let failMayor = false;
  let releaseFailure;
  const failureReady = new Promise(resolve => { releaseFailure = resolve; });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'zamboangacity.gov.ph' || url.hostname.endsWith('.zamboangacity.gov.ph')) {
      cityRequests.push(url.href);
    }
    if (url.origin !== new URL(baseURL).origin) return route.abort();
    if (failMayor && url.pathname === photoPath) {
      await failureReady;
      return route.fulfill({ status: 404 });
    }
    return route.continue();
  });

  // WebKit can start a lazy request after the element becomes visible.
  async function decodePhoto(photo) {
    await photo.scrollIntoViewIfNeeded();
    await page.waitForFunction(image => image.complete, await photo.elementHandle());
    await photo.evaluate(image => image.decode());
  }

  const directory = page.locator('main');
  const hydrated = directory.locator('astro-island:not([ssr])').filter({ hasText: 'Photos courtesy of the City Government of Zamboanga.' });
  await page.goto('/zamboanga-city/officials', { waitUntil: 'domcontentloaded' });
  await hydrated.waitFor();
  const credit = hydrated.locator('p').filter({ hasText: 'Photos courtesy of the City Government of Zamboanga.' });
  for (const [label, slug] of [['Mayor’s Desk', 'mayors-desk'], ['City Council', 'city-council']]) {
    const link = credit.getByRole('link', { name: label, exact: true });
    assert.equal(await link.getAttribute('href'), `https://zamboangacity.gov.ph/${slug}/`);
    assert.ok(await link.isVisible());
  }
  assert.equal(await directory.locator('img').count(), 2);
  const mayor = directory.getByRole('img', { name: mayorName, exact: true });
  for (const [, name, path] of expected) {
    const image = directory.getByRole('img', { name, exact: true });
    assert.equal(await image.getAttribute('src'), path);
    assert.equal(await image.getAttribute('loading'), 'lazy');
    await decodePhoto(image);
    assert.deepEqual(await image.evaluate(img => [img.naturalWidth, img.naturalHeight, getComputedStyle(img).objectFit]), [256, 256, 'cover']);
  }

  const iconFor = name => directory.locator('div:has(> h3)').filter({ hasText: name }).locator('svg[aria-hidden="true"]');
  const council = elections.filter(row => row.year === 2025 && row.position === 'COUNCILOR');
  assert.equal(council.length, 16);
  for (const row of council) await iconFor(row.fullName).waitFor();

  await page.getByRole('button', { name: '2019 Election' }).press('Enter');
  await mayor.waitFor({ state: 'hidden' });
  await directory.getByRole('heading', { name: 'OLASO, KHYMER TAING' }).waitFor();
  assert.equal(await directory.locator('img').count(), 0);

  await page.getByRole('button', { name: '2025 Election' }).press('Enter');
  await mayor.waitFor();
  // Reload to discard decoded photos. Hold the 404 until React has mounted.
  failMayor = true;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await hydrated.waitFor();
  releaseFailure();
  const search = directory.getByLabel('Search city officials');
  await search.fill('Olaso');
  await directory.getByRole('heading', { name: mayorName }).waitFor();
  const icon = iconFor(mayorName);
  await icon.waitFor();
  await search.fill('');
  await icon.waitFor();
  await decodePhoto(directory.getByRole('img', { name: viceMayorName }));
  assert.equal(await directory.locator('img').count(), 1);

  // Simulate a request that fails before hydration installs the error handler.
  let resume;
  const paused = new Promise(resolve => { resume = resolve; });
  await page.route('**/*', async route => {
    if (route.request().url().includes('CityOfficialsDirectory')) await paused;
    await route.fallback();
  });
  await page.goto('/zamboanga-city/officials', { waitUntil: 'commit' });
  try {
    await mayor.scrollIntoViewIfNeeded();
    await page.waitForFunction(name => {
      const photo = document.querySelector(`astro-island[ssr] img[alt="${name}"]`);
      return photo?.complete && !photo.naturalWidth;
    }, mayorName);
  } finally {
    resume();
  }
  await hydrated.waitFor();
  await icon.waitFor();
  assert.deepEqual(cityRequests, []);
} finally {
  await browser.close();
}
