// The API explorer against a running app: client navigation, live GET, keyboard, narrow screens and failures.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { launchBrowser } from './browser.mjs';

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const shots = process.env.SCREENSHOT_DIR;
if (shots) await mkdir(shots, { recursive: true });

const browser = await launchBrowser();
try {
  const open = async (options = {}) => {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, ...options })).newPage();
    const external = [];
    await page.route('**/*', (route) => {
      if (new URL(route.request().url()).origin === new URL(base).origin) return route.continue();
      external.push(route.request().url());
      return route.abort();
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    return { page, external, errors };
  };
  const operations = (page) => page.locator('#swagger-ui .opblock');
  const barangays = (page) => page.locator('#swagger-ui .opblock').filter({ has: page.locator('[data-path="/api/v1/barangays.json"]') });

  const checkFallback = async (page) => {
    const summary = page.locator('summary').filter({ hasText: 'Direct JSON links' });
    await summary.focus();
    await page.keyboard.press('Enter');
    const links = page.locator('li[data-route] a');
    assert.equal(await links.count(), 10);
    for (const link of await links.all()) assert.ok(await link.isVisible());
    assert.ok(await page.getByRole('link', { name: 'OpenAPI 3.1 document' }).isVisible());
  };

  const { page, external, errors } = await open();
  await page.context().addCookies([{ name: 'explorer_test', value: 'present', url: base }]);
  await page.goto(`${base}/open-data`);
  await page.evaluate(() => { window.sameDocument = true; });

  for (const visit of [1, 2]) {
    // Astro client navigation, both the first time and on a revisit.
    await page.getByRole('link', { name: 'API reference' }).click();
    await page.waitForURL(`${base}/open-data/api`);
    await operations(page).first().waitFor();
    assert.equal(await operations(page).count(), 10, `Visit ${visit}: ten routes`);
    assert.equal(await page.locator('#swagger-ui .swagger-ui').count(), 1, `Visit ${visit}: one explorer`);
    assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1, `Visit ${visit}: one h1`);
    assert.equal(await page.locator('main').count(), 1, `Visit ${visit}: one main element`);
    assert.equal(await page.getByRole('main').count(), 1, `Visit ${visit}: one main landmark`);
    assert.ok(await page.evaluate(() => window.sameDocument), `Visit ${visit}: no full reload`);

    if (shots && visit === 1) await page.screenshot({ path: `${shots}/desktop.png`, fullPage: true });
    // Keyboard only: open the route, enable it and send the request.
    const summary = barangays(page).locator('.opblock-summary-control');
    await summary.focus();
    await page.keyboard.press('Enter');
    const source = barangays(page).locator('.opblock-description-wrapper a').first();
    await source.waitFor();
    assert.ok(await source.evaluate((link) => getComputedStyle(link).textDecorationLine.includes('underline')), 'Source links are underlined');
    await page.getByRole('button', { name: 'Try it out' }).focus();
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none', 'Focus is visible');
    await page.keyboard.press('Enter');
    const execute = page.getByRole('button', { name: 'Execute' });
    await execute.focus();
    const cookies = await page.context().cookies(`${base}/api/v1/barangays.json`);
    assert.ok(cookies.some(({ name }) => name === 'explorer_test'), 'A cookie applies to the API route');
    const [request] = await Promise.all([
      page.waitForRequest((candidate) => candidate.url().endsWith('/api/v1/barangays.json')),
      page.keyboard.press('Enter'),
    ]);
    assert.equal(request.method(), 'GET');
    assert.equal(request.url(), `${base}/api/v1/barangays.json`, 'Try it out stays on this origin');
    assert.equal((await request.allHeaders()).cookie, undefined, 'No cookie is sent');
    await barangays(page).locator('.live-responses-table tbody .response-col_status').filter({ hasText: '200' }).waitFor();
    assert.match(await barangays(page).locator('.live-responses-table .response-col_description pre').first().textContent(), /"slug": "ayala"/);

    if (visit === 1) {
      if (shots) await page.screenshot({ path: `${shots}/explorer-desktop.png` });
      await page.goBack();
      await page.waitForURL(`${base}/open-data`);
    }
  }
  assert.ok(external.every((url) => !/swagger|validator|petstore/i.test(url)), 'No external validator or Swagger request');
  assert.deepEqual(errors, [], 'No page errors');

  // A remote specification in the address is ignored.
  await page.goto(`${base}/open-data/api?url=https://example.com/other.json`);
  await operations(page).first().waitFor();
  assert.equal(await operations(page).count(), 10, 'The local document stays in use');
  assert.ok(!external.some((url) => url.startsWith('https://example.com')), 'No remote document is requested');

  // Narrow screen, with a response open.
  await page.setViewportSize({ width: 320, height: 800 });
  if (shots) await page.screenshot({ path: `${shots}/mobile.png`, fullPage: true });
  await barangays(page).locator('.opblock-summary-control').click();
  await page.getByRole('button', { name: 'Try it out' }).click();
  await page.getByRole('button', { name: 'Execute' }).click();
  await barangays(page).locator('.live-responses-table tbody .response-col_status').waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal overflow at 320px');
  if (shots) {
    await barangays(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${shots}/explorer-mobile.png` });
  }

  // The document or the bundle does not load: say so and keep the way out.
  for (const pattern of ['**/openapi.json', /swagger-ui-es-bundle/]) {
    const failed = await open();
    await failed.page.route(pattern, (route) => route.abort());
    await failed.page.goto(`${base}/open-data/api`);
    await failed.page.getByRole('status').filter({ hasText: 'could not load' }).waitFor();
    await checkFallback(failed.page);
    if (shots && typeof pattern === 'string') await failed.page.screenshot({ path: `${shots}/explorer-load-failure.png` });
  }

  const plain = await open({ javaScriptEnabled: false });
  await plain.page.goto(`${base}/open-data/api`);
  // Playwright text locators skip <noscript>, so select the element.
  const notice = plain.page.locator('main noscript p');
  assert.ok(await notice.isVisible(), 'No-JavaScript notice is shown');
  assert.match(await notice.textContent(), /needs JavaScript/);
  assert.equal(await plain.page.getByRole('link', { name: 'OpenAPI 3.1 document' }).getAttribute('href'), '/openapi.json');

  await checkFallback(plain.page);
  for (const width of [1280, 320]) {
    await plain.page.setViewportSize({ width, height: 900 });
    assert.ok(await plain.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (shots) await plain.page.screenshot({ path: `${shots}/fallback-${width}.png`, fullPage: true });
  }
  console.log('PASS: API explorer loads, revisits, sends a same-origin GET by keyboard, fits 320px and fails safely');
} finally {
  await browser.close();
}
