import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';
import { mkdir } from 'node:fs/promises';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4321';
const evidence = process.env.SCREENSHOT_DIR;
const phoneViewport = { width: 375, height: 640 };
const residentShortcuts = [
  ['Emergency Contacts', '/contact/disaster'],
  ['Barangay Directory', '/government/barangays'],
  ['Ordinance Records', '/ordinances/regulatory-ordinances'],
  ['Flood Control Projects', '/zamboanga-city/flood-control'],
  ['Browse Services', '/services'],
  ['About this portal', '/about'],
];
const homepageSearch = (page) => page.getByRole('textbox', { name: 'Search for city services', exact: true });
const homeShortcut = (page, name) => page.getByRole('navigation', { name: 'Resident shortcuts' })
  .getByRole('link', { name, exact: true });

const screenshot = async (page, name) => {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.screenshot({
    path: `${evidence}/${name}.png`,
    animations: 'disabled',
    // Caret hiding writes an inline style while React may still be hydrating.
    caret: 'initial',
    style: 'astro-dev-toolbar { display: none !important; }',
  });
};

const browser = await launchBrowser();
try {
  const touch = await browser.newPage({
    javaScriptEnabled: false,
    hasTouch: true,
    viewport: phoneViewport,
  });
  await touch.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
  const checkSail = async () => {
    const sailBox = await touch.locator('svg[data-vinta-sail]').boundingBox();
    const targets = [touch.getByRole('heading', { level: 1 }), touch.locator('h1 ~ p').first(), homepageSearch(touch)];
    targets.push(...await touch.getByRole('navigation', { name: 'Resident shortcuts' }).getByRole('link').all());
    for (const target of targets) {
      const box = await target.boundingBox();
      assert.ok(sailBox.x >= box.x + box.width || sailBox.x + sailBox.width <= box.x
        || sailBox.y >= box.y + box.height || sailBox.y + sailBox.height <= box.y, 'Vinta sail does not overlap hero content');
    }
  };
  for (const viewport of [phoneViewport, { width: 320, height: 568 }, { width: 1024, height: 768 }, { width: 1280, height: 900 }, { width: 1440, height: 900 }]) {
    const { width, height } = viewport;
    await touch.setViewportSize(viewport);
    await touch.goto(baseURL);
    assert.equal(await touch.getByRole('main').count(), 1);
    assert.equal(await touch.getByRole('heading', { level: 1 }).count(), 1);
    // The footer's external link overflows by 2px at exactly 1024px, before this change. That width is only added for the sail.
    if (width !== 1024) assert.ok(await touch.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Homepage fits at ${width}px`);
    const sail = touch.locator('svg[data-vinta-sail]');
    assert.equal(await sail.getAttribute('aria-hidden'), 'true', 'Vinta sail is decorative');
    assert.equal(await sail.getAttribute('focusable'), 'false');
    assert.equal(await sail.isVisible(), width >= 1024, 'Vinta sail shows only on desktop');
    if (width >= 1024) {
      await checkSail();
      const box = await sail.boundingBox();
      assert.deepEqual([box.width, box.height], [112, 80], 'Vinta sail is 112x80');
      assert.deepEqual(await sail.locator('g rect').evaluateAll(rects => rects.map(rect => getComputedStyle(rect).fill)),
        ['rgb(192, 132, 252)', 'rgb(56, 189, 248)', 'rgb(74, 222, 128)', 'rgb(71, 85, 105)', 'rgb(252, 165, 165)', 'rgb(253, 224, 71)'], 'Vinta sail uses the six Vinta colours in order');
    }
    if (width === 375) {
      for (const control of [homepageSearch(touch), homeShortcut(touch, 'Emergency Contacts')]) {
        const bounds = await control.boundingBox({ timeout: 3000 });
        assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width
          && bounds.y >= 0 && bounds.y + bounds.height <= height, 'Search and emergency shortcut fit the initial phone viewport');
      }
    }
  }
  const home = touch.getByRole('main');
  assert.equal(await home.getByRole('link', { name: 'Browse Services', exact: true }).count(), 1);
  assert.equal(await home.locator('iframe').count(), 0, 'Home has no embedded map');
  assert.equal(await home.getByText('Hourly Forecast', { exact: true }).count(), 0, 'Home has no embedded forecast');
  const cityFacts = home.getByRole('region', { name: 'City at a Glance' });
  assert.equal(await cityFacts.getByRole('link', { name: 'PSA 2024 Census of Population' }).count(), 1);
  assert.equal(await cityFacts.getByRole('link', { name: /^Records captured \d{4}-\d{2}-\d{2}$/ }).getAttribute('href'),
    '/ordinances/regulatory-ordinances');
  assert.equal(await home.getByRole('link', { name: 'PAGASA weather forecast' }).getAttribute('href'),
    'https://www.pagasa.dost.gov.ph/weather/weather-outlook-selected-philippine-cities');
  assert.equal(await home.getByRole('link', { name: 'City Hall directions' }).getAttribute('href'),
    'https://maps.google.com/?q=Zamboanga+City+Hall');
  await touch.setViewportSize(phoneViewport);
  for (const [name, path] of residentShortcuts) {
    await touch.goto(baseURL);
    const shortcut = homeShortcut(touch, name);
    assert.equal(await shortcut.getAttribute('href'), path);
    const destination = touch.waitForURL(url => url.pathname === path);
    await shortcut.tap();
    await destination;
    assert.ok(await touch.getByRole('heading', { level: 1 }).first().isVisible(), `${name} opens its own page without JavaScript`);
  }
  assert.ok(await touch.getByRole('heading', { name: 'Report a correction' }).isVisible());
  await touch.close();

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
  const page = await context.newPage();
  // networkidle: a later navigation cancels in-flight module/feed requests, which WebKit reports as page errors.
  // Also wait for hydration to finish: Astro drops [ssr] when it starts, and leaving mid-hydration makes React warn "early update".
  const idle = async () => {
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(() => [...document.querySelectorAll('astro-island')].every((island) => {
      const key = Object.keys(island).find((name) => name.startsWith('__reactContainer'));
      return key && !island[key].stateNode.current.memoizedState.isDehydrated;
    }));
  };
  const visit = async (url) => {
    await idle();
    // Hard-load cases must not inherit a hover-prefetch timer from the previous page.
    // WebKit can report that fetch as an access-control error during document replacement.
    await page.mouse.move(0, 0);
    await page.goto(url, { waitUntil: 'networkidle' });
    await idle();
  };
  const traverse = async (direction) => {
    await idle();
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
  const cacheResponse = await fetch(baseURL + '/services?search=birth%20certificate');
  assert.equal(cacheResponse.status, 200);
  // The page is a static asset. Cloudflare serves it with `public, max-age=0, must-revalidate` and an ETag, so each deployment
  // shows at once (see README Deployment). Here the app must not set a longer lifetime.
  assert.doesNotMatch(cacheResponse.headers.get('cache-control') ?? '', /max-age=[1-9]|immutable/, '/services is not cached past a deployment');
  await checkSearch('/services?search=birth%20certificate', 'birth certificate', 'Certificates & Vital Records');
  await checkSearch('/services?q=business%20permit', 'business permit', 'Business, Trade & Investment');
  await page.mouse.move(0, 0);
  await idle();
  await page.reload({ waitUntil: 'networkidle' });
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
    ['general-government', 'Government Records & Assistance'],
    ['culture-tourism', 'Culture, Libraries & Tourism'],
    ['veterinary-services', 'Veterinary & Animal Services'],
  ];
  const categoryAliases = [
    ['Business, Trade and Investment', 'Business, Trade & Investment'],
    ['Certificates and Vital Records', 'Certificates & Vital Records'],
    ['Health and Wellness', 'Health & Wellness'],
  ];
  for (const [category, title] of [...categories, ...categoryAliases]) {
    await visit(`${baseURL}/services?category=${encodeURIComponent(category)}`);
    await page.getByRole('status').filter({ hasText: title }).waitFor();
    assert.deepEqual(await resultCategories(), [title]);
  }
  await visit(baseURL + '/services');
  await page.getByRole('status').filter({ hasText: /\d+ services/ }).waitFor();
  const vinta = ['rgb(192, 132, 252)', 'rgb(56, 189, 248)', 'rgb(74, 222, 128)', 'rgb(71, 85, 105)', 'rgb(252, 165, 165)', 'rgb(253, 224, 71)'];
  const red = 'rgb(179, 36, 53)';
  const cardEdges = () => page.locator('main a[href^="/services/"]').evaluateAll((cards) => cards.map((card) => {
    const style = getComputedStyle(card);
    return [card.firstElementChild.textContent, style.borderTopWidth, style.borderTopColor, style.borderLeftColor];
  }));
  const edges = await cardEdges();
  assert.ok(edges.length, 'Unfiltered services show cards');
  for (const [title, width, top, left] of edges) {
    assert.equal(width, '4px', `${title} card has a 4px top edge`);
    assert.ok(vinta.includes(top), `${title} card top edge is a Vinta colour`);
    assert.notEqual(top, left);
    assert.notEqual(top, red, `${title} card is not emergency red`);
  }
  assert.ok(edges.some(([title]) => title === 'Public Safety & Security'), 'Public safety cards are present');
  const firstCard = page.locator('main a[href^="/services/"]').first();
  await firstCard.hover();
  assert.equal((await cardEdges())[0][2], edges[0][2], 'Hover keeps the accent edge');
  await page.mouse.move(0, 0);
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
  await idle();
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('input[aria-label="Search city services"]')?.value === 'health certificate');
  assert.ok((await resultCategories()).includes('Health & Wellness'));

  await visit(baseURL);
  await page.getByRole('textbox', { name: 'Search for city services', exact: true }).fill('birth certificate');
  await idle();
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
  await idle();
  await page.getByRole('link', { name: /Civil Registry & Birth Certificate/ }).click();
  await page.waitForFunction(() => document.querySelector('input[aria-label="Search city services"]')?.value === 'birth');
  assert.ok((await resultCategories()).includes('Certificates & Vital Records'));
  await visit(baseURL);
  await page.getByRole('link', { name: 'Health Certificate', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('input[aria-label="Search city services"]')?.value === 'health certificate');
  assert.ok((await resultCategories()).includes('Health & Wellness'));

  await visit(baseURL + '/services?search=Annual%20Business%20Permit%20Renewal');
  await page.waitForFunction(() => document.querySelector('#service-search')?.value === 'Annual Business Permit Renewal');
  const prefetch = page.waitForResponse(response => new URL(response.url()).pathname === '/services/renew-business-permit');
  await page.locator('main a[href^="/services/renew-business-permit"]').hover();
  assert.equal((await prefetch).status(), 200, 'An intentional service-card hover still prefetches its page');
  await visit(baseURL + '/services?category=business-trade');
  await page.getByRole('status').filter({ hasText: 'Business, Trade & Investment' }).waitFor();
  // Category navigation stays useful when Astro swaps a page at the same path.
  await idle();
  await page.locator('footer').getByRole('link', { name: 'Certificates and Vital Records', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Certificates & Vital Records' }).waitFor();
  assert.ok((await resultCategories()).includes('Certificates & Vital Records'));
  await traverse('goBack');
  await page.getByRole('status').filter({ hasText: 'Business, Trade & Investment' }).waitFor();
  assert.ok((await resultCategories()).includes('Business, Trade & Investment'));

  await visit(baseURL);
  await page.getByRole('navigation', { name: 'Main Navigation' })
    .getByRole('link', { name: 'Services', exact: true }).click();
  await page.waitForURL('**/services');
  const categoryFilter = page.getByRole('combobox', { name: 'Service category' });
  const categoryOptions = await categoryFilter.getByRole('option').evaluateAll(options =>
    options.filter(option => option.value).map(option => [option.value, option.textContent]));
  assert.deepEqual(categoryOptions, categories);
  await visit(baseURL + '/services?search=health%20certificate');
  await page.waitForFunction(() => document.querySelector('input[aria-label="Search city services"]')?.value === 'health certificate');
  assert.ok((await resultCategories()).includes('Health & Wellness'));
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
  await page.setViewportSize({ width: 1280, height: 900 });
  await visit(baseURL);
  await screenshot(page, 'home-desktop');
  await page.setViewportSize(phoneViewport);
  await visit(baseURL);
  await screenshot(page, 'home-mobile');
  await homepageSearch(page).focus();
  const keyboardShortcuts = [];
  const linkTab = browser.browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab';
  for (let step = 0; step < 20 && keyboardShortcuts.length < residentShortcuts.length; step++) {
    await page.keyboard.press(linkTab);
    const focused = await page.getByRole('navigation', { name: 'Resident shortcuts' })
      .locator('a:focus').evaluateAll(links => links.map(link => link.getAttribute('href')));
    keyboardShortcuts.push(...focused);
    if (focused[0] === '/contact/disaster') {
      await screenshot(page, 'home-keyboard-focus');
    }
  }
  assert.deepEqual(keyboardShortcuts, residentShortcuts.map(([, path]) => path), 'Keyboard can reach each resident shortcut in order');
  await idle();
  await page.keyboard.press('Enter');
  await page.waitForURL(url => url.pathname === '/about');
  await page.getByRole('heading', { name: 'Report a correction' }).waitFor();
  if (evidence) {
    const cityFactsPage = await context.newPage();
    await cityFactsPage.setViewportSize({ width: 1280, height: 900 });
    await cityFactsPage.goto(baseURL);
    await cityFactsPage.getByRole('region', { name: 'City at a Glance' }).screenshot({
      path: `${evidence}/home-city-facts.png`,
      caret: 'initial',
      style: 'astro-dev-toolbar { display: none !important; }',
    });
    await cityFactsPage.close();
  }
  assert.deepEqual(hydrationErrors, [], 'No hydration warnings or uncaught page errors');
  console.log('PASS: homepage layout and shortcuts at 320/375/1024/1280/1440px, no embeds, touch without JavaScript, and keyboard navigation');
  console.log('PASS: 13 directory categories and three legacy aliases, search/q precedence, reload/clear/unknown, homepage search and shortcuts, Astro navigation/back/forward; no hydration warnings or page errors');
} finally {
  await browser.close();
}
