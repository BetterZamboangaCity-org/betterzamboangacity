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
// Match the gallery captions. The gallery displays Sadain before Macrohon.
const expected = [
  ['OLASO, KHYMER TAING', 'khymer-olaso'],
  ['CLIMACO, BENG GARCIA', 'beng-climaco'],
  ['MACROHON, LIT-LIT ACEBUQUE', 'lit-lit-macrohon'],
  ['VICENTE, DAN SAMSON', 'dan-vicente'],
  ['SADAIN, MEL KIRAM', 'mel-sadain'],
  ['ESTEBAN, JOEL HAJIM', 'joel-esteban'],
  ['JIMENEZ, VLADIMIR TORNANDIZO', 'vladimir-jimenez'],
  ['OMAGA, KING KASIM', 'king-omaga'],
  ['ATILANO, BONG CATAMPONGAN', 'bong-atilano'],
  ['ENRIQUEZ, GIAN UCHIDA', 'gian-enriquez'],
  ['SIASON, JAMES PANTALEON', 'james-siason'],
  ['GUINGONA, BG BARANDINO', 'bg-guingona'],
  ['EDDING, JIHAN REBOLLOS', 'jihan-edding'],
  ['VILLAFLORES, KIM DIME', 'kim-villaflores'],
  ['NAVARRO, JUNNIE DE VERA', 'junnie-navarro'],
  ['NUÑO, HANNAH MACROHON', 'hannah-nuno'],
  ['ATILANO, KAP FRED', 'kap-fred-atilano'],
  ['BAYOGING, REY BAYONA', 'rey-bayoging'],
];

assert.deepEqual(readdirSync(new URL('../public/images/officials/', import.meta.url)).sort(),
  expected.map(([, slug]) => slug + '.webp').sort());
assert.equal(portraits.length, expected.length);
for (const [name, slug] of expected) {
  const portrait = portraits.find(row => row.fullName === name);
  const election = elections.find(row => row.year === 2025 && row.fullName === name);
  assert.deepEqual([portrait.year, portrait.position, portrait.photoUrl],
    [2025, election.position, '/images/officials/' + slug + '.webp'], name);
  const file = readFileSync(new URL('../public' + portrait.photoUrl, import.meta.url));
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
  assert.equal(await directory.locator('img').count(), expected.length);
  const mayor = directory.getByRole('img', { name: mayorName, exact: true });
  for (const [name, slug] of expected) {
    const image = directory.getByRole('img', { name, exact: true });
    assert.equal(await image.getAttribute('src'), '/images/officials/' + slug + '.webp');
    assert.equal(await image.getAttribute('loading'), 'lazy');
    await decodePhoto(image);
    assert.deepEqual(await image.evaluate(img => [img.naturalWidth, img.naturalHeight, getComputedStyle(img).objectFit]), [256, 256, 'cover']);
  }

  const iconFor = name => directory.locator('div:has(> h3)').filter({ hasText: name }).locator('svg[aria-hidden="true"]');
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
  assert.equal(await directory.locator('img').count(), expected.length - 1);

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
