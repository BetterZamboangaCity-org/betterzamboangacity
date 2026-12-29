import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const houseIntro = 'Select a District Representative below to explore their September 2026 legislative records, principal authored bills, co-authored bills, and official bill history.';
// [route, exact header description (null: none), page hides the top bar, content selector (default: first block after the header)]
const routes = [
  ['/about', null],
  ['/privacy', null],
  ['/terms', null],
  ['/contact/disaster', 'Emergency hotlines, interactive facilities map, and step-by-step guidance for Zamboangueños.'],
  ['/government/barangays', 'Explore 98 barangay profiles. Population and urban/rural category follow PSA 2024 records. District membership follows the city directory. These fields were checked on 30 November 2026. Other details come from retained captures and have not been re-verified.'],
  ['/government/barangays/ayala', 'Zamboanga City · District 1 · Captured coast: West Coast · ZIP 7000', false, 'main > div > div'],
  ['/government/barangay-not-found', 'The requested barangay record is unavailable.'],
  ['/open-data', null],
  ['/ordinances/regulatory-ordinances', 'Browse all regulatory ordinance records captured from Ley de Zamboanga by title, number, year, and subject tag.'],
  ['/ordinances/revenue-ordinances', 'Browse Zamboanga City revenue ordinances scraped from the city’s official revenue inventory, paired with plain-language ELI5 summaries and direct PDF links.'],
  ['/ordinances/appropriation-ordinances', 'Browse Zamboanga City appropriation and budget ordinances scraped from the city’s official inventory, paired with plain-language ELI5 summaries and direct PDF links.'],
  ['/services', 'Open a service to read its requirements, steps, fees and source notes from the 2026 Citizen’s Charter.'],
  ['/services/administrator-cold-storage', 'Deposit commodities for cold storage and retrieve them after payment.', true],
  ['/services/command-center-emergency-911', 'The general public can report emergencies through the city’s 911 hotline service.', true],
  ['/site-map', null],
  ['/404', 'The address may be incorrect, or this page may no longer be available.', true, '[data-page-header] a'],
  ['/zamboanga-city/flood-control', 'Interactive civic transparency directory for 34 DPWH flood control structure contracts in Zamboanga City.'],
  ['/zamboanga-city/history', 'From the early Malay settlers of "Jambangan" to the founding of Fort Pilar and modern historical resilience, explore the vibrant legacy of Asia\'s Latin City.'],
  ['/zamboanga-city/house-of-representatives', null],
  ['/zamboanga-city/house-of-representatives?district=district-1', null],
  ['/zamboanga-city/house-of-representatives?district=district-2', null],
  ['/zamboanga-city/officials', 'Explore the directory of Mayors, Vice Mayors, and City Councilors serving Zamboanga City across Philippine National and Local Elections (2001–2025).'],
  ['/zamboanga-city/schools', 'Retained basic-education (DepEd) and higher-education (CHED) directory snapshots for Zamboanga City, grouped by sector. Filter basic-education schools by level, public or private, and curricular classification, and filter higher-education institutions by CHED type. This is an independent, volunteer-run civic portal, not an official government website.'],
  ['/zamboanga-city/minimum-wage', 'Check current statutory minimum wage rates for private-sector and domestic workers in Zamboanga City, verify official RTWPB IX wage orders, and follow the steps to file a wage complaint with DOLE.'],
];
// Six Vinta colours: lavender, sky, mint, slate, coral, gold.
const stripeColours = ['rgb(192, 132, 252)', 'rgb(56, 189, 248)', 'rgb(74, 222, 128)', 'rgb(71, 85, 105)', 'rgb(252, 165, 165)', 'rgb(253, 224, 71)'];

const browser = await launchBrowser();
try {
  const errors = [];
  const queue = [...routes];
  // Most of each check is waiting for the network to go idle, so four tabs share the routes.
  await Promise.all(Array.from({ length: 4 }, async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
    while (queue.length) {
      const [route, description, noTopBar, content = 'main > [data-page-header] ~ :is(div, section, article)'] = queue.shift();
      for (const width of [1280, 375]) {
        await page.setViewportSize({ width, height: 720 });
        await page.goto(base + route, { waitUntil: 'networkidle' });
        // A slow server can leave a quiet gap between module requests. The next goto would cancel the rest, which WebKit reports as page errors.
        await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
        const label = `${route} at ${width}px`;
        assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1, `${label} has one h1`);
        const header = page.locator('main [data-page-header]');
        assert.equal(await header.count(), 1, `${label} has one page header`);
        assert.equal(await header.locator('h1').count(), 1, `${label} h1 is inside the page header`);
        const stripes = await page.locator('[data-brand-stripe]').evaluateAll(stripes => stripes.map(stripe => ({
          place: stripe.closest('#site-header') ? 'nav' : stripe.closest('main') ? 'header' : stripe.closest('footer') ? 'footer' : 'top',
          colours: [...stripe.children].map(span => getComputedStyle(span).backgroundColor),
        })));
        assert.deepEqual(stripes.map(stripe => stripe.place), [...noTopBar ? [] : ['top'], 'nav', 'header', 'footer'], `${label} has the stripe in the top bar, site header nav, page header and footer`);
        for (const stripe of stripes) assert.deepEqual(stripe.colours, stripeColours, `${label} ${stripe.place} stripe uses the Vinta colours`);
        if (width === 375) { assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${label} has no horizontal overflow`); continue; }
        const text = await header.locator('h1 + p').allTextContents();
        assert.deepEqual(text, description ? [description] : [], `${label} header description`);
        // Text left edge of the header and of the content (the container, or the card the container deliberately holds).
        const edge = await page.locator(content).first().evaluate(element => element.getBoundingClientRect().left + parseFloat(getComputedStyle(element).paddingLeft));
        assert.ok(Math.abs(await header.locator('h1').evaluate(h1 => h1.getBoundingClientRect().left) - edge) <= 2, `${label} header text lines up with the content`);
        if (route.startsWith('/zamboanga-city/house-of-representatives')) {
          assert.equal(await page.getByText(houseIntro).count(), route.includes('?') ? 0 : 1, `${label} list intro shows only in the list view`);
        }
      }
    }
  }));
  assert.deepEqual(errors, [], 'No page errors');
  console.log(`PASS: ${routes.length} routes share one page header; descriptions, 1280px alignment and Vinta stripes (top bar, header, footer) hold; no overflow at 375px`);
} finally {
  await browser.close();
}
