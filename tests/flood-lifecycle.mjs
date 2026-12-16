import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const browser = await launchBrowser();
// Replace only the external map library; page/data/filter/navigation code stays real.
function installMap() {
  window.__floodMaps = [];
  window.L = {
    map(id) {
      const map = { container: document.getElementById(id), removed: false, calls: 0,
        addLayer(marker) { this.calls++; this.container.append(marker.icon); },
        removeLayer(marker) { this.calls++; marker.icon.remove(); },
        invalidateSize() { this.calls++; }, fitBounds() { this.calls++; },
        remove() { this.removed = true; this.container.replaceChildren(); },
      };
      window.__floodMaps.push(map); return map;
    },
    tileLayer() { return { addTo() {} }; }, divIcon(value) { return value; },
    featureGroup: function () { return { getBounds() { return { pad() { return this; } }; } }; },
    marker(_, options) {
      const icon = document.createElement('button'); icon.className = 'leaflet-marker-icon'; icon.title = options?.title || '';
      return { icon, addTo(map) { map.addLayer(this); return this; }, bindPopup() { return this; } };
    },
  };
}
const activate = async locator => {
  await locator.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await locator.click();
};
const openFloodProjects = async page => {
  const navigation = page.getByRole('navigation', { name: 'Main Navigation' });
  await activate(navigation.locator('summary').filter({ hasText: /^Public Records$/ }));
  await activate(navigation.getByRole('link', { name: 'Flood Control Projects', exact: true }));
};
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.clock.install();
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  await page.addInitScript(installMap);
  await page.addInitScript(() => {
    window.__floodDocument = Math.random();
    window.__floodFilterEvents = 0; window.__floodResizeEvents = 0;
    window.addEventListener('fc-filter-update', () => window.__floodFilterEvents++);
    window.addEventListener('resize', event => { if (!event.isTrusted) window.__floodResizeEvents++; });
  });
  await page.goto(base + '/zamboanga-city/flood-control');
  const documentIdentity = await page.evaluate(() => window.__floodDocument);
  for (let visit = 0; visit < 3; visit++) {
    await page.waitForFunction(() => window.__floodMaps.length > 0);
    assert.equal(await page.locator('.leaflet-marker-icon:not([title]), .leaflet-marker-icon[title=""]').count(), 0, 'Every map marker has a name');
    assert.equal(await page.evaluate(() => window.__floodMaps.filter(map => !map.removed).length), 1, 'Exactly one current map');
    await activate(page.getByRole('link', { name: 'Better Zamboanga City Homepage', exact: true }));
    await page.getByRole('link', { name: /Browse Services/ }).first().waitFor();
    assert.ok(await page.evaluate(() => window.__floodMaps.every(map => map.removed)), 'Dispose the map before leaving its page');
    const calls = await page.evaluate(() => window.__floodMaps.map(map => map.calls));
    await page.evaluate(() => {
      window.dispatchEvent(new CustomEvent('fc-filter-update', { detail: { district: 'District 1' } }));
      window.dispatchEvent(new CustomEvent('fc-search-update', { detail: { query: 'Ayala' } }));
      window.dispatchEvent(new CustomEvent('fc-viewmode-change', { detail: { mode: 'map' } }));
      window.dispatchEvent(new Event('resize'));
    });
    await page.clock.runFor(1000);
    assert.deepEqual(await page.evaluate(() => window.__floodMaps.map(map => map.calls)), calls, 'Detached maps ignore current events and pending timers');
    await openFloodProjects(page);
    await page.waitForFunction(count => window.__floodMaps.length === count, visit + 2);
    assert.equal(await page.evaluate(() => window.__floodDocument), documentIdentity, 'Exercise client navigation, not a reload');
    const filterBefore = await page.evaluate(() => window.__floodFilterEvents);
    await activate(page.locator('.fc-district-btn[data-district="District 1"]'));
    assert.equal(await page.evaluate(() => window.__floodFilterEvents), filterBefore + 1, 'One sidebar action emits one filter update');
    const resizeBefore = await page.evaluate(() => window.__floodResizeEvents);
    await activate(page.locator('#fc-viewmode-map'));
    await page.clock.runFor(300);
    assert.equal(await page.evaluate(() => window.__floodResizeEvents), resizeBefore + 1, 'One view change emits one deferred resize');
  }
  await activate(page.locator('#fc-viewmode-analytics'));
  await activate(page.getByRole('button', { name: 'View Table Directory', exact: true }));
  await page.locator('#fc-table-container').waitFor({ state: 'visible' });
  assert.equal(await page.getByRole('button', { name: /^Sort by / }).count(), 7);
  const costHeader = page.locator('th[data-sort="cost"]');
  await costHeader.getByRole('button', { name: 'Sort by Contract Cost', exact: true }).focus();
  for (const [key, direction] of [['Enter', 'ascending'], ['Space', 'descending']]) {
    await page.keyboard.press(key);
    assert.equal(await costHeader.getAttribute('aria-sort'), direction);
    const costs = await page.locator('#fc-table-body tr').evaluateAll(rows => rows.map(row => Number(row.getAttribute('data-cost'))));
    assert.ok(costs.every((cost, i) => i === 0 || (direction === 'ascending' ? costs[i - 1] <= cost : costs[i - 1] >= cost)), 'Keyboard sorting changes actual row order');
  }
  await page.close();

  const unavailable = await browser.newPage();
  await unavailable.clock.install();
  await unavailable.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  await unavailable.goto(base + '/zamboanga-city/flood-control');
  await unavailable.clock.runFor(6000);
  await unavailable.getByText('Map unavailable. Use the project table below.', { exact: true }).waitFor();
  assert.equal(await unavailable.locator('#fc-table-body tr').count(), 34, 'Library failure preserves the project directory');
  await activate(unavailable.getByRole('link', { name: 'Better Zamboanga City Homepage', exact: true }));
  await unavailable.getByRole('link', { name: /Browse Services/ }).first().waitFor();
  await unavailable.evaluate(installMap);
  await unavailable.clock.runFor(1000);
  assert.equal(await unavailable.evaluate(() => window.__floodMaps.length), 0, 'Late library completion does not initialize an absent map');
  await openFloodProjects(unavailable);
  await unavailable.waitForFunction(() => window.__floodMaps.length === 1);
  await unavailable.locator('#fc-map-status').waitFor({ state: 'hidden' });
  console.log('PASS: repeated client navigation disposes maps/listeners/timers; single filter/view actions; keyboard sorting; bounded library failure and late recovery');
} finally { await browser.close(); }
