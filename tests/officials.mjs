import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { launchBrowser } from './browser.mjs';

const baseURL = process.env.BASE_URL || process.env.TEST_BASE_URL || 'http://127.0.0.1:4321';
const uploads = 'https://zamboangacity.gov.ph/wp-content/uploads/2025/';
// City Council caption matches. The gallery displays Sadain before Macrohon.
const council = [
  ['CLIMACO, BENG GARCIA', '09/18-scaled.jpg'],
  ['MACROHON, LIT-LIT ACEBUQUE', '09/1-768x960.jpg'],
  ['VICENTE, DAN SAMSON', '09/2-768x960.jpg'],
  ['SADAIN, MEL KIRAM', '09/3-768x960.jpg'],
  ['ESTEBAN, JOEL HAJIM', '09/4-768x960.jpg'],
  ['JIMENEZ, VLADIMIR TORNANDIZO', '09/5-768x960.jpg'],
  ['OMAGA, KING KASIM', '09/6-768x960.jpg'],
  ['ATILANO, BONG CATAMPONGAN', '09/7-768x960.jpg'],
  ['ENRIQUEZ, GIAN UCHIDA', '09/8-1-768x960.jpg'],
  ['SIASON, JAMES PANTALEON', '09/9-768x960.jpg'],
  ['GUINGONA, BG BARANDINO', '09/10-768x960.jpg'],
  ['EDDING, JIHAN REBOLLOS', '10/HON.-JIHAN-EL-R.-EDDING-1-1-768x960.jpg'],
  ['VILLAFLORES, KIM DIME', '09/12-1-768x960.jpg'],
  ['NAVARRO, JUNNIE DE VERA', '09/13-1-768x960.jpg'],
  ['NUÑO, HANNAH MACROHON', '09/14-1-768x960.jpg'],
  ['ATILANO, KAP FRED', '09/15-1-768x960.jpg'],
  ['BAYOGING, REY BAYONA', '09/16-1-768x960.jpg'],
];

const browser = await launchBrowser();
try {
  const page = await browser.newPage({ baseURL });
  const requests = new Map();
  let failViceMayor = false;
  let releaseFailure;
  const failureReady = new Promise(resolve => { releaseFailure = resolve; });
  await page.route('**/*', async route => {
    const request = route.request();
    const url = request.url();
    if (new URL(url).origin === new URL(baseURL).origin) return route.continue();
    if (!url.startsWith(uploads)) return route.abort();
    requests.set(url, request.headers().referer);
    if (failViceMayor && url === uploads + council[0][1]) {
      await failureReady;
      return route.fulfill({ status: 404 });
    }
    return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"/>' });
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
  await decodePhoto(mayor);
  const src = await mayor.getAttribute('src');
  assert.equal(src, '/images/officials/khymer-olaso.jpg');
  assert.equal(createHash('sha256').update(await (await page.request.get(src)).body()).digest('hex'),
    '333dd01dc2df692c03a24ee57b2be8d7fb6d4d826e17abcdc0a205c16a7c1ce5');
  for (const [name, file] of council) {
    const photo = directory.getByRole('img', { name, exact: true });
    assert.equal(await photo.getAttribute('src'), uploads + file, name);
    assert.equal(await photo.getAttribute('loading'), 'lazy');
    await decodePhoto(photo);
    assert.ok(requests.has(uploads + file), name);
    assert.equal(requests.get(uploads + file), undefined, name);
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
  await directory.getByRole('heading', { name: council[0][0] }).waitFor();
  const icon = directory.locator('div:has(> h3)').filter({ hasText: council[0][0] }).locator('svg');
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
    }, council[0][0]);
  } finally {
    resume();
  }
  await hydrated.waitFor();
  await icon.waitFor();
} finally {
  await browser.close();
}
