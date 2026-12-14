// The API explorer against a running app: client navigation, live GET, keyboard, narrow screens and failures.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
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
    assert.equal(await links.count(), 11);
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
    assert.equal(await operations(page).count(), 11, `Visit ${visit}: eleven routes`);
    assert.equal(await page.locator('#swagger-ui .swagger-ui').count(), 1, `Visit ${visit}: one explorer`);
    assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1, `Visit ${visit}: one h1`);
    assert.equal(await page.locator('main').count(), 1, `Visit ${visit}: one main element`);
    assert.equal(await page.getByRole('main').count(), 1, `Visit ${visit}: one main landmark`);
    assert.ok(await page.evaluate(() => window.sameDocument), `Visit ${visit}: no full reload`);

    if (shots && visit === 1) await page.screenshot({ path: `${shots}/desktop.png`, fullPage: true });
    // Keyboard only: open the route, enable it and send the request.
    const path = visit === 1 ? '/api/v1/barangays.json' : '/api/v1/officials.json';
    const operation = operations(page).filter({ has: page.locator(`[data-path="${path}"]`) });
    const summary = operation.locator('.opblock-summary-control');
    await summary.focus();
    await page.keyboard.press('Enter');
    const source = operation.locator('.opblock-description-wrapper a').first();
    await source.waitFor();
    assert.ok(await source.evaluate((link) => getComputedStyle(link).textDecorationLine.includes('underline')), 'Source links are underlined');
    await page.getByRole('button', { name: 'Try it out' }).focus();
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none', 'Focus is visible');
    await page.keyboard.press('Enter');
    const execute = page.getByRole('button', { name: 'Execute' });
    await execute.focus();
    const cookies = await page.context().cookies(base + path);
    assert.ok(cookies.some(({ name }) => name === 'explorer_test'), 'A cookie applies to the API route');
    const [request] = await Promise.all([
      page.waitForRequest((candidate) => candidate.url().endsWith(path)),
      page.keyboard.press('Enter'),
    ]);
    assert.equal(request.method(), 'GET');
    assert.equal(request.url(), base + path, 'Try it out stays on this origin');
    assert.equal((await request.allHeaders()).cookie, undefined, 'No cookie is sent');
    await operation.locator('.live-responses-table tbody .response-col_status').filter({ hasText: '200' }).waitFor();
    const result = await operation.locator('.live-responses-table .response-col_description pre').first().textContent();
    if (visit === 1) assert.match(result, /"slug": "ayala"/);
    else {
      const records = JSON.parse(result);
      assert.equal(records.length, 118);
      assert.equal(records.filter(row => row.photoUrl === null).length, 100);
      assert.equal(records[100].photoUrl, 'https://www.betterzamboangacity.org/images/officials/bong-atilano.webp');
      assert.equal(records[116].photoUrl, 'https://www.betterzamboangacity.org/images/officials/khymer-olaso.webp');
      assert.equal(records[117].photoUrl, 'https://www.betterzamboangacity.org/images/officials/beng-climaco.webp');
    }
    assert.deepEqual(JSON.parse(result), await (await request.response()).json(), 'Small responses stay complete');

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
  assert.equal(await operations(page).count(), 11, 'The local document stays in use');
  assert.ok(!external.some((url) => url.startsWith('https://example.com')), 'No remote document is requested');

  // The GET and the download return the full dataset. Only the inline result is limited.
  for (const [path, width] of [['/api/v1/ordinances/regulatory.json', 1280], ['/api/v1/ordinances.json', 320]]) {
    await page.setViewportSize({ width, height: 800 });
    const block = operations(page).filter({ has: page.locator(`[data-path="${path}"]`) });
    await block.locator('.opblock-summary-control').press('Enter');
    await block.getByRole('button', { name: 'Try it out' }).press('Enter');
    const execute = block.getByRole('button', { name: 'Execute' });
    const [response] = await Promise.all([page.waitForResponse(base + path), execute.press('Enter')]);
    assert.equal(response.request().method(), 'GET');
    const records = await response.json();
    assert.ok(records.length > 800);
    const live = block.locator('.live-responses-table');
    const body = live.locator('pre').first();
    await body.waitFor();
    const excerpt = await body.textContent();
    assert.ok(excerpt.length <= 16384, `Bounded preview for ${path}, got ${excerpt.length} characters`);
    assert.deepEqual(JSON.parse(excerpt), records.slice(0, 1));
    assert.match(await live.innerText(), /preview/i);
    assert.equal(await live.locator('button, .download-contents').count(), 0);
    const link = live.getByRole('link', { name: 'Download full JSON' });
    await link.focus();
    await link.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (shots) await page.screenshot({ path: `${shots}/preview-${width}.png` });
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')]);
    assert.equal(download.url(), base + path);
    assert.ok((await readFile(await download.path())).equals(await response.body()));
    // A rerun can return a single oversized record, then a server error.
    if (width === 1280) {
      await page.route(base + path, (route) => route.fulfill({ json: [{ ...records[0], official_title: 'x'.repeat(100000) }] }), { times: 1 });
      await execute.press('Enter');
      await live.getByText(/too large/i).waitFor({ timeout: 5000 });
      assert.ok((await live.innerText()).length < 16384);
      assert.ok(await link.isVisible());

      await page.route(base + path, (route) => route.fulfill({ status: 503, json: { message: 'Service unavailable' } }), { times: 1 });
      await execute.press('Enter');
      await live.locator('.response-col_status').filter({ hasText: '503' }).waitFor();
      assert.match(await live.innerText(), /Service unavailable/);
      assert.doesNotMatch(await live.innerText(), /preview|download full JSON/i);
    }
    await block.getByRole('button', { name: 'Clear' }).press('Enter');
    await live.waitFor({ state: 'detached' });
    await block.locator('.opblock-summary-control').press('Enter');
  }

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

  assert.deepEqual(errors, [], 'No page errors after reruns');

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
