import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import portraits from '../src/content/city-officials/portraits.json' with { type: 'json' };
import { launchBrowser } from './browser.mjs';

const baseURL = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://127.0.0.1:4321';
const photoRoot = '/images/officials/';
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

assert.equal(portraits.length, expected.length);
for (const [name, slug] of expected) {
  const portrait = portraits.find(record => record.fullName === name);
  assert.equal(portrait?.photoUrl, photoRoot + slug + '.webp', name);
  const file = readFileSync(new URL('../public' + portrait.photoUrl, import.meta.url));
  assert.equal(createHash('sha256').update(file).digest('hex'), portrait.sha256, name);
}

const browser = await launchBrowser();
try {
  const page = await browser.newPage({ baseURL });
  const cityRequests = [];
  const viceMayor = expected[1][0];
  let failViceMayor = false;
  let releaseFailure;
  const failureReady = new Promise(resolve => { releaseFailure = resolve; });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'zamboangacity.gov.ph' || url.hostname.endsWith('.zamboangacity.gov.ph')) {
      cityRequests.push(url.href);
    }
    if (url.origin !== new URL(baseURL).origin) return route.abort();
    if (failViceMayor && url.pathname === '/images/officials/beng-climaco.webp') {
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
  const hydrated = directory.locator('astro-island:not([ssr])').filter({ hasText: 'Mayor’s portrait' });
  await page.goto('/zamboanga-city/officials', { waitUntil: 'domcontentloaded' });
  await hydrated.waitFor();
  assert.equal(await directory.getByRole('link', { name: 'City Government of Zamboanga' }).getAttribute('href'), 'https://zamboangacity.gov.ph/city-council/');
  assert.equal(await directory.locator('img').count(), 18);
  const mayor = directory.getByRole('img', { name: 'OLASO, KHYMER TAING' });
  for (const [name, slug] of expected) {
    const photo = directory.getByRole('img', { name, exact: true });
    assert.equal(await photo.getAttribute('src'), photoRoot + slug + '.webp', name);
    assert.equal(await photo.getAttribute('loading'), 'lazy');
    await decodePhoto(photo);
    assert.deepEqual(await photo.evaluate(image => [image.naturalWidth, image.naturalHeight]), [256, 256], name);
  }

  await page.getByRole('button', { name: '2019 Election' }).press('Enter');
  await mayor.waitFor({ state: 'hidden' });
  await directory.getByRole('heading', { name: 'OLASO, KHYMER TAING' }).waitFor();
  assert.equal(await directory.locator('img').count(), 0);

  await page.getByRole('button', { name: '2025 Election' }).press('Enter');
  await mayor.waitFor();
  // Reload to discard decoded photos. Hold the 404 until React has mounted.
  failViceMayor = true;
  await page.reload({ waitUntil: 'domcontentloaded' });
  await hydrated.waitFor();
  releaseFailure();
  const search = directory.getByLabel('Search city officials');
  await search.fill('Climaco');
  await directory.getByRole('heading', { name: viceMayor }).waitFor();
  const icon = directory.locator('div:has(> h3)').filter({ hasText: viceMayor }).locator('svg');
  await icon.waitFor();
  await search.fill('');
  await icon.waitFor();
  assert.equal(await directory.locator('img').count(), 17);

  // Simulate a request that fails before hydration installs the error handler.
  let resume;
  const paused = new Promise(resolve => { resume = resolve; });
  await page.route('**/*', async route => {
    if (route.request().url().includes('CityOfficialsDirectory')) await paused;
    await route.fallback();
  });
  await page.goto('/zamboanga-city/officials', { waitUntil: 'commit' });
  try {
    await page.waitForFunction(name => {
      const photo = document.querySelector(`astro-island[ssr] img[alt="${name}"]`);
      return photo?.complete && !photo.naturalWidth;
    }, viceMayor);
  } finally {
    resume();
  }
  await hydrated.waitFor();
  await icon.waitFor();
  assert.deepEqual(cityRequests, []);
} finally {
  await browser.close();
}
