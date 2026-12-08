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
    const menu = page.getByRole('navigation', { name: geometry.buttonVisible ? 'Mobile Navigation' : 'Main Navigation', exact: true });
    const menuBounds = await menu.boundingBox();
    assert.ok(menuBounds && menuBounds.x >= 0 && menuBounds.x + menuBounds.width <= width, `${width}px: open navigation fits the viewport`);
    const labelFits = await menu.getByRole('link', { name: 'Emergency Contacts', exact: true }).evaluate(link => {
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
  const desktopMenu = page.getByRole('navigation', { name: 'Main Navigation', exact: true });
  const cityMenu = desktopMenu.locator('summary').first();
  await cityMenu.focus();
  await page.keyboard.press('Enter');
  assert.equal(await cityMenu.evaluate((el) => el.parentElement.open), true);
  await page.keyboard.press('Escape');
  assert.equal(await cityMenu.evaluate((el) => el.parentElement.open), false);
  assert.equal(await cityMenu.evaluate((el) => el === document.activeElement), true);
  if (evidence) {
    await page.addStyleTag({ content: 'astro-dev-toolbar { display: none !important; }' });
    await page.screenshot({ path: `${evidence}/navigation-desktop.png`, fullPage: true });
  }
  await desktopMenu.getByRole('link', { name: 'Transparency', exact: true }).focus();
  // WebKit uses Option-Tab to include links in keyboard navigation.
  await page.keyboard.press(browser.browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab');
  assert.ok(await emergencyLink.evaluate(link => link.matches(':focus-visible')), 'The emergency link must receive visible keyboard focus');
  if (evidence) await page.getByRole('banner').screenshot({ path: `${evidence}/navigation-emergency-keyboard.png` });
  await page.keyboard.press('Enter');
  await page.waitForURL(`${baseURL}/contact/disaster`, { waitUntil: 'commit' });
  await emergencyLink.and(page.locator('[aria-current="page"]')).waitFor();
  await page.getByRole('heading', { name: 'Disaster Preparedness', level: 1 }).waitFor();
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  const toggle = page.getByRole('button', { name: 'Toggle navigation menu' });
  for (let visit = 0; visit < 2; visit++) {
    await toggle.click();
    const mobile = page.getByRole('navigation', { name: 'Mobile Navigation' });
    await mobile.locator('summary').filter({ hasText: /^Services/ }).click();
    if (evidence && visit === 0) await page.screenshot({ path: `${evidence}/navigation-mobile.png`, fullPage: false });
    await mobile.getByRole('link', { name: 'All Services', exact: true }).click();
    await page.waitForURL('**/services', { waitUntil: 'commit' });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.notEqual(await page.locator('body').evaluate((el) => el.style.overflow), 'hidden');
    await page.getByRole('link', { name: 'Better Zamboanga City Homepage' }).click();
    await page.waitForURL(baseURL + '/', { waitUntil: 'commit' });
  }
  await page.goto(baseURL + '/about', { waitUntil: 'domcontentloaded' });
  assert.equal(await page.getByRole('link', { name: 'Open an issue in the project repository' }).getAttribute('href'), 'https://github.com/BetterZamboangaCity-org/betterzamboangacity/issues');
  console.log(`PASS: navigation at 320, 375, 768, 1280, 1440px; ${paths.length} internal destinations; keyboard/Escape; Emergency Contacts focus and current page; repeated navigation; correction path`);
} finally {
  await browser.close();
}
