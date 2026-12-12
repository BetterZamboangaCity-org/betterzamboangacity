import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const routes = [
  '/about', '/contact/disaster', '/government/barangays', '/government/barangays?slug=ayala', '/open-data',
  '/ordinances/regulatory-ordinances', '/ordinances/revenue-ordinances', '/ordinances/appropriation-ordinances',
  '/services', '/services/administrator-cold-storage', '/site-map', '/does-not-exist',
  '/zamboanga-city/flood-control', '/zamboanga-city/history', '/zamboanga-city/house-of-representatives', '/zamboanga-city/officials',
];
// Six Vinta colours: lavender, sky, mint, slate, coral, gold.
const logoColours = ['rgb(192, 132, 252)', 'rgb(56, 189, 248)', 'rgb(74, 222, 128)', 'rgb(71, 85, 105)', 'rgb(252, 165, 165)', 'rgb(253, 224, 71)'];

const browser = await launchBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  for (const route of routes) {
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 720 });
      await page.goto(base + route, { waitUntil: 'networkidle' });
      const label = `${route} at ${width}px`;
      assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1, `${label} has one h1`);
      const header = page.locator('main [data-page-header]');
      assert.equal(await header.count(), 1, `${label} has one page header`);
      assert.equal(await header.locator('h1').count(), 1, `${label} h1 is inside the page header`);
      const colours = await header.locator('[data-brand-stripe] > span').evaluateAll(spans => spans.map(span => getComputedStyle(span).backgroundColor));
      assert.deepEqual(colours, logoColours, `${label} header stripe uses the Vinta colours`);
      if (width === 375) assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label} has no horizontal overflow`);
    }
  }
  assert.deepEqual(errors, [], 'No page errors');
  console.log(`PASS: ${routes.length} routes share one page header with the Vinta stripe; no overflow at 375px`);
} finally {
  await browser.close();
}
