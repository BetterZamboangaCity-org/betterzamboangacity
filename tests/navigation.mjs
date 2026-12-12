import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';
import { mkdir } from 'node:fs/promises';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4321';
const browser = await launchBrowser();
try {
  const page = await browser.newPage();
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin ? route.continue() : route.abort());
  await page.setViewportSize({ width: 320, height: 900 });
  let releaseLogo;
  const logoResponse = new Promise(resolve => { releaseLogo = resolve; });
  const holdLogo = async route => { await logoResponse; await route.continue(); };
  await page.route('**/images/ZC.svg', holdLogo);
  const earlyToggle = page.getByRole('button', { name: 'Toggle navigation menu' });
  try {
    await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
    assert.equal(await page.evaluate(() => document.readyState), 'interactive');
    await earlyToggle.click();
    assert.equal(await earlyToggle.getAttribute('aria-expanded'), 'true', 'The menu must work while the logo is loading');
  } finally {
    releaseLogo();
    await page.waitForLoadState('load');
    await page.unroute('**/images/ZC.svg', holdLogo);
  }
  assert.equal(await earlyToggle.getAttribute('aria-expanded'), 'true', 'Completing page load must preserve the open menu');
  const emergencyLink = page.getByRole('banner').getByRole('link', { name: 'Emergency Contacts', exact: true });
  assert.equal(await emergencyLink.count(), 1, 'The open mobile menu must name the emergency directory');
  assert.equal(await emergencyLink.getAttribute('href'), '/contact/disaster');
  const residentLinks = [
    ['Services', '/services'],
    ['Barangay Directory', '/government/barangays'],
    ['Emergency Contacts', '/contact/disaster'],
  ];
  const mainNavigation = page.getByRole('navigation', { name: 'Main Navigation', exact: true });
  const checkResidentLinks = async () => {
    for (const [name, href] of residentLinks) {
      const link = mainNavigation.getByRole('link', { name, exact: true });
      assert.ok(await link.isVisible(), `${name} is a direct link in the open navigation`);
      assert.equal(await link.getAttribute('href'), href);
    }
  };
  await checkResidentLinks();
  await page.keyboard.press('Escape');
  assert.equal(await earlyToggle.getAttribute('aria-expanded'), 'false');
  const evidence = process.env.SCREENSHOT_DIR;
  if (evidence) await mkdir(evidence, { recursive: true });
  for (const width of [320, 375, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
    const geometry = await page.getByRole('banner').evaluate((header) => {
      const button = header.querySelector('#hdr-mobile-menu-btn');
      const box = button.getBoundingClientRect();
      return { width: innerWidth, scrollWidth: document.documentElement.scrollWidth, buttonRight: box.right, buttonVisible: !!button.offsetParent };
    });
    assert.ok(geometry.scrollWidth <= width, `${width}px: document overflows to ${geometry.scrollWidth}px`);
    assert.equal(geometry.buttonVisible, width < 1280, `${width}px: expected navigation mode`);
    const toggle = page.getByRole('button', { name: 'Toggle navigation menu' });
    if (geometry.buttonVisible) {
      assert.ok(geometry.buttonRight <= width, `${width}px: menu button is outside viewport`);
      await toggle.click();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    }
    await checkResidentLinks();
    const menuBounds = await mainNavigation.boundingBox();
    assert.ok(menuBounds && menuBounds.x >= 0 && menuBounds.x + menuBounds.width <= width, `${width}px: open navigation fits the viewport`);
    const labelFits = await emergencyLink.evaluate(link => {
      const label = document.createRange();
      label.selectNodeContents(link);
      const bounds = label.getBoundingClientRect();
      const lines = new Set([...label.getClientRects()].filter(rect => rect.width > 0).map(rect => rect.top));
      return lines.size === 1 && bounds.left >= 0 && bounds.right <= innerWidth;
    });
    assert.ok(labelFits, `${width}px: Emergency Contacts fits on one line`);
    if (geometry.buttonVisible) {
      if (evidence && width <= 375) {
        await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
        await page.screenshot({ path: `${evidence}/navigation-emergency-mobile-${width}.png` });
      }
      await page.keyboard.press('Escape');
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      assert.equal(await toggle.evaluate((el) => el === document.activeElement), true);
      assert.notEqual(await page.locator('body').evaluate((el) => el.style.overflow), 'hidden');
    }
  }
  const paths = await page.locator('a[href^="/"]').evaluateAll((links) => [...new Set(links.map((link) => new URL(link.href).pathname))]);
  for (const path of paths) {
    const response = await page.request.get(`${baseURL}${path}`);
    assert.ok(response.ok(), `${path}: returned ${response.status()}`);
  }
  const publicRecords = mainNavigation.locator('summary').filter({ hasText: /^Public Records$/ });
  const aboutCity = mainNavigation.locator('summary').filter({ hasText: /^About the City$/ });
  const ordinanceLink = mainNavigation.getByRole('link', { name: 'Regulatory Ordinances', exact: true });
  const projectsLink = mainNavigation.getByRole('link', { name: 'Flood Control Projects', exact: true });
  const groupLinks = (group) => group.locator('xpath=ancestor::details[1]').locator('a').evaluateAll((links) => links.map((link) => [link.textContent.trim(), link.getAttribute('href')]));
  assert.deepEqual(await groupLinks(publicRecords), [
    ['Regulatory Ordinances', '/ordinances/regulatory-ordinances'],
    ['Revenue Ordinances', '/ordinances/revenue-ordinances'],
    ['Appropriation Ordinances', '/ordinances/appropriation-ordinances'],
    ['Flood Control Projects', '/zamboanga-city/flood-control'],
  ]);
  assert.deepEqual(await groupLinks(aboutCity), [
    ['History & Culture', '/zamboanga-city/history'],
    ['City Officials', '/zamboanga-city/officials'],
    ['House of Representatives', '/zamboanga-city/house-of-representatives'],
    ['School Directory', '/zamboanga-city/schools'],
    ['Minimum Wage', '/zamboanga-city/minimum-wage'],
  ]);
  await publicRecords.focus();
  await page.keyboard.press('Enter');
  assert.ok(await ordinanceLink.isVisible());
  assert.equal(await ordinanceLink.getAttribute('href'), '/ordinances/regulatory-ordinances');
  assert.equal(await projectsLink.getAttribute('href'), '/zamboanga-city/flood-control');
  if (evidence) {
    await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
    await page.screenshot({ path: `${evidence}/navigation-public-records-desktop.png` });
  }
  await ordinanceLink.focus();
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await ordinanceLink.isVisible(), 'A desktop resize keeps the open disclosure');
  assert.equal(await ordinanceLink.evaluate(el => document.activeElement === el), true);
  await page.keyboard.press('Escape');
  assert.equal(await ordinanceLink.isVisible(), false);
  assert.equal(await publicRecords.evaluate((el) => el === document.activeElement), true);
  await page.keyboard.press('Enter');
  await ordinanceLink.waitFor();
  await page.keyboard.press(browser.browserType().name() === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab');
  assert.equal(await emergencyLink.evaluate((el) => el === document.activeElement), true);
  assert.equal(await ordinanceLink.isVisible(), false, 'Leaving a disclosure by keyboard closes its links');
  await aboutCity.click();
  const officialsLink = mainNavigation.getByRole('link', { name: 'City Officials', exact: true });
  assert.equal(await officialsLink.getAttribute('href'), '/zamboanga-city/officials');
  await publicRecords.click();
  await officialsLink.waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');
  if (evidence) {
    await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
    await page.screenshot({ path: `${evidence}/navigation-desktop.png`, fullPage: true });
  }
  await mainNavigation.getByRole('link', { name: 'Barangay Directory', exact: true }).focus();
  // WebKit uses Option-Tab to include links in keyboard navigation.
  await page.keyboard.press(browser.browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab');
  assert.ok(await emergencyLink.evaluate(link => link.matches(':focus-visible')), 'The emergency link must receive visible keyboard focus');
  if (evidence) await page.getByRole('banner').screenshot({ path: `${evidence}/navigation-emergency-keyboard.png` });
  await page.keyboard.press('Enter');
  await page.waitForURL(`${baseURL}/contact/disaster`, { waitUntil: 'commit' });
  await emergencyLink.and(page.locator('[aria-current="page"]')).waitFor();
  await page.getByRole('heading', { name: 'Disaster Preparedness', level: 1 }).waitFor();
  await publicRecords.click();
  await ordinanceLink.focus();
  await page.setViewportSize({ width: 375, height: 900 });
  const toggle = page.getByRole('button', { name: 'Toggle navigation menu' });
  await toggle.and(page.locator(':focus')).waitFor();
  assert.equal(await mainNavigation.isVisible(), false, 'Switching to mobile keeps the menu closed and moves focus to its toggle');
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await toggle.click();
  await publicRecords.click();
  await ordinanceLink.focus();
  if (evidence) {
    await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
    await page.screenshot({ path: `${evidence}/navigation-public-records-mobile.png` });
  }
  await page.keyboard.press('Escape');
  assert.equal(await ordinanceLink.isVisible(), false);
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(await publicRecords.evaluate((el) => el === document.activeElement), true);
  await page.keyboard.press('Escape');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  await toggle.click();
  await toggle.focus();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForFunction(() => document.body.style.overflow !== 'hidden');
  assert.ok(await mainNavigation.isVisible(), 'The desktop links remain available after resizing');
  await mainNavigation.getByRole('link', { name: 'Services', exact: true }).and(page.locator(':focus')).waitFor();
  await page.setViewportSize({ width: 375, height: 900 });
  await mainNavigation.waitFor({ state: 'hidden' });
  for (let visit = 0; visit < 2; visit++) {
    await toggle.click();
    if (evidence && visit === 0) await page.screenshot({ path: `${evidence}/navigation-mobile.png`, fullPage: false });
    const services = mainNavigation.getByRole('link', { name: 'Services', exact: true });
    await services.click();
    await page.waitForURL('**/services', { waitUntil: 'commit' });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.notEqual(await page.locator('body').evaluate((el) => el.style.overflow), 'hidden');
    await toggle.click();
    await services.and(page.locator('[aria-current="page"]')).waitFor();
    await page.getByRole('link', { name: 'Better Zamboanga City Homepage' }).click();
    await page.waitForURL(baseURL + '/', { waitUntil: 'commit' });
  }
  // Real pointer presses: the stacked list collapses between press and release.
  const pointerClick = async (locator) => {
    const box = await locator.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  await toggle.click();
  await pointerClick(publicRecords);
  await ordinanceLink.waitFor();
  // Let the toggle event for the first group settle, as a person would.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await pointerClick(aboutCity);
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true', 'Switching groups must not close the mobile menu');
  await officialsLink.waitFor();
  await ordinanceLink.waitFor({ state: 'hidden' });
  const join = page.getByRole('banner').getByRole('link', { name: 'Join the community' });
  await join.evaluate(el => el.addEventListener('click', e => { window.joinClicked = true; e.preventDefault(); }, { once: true }));
  await join.scrollIntoViewIfNeeded();
  await pointerClick(join);
  assert.equal(await page.evaluate(() => window.joinClicked), true, 'A click on Join the community must reach the link with a group open');
  // The current-section underline must still thicken when keyboard focus lands on it.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(baseURL + '/zamboanga-city/history', { waitUntil: 'domcontentloaded' });
  const thickness = el => el.evaluate(e => getComputedStyle(e).textDecorationThickness);
  const before = await thickness(aboutCity);
  await emergencyLink.focus();
  for (let i = 0; i < 5 && !(await aboutCity.evaluate(e => e === document.activeElement)); i++) {
    await page.keyboard.press(browser.browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab');
  }
  assert.ok(await aboutCity.evaluate(e => e.matches(':focus-visible')), 'About the City must receive keyboard focus');
  assert.notEqual(await thickness(aboutCity), before, 'Keyboard focus must thicken the current-section underline');
  if (evidence) {
    await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
    await page.screenshot({ path: `${evidence}/history-1280-about-focused.png` });
  }
  await page.goto(baseURL + '/about', { waitUntil: 'domcontentloaded' });
  assert.equal(await page.getByRole('link', { name: 'Open an issue in the project repository' }).getAttribute('href'), 'https://github.com/BetterZamboangaCity-org/betterzamboangacity/issues');
  console.log(`PASS: resident links at 320, 375, 768, 1280, 1440px; ${paths.length} internal destinations; grouped links; keyboard, Escape and resize; current pages and repeated navigation`);
} finally {
  await browser.close();
}
