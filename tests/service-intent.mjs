import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';
import { mkdir } from 'node:fs/promises';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4321';
const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
  const visit = async (url) => {
    // Hard-load cases must not inherit a hover-prefetch timer from the previous page.
    // WebKit can report that fetch as an access-control error during document replacement.
    await page.mouse.move(0, 0);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  };
  const traverse = async (direction) => {
    await page.evaluate(() => {
      window.__historyReady = false;
      document.addEventListener('astro:page-load', () => { window.__historyReady = true; }, { once: true });
    });
    await page[direction]({ waitUntil: 'commit' });
    await page.waitForFunction(() => window.__historyReady === true);
  };
  const hydrationErrors = [];
  page.on('console', (message) => {
    if (/hydration|hydrating|server rendered/i.test(message.text())) hydrationErrors.push(message.text());
  });
  page.on('pageerror', (error) => hydrationErrors.push(error.message));
  const queryInput = () => page.getByRole('textbox', { name: 'Search city services', exact: true });
  const resultCategories = async () => [...new Set(await page.locator('main a[href^="/services/"] > p:first-child').allTextContents())];
  const checkSearch = async (path, search, expected) => {
    await visit(baseURL + path);
    await queryInput().waitFor();
    await page.waitForFunction((value) => document.querySelector('input[aria-label="Search city services"]')?.value === value, search);
    assert.equal(await queryInput().inputValue(), search);
    assert.ok((await resultCategories()).includes(expected), `Search has results in ${expected}`);
  };
  await checkSearch('/services?search=birth%20certificate', 'birth certificate', 'Certificates & Vital Records');
  await checkSearch('/services?q=business%20permit', 'business permit', 'Business, Trade & Investment');
  await page.mouse.move(0, 0);
  await page.reload();
  await page.waitForFunction(() => document.querySelector('input[aria-label="Search city services"]')?.value === 'business permit');
  assert.ok((await resultCategories()).includes('Business, Trade & Investment'));
  const categories = [
    ['vital-records', 'Certificates & Vital Records'],
    ['business-trade', 'Business, Trade & Investment'],
    ['social-services', 'Social Services & Assistance'],
    ['health-wellness', 'Health & Wellness'],
    ['taxation-payments', 'Taxation & Payments'],
    ['agriculture-economic', 'Agriculture & Economic Development'],
    ['infrastructure-public-works', 'Infrastructure & Public Works'],
    ['education-scholarship', 'Education & Scholarship'],
    ['public-safety', 'Public Safety & Security'],
    ['environment-resources', 'Environment & Natural Resources'],
    ['Business, Trade and Investment', 'Business, Trade & Investment'],
    ['Certificates and Vital Records', 'Certificates & Vital Records'],
    ['Health and Wellness', 'Health & Wellness'],
  ];
  for (const [category, title] of categories) {
    await visit(`${baseURL}/services?category=${encodeURIComponent(category)}`);
    await page.getByRole('status').filter({ hasText: title }).waitFor();
    assert.deepEqual(await resultCategories(), [title]);
  }
  await checkSearch('/services?search=tax&q=birth', 'tax', 'Taxation & Payments');
  await visit(baseURL + '/services?search=unlisted-service');
  await page.getByRole('heading', { name: 'No indexed services found' }).waitFor();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  assert.ok((await resultCategories()).length >= 10, 'Clearing filters restores the full service directory');
  assert.equal(new URL(page.url()).search, '');
  await visit(baseURL + '/services?category=not-a-real-category');
  await page.getByRole('heading', { name: 'No indexed services found' }).waitFor();
  assert.match(await page.getByRole('status').textContent(), /Unknown category/);
  await page.getByRole('button', { name: 'Browse all services', exact: true }).click();
  await queryInput().fill('health certificate');
  await page.waitForURL(url => url.searchParams.get('search') === 'health certificate', { waitUntil: 'commit' });
  assert.equal(new URL(page.url()).searchParams.get('search'), 'health certificate');
  await page.mouse.move(0, 0);
  await page.reload();
  await page.waitForFunction(() => document.querySelector('input[aria-label="Search city services"]')?.value === 'health certificate');
  assert.ok((await resultCategories()).includes('Health & Wellness'));

  await visit(baseURL);
  await page.getByRole('textbox', { name: 'Search for city services', exact: true }).fill('birth certificate');
  await page.getByRole('button', { name: 'Submit search', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/services' && url.searchParams.get('search') === 'birth certificate', { waitUntil: 'commit' });
  await page.waitForFunction(() => document.querySelector('input[aria-label="Search city services"]')?.value === 'birth certificate');
  assert.ok((await resultCategories()).includes('Certificates & Vital Records'));
  await traverse('goBack');
  await page.getByRole('textbox', { name: 'Search for city services', exact: true }).waitFor();
  await traverse('goForward');
  await page.waitForFunction(() => document.querySelector('input[aria-label="Search city services"]')?.value === 'birth certificate');
  assert.ok((await resultCategories()).includes('Certificates & Vital Records'));

  await visit(baseURL);
  await page.getByRole('textbox', { name: 'Search for city services', exact: true }).fill('birth');
  await page.getByRole('link', { name: /Civil Registry & Birth Certificate/ }).click();
  await page.waitForFunction(() => document.querySelector('input[aria-label="Search city services"]')?.value === 'birth');
  assert.ok((await resultCategories()).includes('Certificates & Vital Records'));
  await visit(baseURL);
  await page.getByRole('link', { name: 'Health Certificate', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('input[aria-label="Search city services"]')?.value === 'health certificate');
  assert.ok((await resultCategories()).includes('Health & Wellness'));

  const cards = [
    ['Health & Wellness', 'health-wellness', 'Health & Wellness'],
    ['Business Permits & Trade', 'business-trade', 'Business, Trade & Investment'],
    ['Certificates & Vital Records', 'vital-records', 'Certificates & Vital Records'],
  ];
  for (const [name, category, title] of cards) {
    await visit(baseURL);
    await page.getByRole('link').filter({ has: page.getByRole('heading', { name, exact: true }) }).click();
    await page.waitForURL(`**/services?category=${category}`, { waitUntil: 'commit' });
    await page.getByRole('status').filter({ hasText: title }).waitFor();
    assert.deepEqual(await resultCategories(), [title]);
  }
  await visit(baseURL + '/services?search=Annual%20Business%20Permit%20Renewal');
  await page.waitForFunction(() => document.querySelector('#service-search')?.value === 'Annual Business Permit Renewal');
  const prefetch = page.waitForResponse(response => new URL(response.url()).pathname === '/services/renew-business-permit');
  await page.locator('main a[href^="/services/renew-business-permit"]').hover();
  assert.equal((await prefetch).status(), 200, 'An intentional service-card hover still prefetches its page');
  await visit(baseURL + '/services?category=business-trade');
  await page.getByRole('status').filter({ hasText: 'Business, Trade & Investment' }).waitFor();
  // Category navigation stays useful when Astro swaps a page at the same path.
  await page.locator('footer').getByRole('link', { name: 'Certificates and Vital Records', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Certificates & Vital Records' }).waitFor();
  assert.ok((await resultCategories()).includes('Certificates & Vital Records'));
  await traverse('goBack');
  await page.getByRole('status').filter({ hasText: 'Business, Trade & Investment' }).waitFor();
  assert.ok((await resultCategories()).includes('Business, Trade & Investment'));

  await visit(baseURL);
  const serviceLinks = await page.getByRole('navigation', { name: 'Main Navigation' })
    .locator('a[href*="/services?category="]').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  assert.deepEqual(serviceLinks, categories.slice(0, 10).map(([id]) => `/services?category=${id}`));
  await visit(baseURL + '/services?search=health%20certificate');
  await page.waitForFunction(() => document.querySelector('input[aria-label="Search city services"]')?.value === 'health certificate');
  assert.ok((await resultCategories()).includes('Health & Wellness'));
  const evidence = process.env.SCREENSHOT_DIR;
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
    await page.screenshot({ path: `${evidence}/services-desktop.png`, fullPage: true });
    await page.setViewportSize({ width: 375, height: 900 });
    const content = page.locator('#main-content');
    const bounds = await content.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 375, 'Service content fits mobile viewport');
    await page.screenshot({ path: `${evidence}/services-mobile.png`, fullPage: true });
    await queryInput().fill('unknown-service');
    await page.getByRole('heading', { name: 'No indexed services found' }).waitFor();
    await content.screenshot({ path: `${evidence}/services-empty-mobile.png` });
  }
  assert.deepEqual(hydrationErrors, [], 'No hydration warnings or uncaught page errors');
  console.log('PASS: service results preserve search/q precedence, 13 legacy category URLs, reload/clear/unknown, home submit/suggestion/popular/cards, Astro navigation/back/forward; no hydration warnings or page errors');
} finally {
  await browser.close();
}
