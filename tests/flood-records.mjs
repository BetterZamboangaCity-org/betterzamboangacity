import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launchBrowser } from './browser.mjs';

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const expected = JSON.parse(await readFile('tests/fixtures/flood-offices.json', 'utf8')).rows;
const browser = await launchBrowser();
try {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    window.__floodExports = 0;
    window.__floodInspections = 0;
    document.addEventListener('click', event => {
      if (event.target instanceof HTMLAnchorElement && event.target.download === 'zamboanga_city_flood_control_projects.csv') window.__floodExports++;
    }, true);
    window.addEventListener('fc-open-modal', () => window.__floodInspections++);
  });
  const liveMap = process.env.FLOOD_TEST_LIVE_MAP === '1';
  if (!liveMap) {
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
    // Control only the external Leaflet interface. The page, project data,
    // popup content, click handlers and inspection dialog remain real.
    await page.addInitScript(() => {
      window.L = {
        map(id) {
          return { container: document.getElementById(id),
            addLayer(marker) { this.container.append(marker.icon); },
            removeLayer(marker) { marker.icon.remove(); }, invalidateSize() {}, fitBounds() {},
            remove() { this.container.replaceChildren(); },
          };
        },
        tileLayer() { return { addTo() {} }; }, divIcon(value) { return value; },
        featureGroup: function () { return { getBounds() { return { pad() { return this; } }; } }; },
        marker() {
          const icon = document.createElement('button'); icon.className = 'leaflet-marker-icon';
          const handlers = {};
          const marker = { icon, map: null, content: null,
            addTo(map) { this.map = map; map.addLayer(this); return this; },
            bindPopup(content) { this.content = content; return this; },
            on(name, callback) { (handlers[name] ||= []).push(callback); return this; },
            openPopup() {
              this.map.container.querySelector('.leaflet-popup')?.remove();
              const node = document.createElement('div'); node.className = 'leaflet-popup';
              if (this.content instanceof HTMLElement) node.append(this.content);
              else node.innerHTML = this.content;
              this.map.container.append(node);
              for (const callback of handlers.popupopen || []) callback({ popup: { getElement: () => node } });
            },
          };
          icon.addEventListener('click', () => marker.openPopup());
          return marker;
        },
      };
    });
  }
  await page.goto(base + '/zamboanga-city/flood-control');
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const total = page.getByText(/Total (?:Infrastructure Budget|recorded contract cost)/i).locator('..').locator('div').first();
    await total.waitFor();
    assert.equal(await total.count(), 1);
    assert.match(await total.innerText(), /1,037,749,549/);
    assert.ok(await total.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'The full contract total is readable without truncation');
  }
  assert.doesNotMatch(await page.locator('main').innerText(), /Total Infrastructure Budget/);
  const work = page.getByRole('heading', { name: 'Work Classifications', exact: true }).locator('..');
  for (const [name, count] of [['Flood Mitigation', 25], ['Drainage Structure', 8], ['Shore Protection', 0], ['Slope Protection', 1]]) {
    assert.match(await work.getByText(name, { exact: true }).locator('..').innerText(), new RegExp(`${name}\\s+${count}\\b`));
  }
  await page.locator('#fc-viewmode-analytics').click();
  await page.locator('#fc-analytics-container').getByText('79% of captured projects', { exact: true }).waitFor();
  await page.locator('#fc-analytics-container').getByText('21% of captured projects', { exact: true }).waitFor();
  assert.doesNotMatch(await page.locator('#fc-analytics-container').innerText(), /% of total allocation/);
  assert.doesNotMatch(await page.locator('#fc-analytics-container').innerText(), /Actual contracted expenditure|Net Savings|Budget Utilization/i, 'Captured contract values are not verified spending or savings');
  await page.getByText('Sum of captured contract values', { exact: true }).waitFor();
  await page.getByText('ABC minus contract cost', { exact: true }).waitFor();
  const scale = await page.locator('#fc-budget-y-axis span').allTextContents();
  assert.deepEqual(scale, ['₱350.0M', '₱300.0M', '₱250.0M', '₱200.0M', '₱150.0M', '₱100.0M', '₱50.0M', '₱0'], 'Equal axis steps represent equal currency intervals');
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const plot = page.getByRole('region', { name: 'Budget comparison chart', exact: true });
    if (width === 375) {
      await plot.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await plot.focus();
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(() => document.querySelector('#fc-budget-plot').scrollLeft > 0);
    }
    await plot.evaluate(node => { node.scrollLeft = node.scrollWidth; });
    const box = await plot.boundingBox();
    const lastYear = await plot.getByText('2025', { exact: true }).boundingBox();
    assert.ok(lastYear.x >= box.x - 1 && lastYear.x + lastYear.width <= box.x + box.width + 1, 'The last year stays reachable within the chart region');
    await plot.evaluate(node => { node.scrollLeft = 0; });
  }
  await page.locator('#fc-viewmode-split').click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Dataset (CSV)' }).click();
  const csv = await readFile(await (await pending).path(), 'utf8');
  assert.equal(await page.evaluate(() => window.__floodExports), 1, 'One public export action creates one download');
  assert.match(csv.split(/\r?\n/)[0], /ABC minus Contract Cost \(PHP\).*Contract Cost \/ ABC/, 'CSV derived fields describe recorded contract math');
  const rows = csv.replace(/^\uFEFF/, '').trim().split(/\r?\n/).slice(1).map(line =>
    [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(match => (match[1] ?? match[2]).replaceAll('""', '"')));
  assert.equal(rows.length, 34);
  for (const source of expected) {
    const exported = rows.find(row => row[1] === source.projectID);
    assert.ok(exported, source.projectID);
    assert.equal(exported[0], source.contractID);
    assert.equal(exported[8], source.implementingOffice, `${source.projectID}: preserve source implementing office`);
    assert.equal(exported[2], source.district, `${source.projectID}: preserve recorded project district`);
    const row = page.locator(`tr.fc-row[data-project-id="${source.projectID}"]`);
    assert.equal(await row.count(), 1, 'Table preserves the source project identity');
    assert.equal(await row.getAttribute('data-contract-id'), source.contractID);
  }
  // Table and map use the same public modal event path; verify a real table record.
  const officeRows = page.locator('tr.fc-row[data-office="Region IX"]');
  assert.equal(await officeRows.count(), 3);
  await officeRows.first().click();
  assert.equal(await page.evaluate(() => window.__floodInspections), 1, 'One row activation sends one inspection event');
  await page.locator('#fc-modal-office').getByText('REGION IX', { exact: true }).waitFor();
  assert.equal(await page.locator('#fc-modal-project-id').innerText(), 'P00522042MN');
  assert.equal(await page.locator('#fc-modal-contract-id').innerText(), '21J00043');
  await page.keyboard.press('Escape');
  const inspect = page.getByRole('button', { name: /Inspect project P00522042MN$/ });
  const visibleTitle = await inspect.innerText();
  assert.ok((await inspect.getAttribute('aria-label')).includes(visibleTitle), 'The accessible action includes its visible project description');
  await inspect.focus();
  await page.keyboard.press('Enter');
  await page.locator('#fc-project-modal[open]').waitFor();
  await page.getByRole('button', { name: 'Export Dataset (CSV)' }).evaluate(button => button.focus());
  assert.ok(await page.evaluate(() => document.querySelector('#fc-project-modal').contains(document.activeElement)), 'Modal keeps the background inert');
  assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden');
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => document.querySelector('#fc-project-modal').contains(document.activeElement)), 'Flood dialog contains keyboard focus');
  }
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#fc-project-modal[open]').count(), 0);
  assert.ok(await inspect.evaluate(node => node === document.activeElement), 'Return focus to the project action');
  assert.notEqual(await page.evaluate(() => document.body.style.overflow), 'hidden');
  if (liveMap) {
    const baseline = JSON.parse(await readFile('tests/fixtures/flood-records-baseline.json', 'utf8')).rows;
    const source = baseline.find(record => record.projectID === 'P00522042MN');
    await page.getByRole('textbox', { name: 'Search flood control projects' }).fill(source.description);
    await page.locator('#fc-viewmode-map').click();
    await page.waitForFunction(() => document.querySelectorAll('.leaflet-marker-icon').length === 1);
    await page.locator('.leaflet-marker-icon').click();
    await page.getByRole('button', { name: 'Inspect Details →' }).click();
    await page.locator('#fc-modal-office').getByText('REGION IX', { exact: true }).waitFor();
    assert.equal(await page.locator('#fc-modal-project-id').innerText(), 'P00522042MN');
    assert.equal(await page.locator('#fc-modal-contract-id').innerText(), '21J00043');
    console.log('PASS: real Leaflet marker -> popup -> Region IX project modal');
  } else {
    const baseline = JSON.parse(await readFile('tests/fixtures/flood-records-baseline.json', 'utf8')).rows;
    await page.waitForFunction(() => document.querySelectorAll('.leaflet-marker-icon').length === 34);
    for (const order of [[0, 1], [1, 0]]) {
      await page.evaluate(([first, second]) => {
        const markers = document.querySelectorAll('.leaflet-marker-icon');
        markers[first].click(); markers[second].click();
        document.querySelector('.leaflet-popup .fc-map-popup-inspect').click();
      }, order);
      assert.equal(await page.locator('#fc-project-modal[open]').count(), 1, 'The immediate popup action works after rapid marker changes');
      assert.equal(await page.locator('#fc-modal-project-id').innerText(), baseline[order[1]].projectID);
      assert.equal(await page.locator('#fc-modal-contract-id').innerText(), baseline[order[1]].contractID);
      const office = expected.find(record => record.projectID === baseline[order[1]].projectID).implementingOffice;
      assert.equal((await page.locator('#fc-modal-office').innerText()).toUpperCase(), office.toUpperCase());
      await page.getByRole('button', { name: 'Close Inspection', exact: true }).click();
    }
    console.log('PASS: controlled Leaflet interface; immediate inspection uses the latest of two rapid marker selections');
    console.log('SKIP: live CDN integration; use FLOOD_TEST_LIVE_MAP=1 for the separate online check');
  }
  await page.goto(base + '/');
  const navigation = page.getByRole('navigation', { name: 'Main Navigation' });
  await navigation.locator('summary').filter({ hasText: /^Public Records$/ }).click();
  await navigation.getByRole('link', { name: 'Flood Control Projects', exact: true }).click();
  await page.waitForURL(base + '/zamboanga-city/flood-control');
  const returnedDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Dataset (CSV)' }).click();
  assert.equal(await readFile(await (await returnedDownload).path(), 'utf8'), csv, 'The client-navigation export preserves all source rows');
  assert.equal(await page.evaluate(() => window.__floodExports), 1, 'One export after client navigation creates one download');
  const previousBody = await page.evaluateHandle(() => document.body);
  await page.getByRole('button', { name: /Inspect project P00522042MN$/ }).click();
  assert.equal(await page.evaluate(() => window.__floodInspections), 1, 'Inspection still binds once on a new page reached through Astro navigation');
  await page.locator('#fc-project-modal[open]').waitFor();
  await page.evaluate(() => {
    window.__floodBackComplete = false;
    document.addEventListener('astro:page-load', () => { window.__floodBackComplete = true; }, { once: true });
  });
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForFunction(() => window.__floodBackComplete);
  assert.notEqual(await previousBody.evaluate(body => body.style.overflow), 'hidden', 'Restore the original body before Astro replaces it');
  assert.notEqual(await page.evaluate(() => document.body.style.overflow), 'hidden');
  await previousBody.dispose();
  console.log('PASS: all 34 exported source offices and recorded project districts; Region IX table modal');
} finally {
  await browser.close();
}
