import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4321';
const stripe = ['rgb(192, 132, 252)', 'rgb(56, 189, 248)', 'rgb(74, 222, 128)', 'rgb(71, 85, 105)', 'rgb(252, 165, 165)', 'rgb(253, 224, 71)'];
const expected = {
  'Brand blue': '#0032A0', 'Brand blue dark': '#00266F', 'Brand red': '#B32435',
  'Ink': '#0F172A', 'Paper': '#FFFFFF', 'Paper tint': '#F0F9FF', 'Vinta lavender': '#C084FC', 'Vinta sky': '#38BDF8', 'Vinta mint': '#4ADE80',
  'Vinta slate': '#475569', 'Vinta coral': '#FCA5A5', 'Vinta gold': '#FDE047',
  'Wordmark blue': '#2563EB', 'Wordmark blue (dark ground)': '#3B82F6',
  'Wordmark amber': '#B45309', 'Wordmark amber (dark ground)': '#FBBF24',
};
const rgb = hex => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const browser = await launchBrowser();
try {
  const page = await browser.newPage();
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
  const response = await page.goto(`${baseURL}/branding`, { waitUntil: 'domcontentloaded' });
  assert.equal(response.status(), 200);
  assert.equal(await page.locator('h1').count(), 1, 'One h1');
  assert.equal(await page.locator('[data-page-header] h1').count(), 1, 'The h1 is in the page header');

  const segments = page.locator('[data-page-header] [data-brand-stripe] > span');
  assert.deepEqual(await segments.evaluateAll(nodes => nodes.map(node => getComputedStyle(node).backgroundColor)), stripe);

  const swatches = await page.locator('[data-swatch]').evaluateAll(nodes => nodes.map(node => ({
    name: node.querySelector('[data-swatch-chip] p').textContent.trim(),
    hex: node.querySelector('[data-hex]').textContent.trim(),
    background: getComputedStyle(node.querySelector('[data-swatch-chip]')).backgroundColor,
  })));
  assert.deepEqual(swatches.map(s => s.name), Object.keys(expected), 'One swatch per token, in order');
  for (const { name, hex, background } of swatches) {
    assert.equal(hex, expected[name], `${name} prints its hex`);
    assert.equal(background, rgb(expected[name]), `${name} chip is ${expected[name]}`);
  }

  assert.equal(await page.getByRole('contentinfo').getByRole('link', { name: 'Brand Guidelines' }).getAttribute('href'), '/branding');

  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${baseURL}/branding`, { waitUntil: 'domcontentloaded' });
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth }));
    assert.ok(scrollWidth <= innerWidth, `No horizontal overflow at ${width}: ${scrollWidth} > ${innerWidth}`);
  }
  const dark = await browser.newContext({ colorScheme: 'dark' });
  const darkPage = await dark.newPage();
  await darkPage.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
  for (const path of ['/', '/about', '/services', '/zamboanga-city/minimum-wage', '/branding']) {
    // networkidle: a later navigation cancels in-flight feed/module requests, which WebKit reports as page errors.
    await darkPage.goto(`${baseURL}${path}`, { waitUntil: 'networkidle' });
    const { background, color, scheme } = await darkPage.evaluate(() => ({
      background: getComputedStyle(document.body).backgroundColor,
      color: getComputedStyle(document.body).color,
      scheme: getComputedStyle(document.documentElement).colorScheme,
    }));
    assert.equal(background, 'rgb(255, 255, 255)', `${path} body is white in dark mode`);
    assert.equal(color, 'rgb(23, 23, 23)', `${path} body text is dark in dark mode`);
    assert.match(scheme, /^(only light|light only)$/, `${path} opts out of dark mode, got "${scheme}"`);
  }
  await dark.close();
  console.log('PASS /branding: one h1, stripe colours, swatch hex, footer link, no overflow at 320 and 375, light in dark mode');
} finally {
  await browser.close();
}
