import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const browser = await launchBrowser();
try {
  const page = await browser.newPage();
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  const visible = locator => locator.filter({ visible: true });
  // Position the real control before clicking; Firefox otherwise keeps smooth-scrolling during actionability checks.
  const click = async locator => {
    await locator.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await locator.click();
  };
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + '/ordinances/revenue-ordinances', { waitUntil: 'domcontentloaded' });
    await visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).first().waitFor();
    const overall = visible(page.getByRole('button', { name: /^Overall/ }));
    await click(overall);
    const total = visible(page.getByText(/total entries\)/));
    assert.match(await total.innerText(), /272 total entries/, 'Overall must preserve the 272-row revenue dataset');
    await click(visible(page.getByRole('button', { name: 'Next', exact: true })));
    assert.match(await total.innerText(), /Page 2 of 28 \(272 total entries\)/);
    await click(overall);
    await click(visible(page.getByRole('button', { name: 'Years', exact: true })));
    assert.equal(await visible(page.getByRole('button', { name: /^(Year )?2026\b/ })).count(), 1, '2026 revenue records exist');
    await click(visible(page.getByRole('button', { name: /^(Year )?2026\b/ })));
    assert.equal(await visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).count(), 3, '2026 has three revenue records');
    const trioLabels = async () => visible(page.getByRole('link', { name: /^(?:Ordinance\s+)?No\.\s+2026-/ })).allInnerTexts();
    assert.deepEqual((await trioLabels()).map(s => s.replace(/^(?:Ordinance\s+)?No\.\s+/, '').trim()), ['2026-206', '2026-205', '2026-204'], 'Default descending sort orders same-year sequence 206, 205, 204');
    if (width === 1280) {
      await click(page.getByRole('button', { name: 'Ordinance No.', exact: true }));
      assert.deepEqual((await trioLabels()).map(s => s.replace(/^No\.\s+/, '').trim()), ['2026-204', '2026-205', '2026-206'], 'Ascending sort orders same-year sequence 204, 205, 206');
      await click(page.getByRole('button', { name: 'Ordinance No.', exact: true }));
      assert.deepEqual((await trioLabels()).map(s => s.replace(/^No\.\s+/, '').trim()), ['2026-206', '2026-205', '2026-204']);
    }
    await visible(page.getByText(/Jun 24, 2026/)).first().waitFor();
    await visible(page.getByText('Status unverified', { exact: true })).first().waitFor();
    await click(overall);
    assert.match(await total.innerText(), /272 total entries/);
    await visible(page.getByRole('textbox', { name: 'Search ordinances', exact: true })).fill('2020-191');
    await visible(page.getByText('Repealed', { exact: true })).first().waitFor();
    await visible(page.getByRole('textbox', { name: 'Search ordinances', exact: true })).fill('no-captured-record-9876');
    await visible(page.getByRole('heading', { name: 'No Ordinances Found', exact: true })).waitFor();
    if (width === 1280) await page.getByRole('button', { name: 'Reset Filters', exact: true }).click();
    else await visible(page.getByRole('button', { name: 'Clear ordinance search', exact: true })).click();
    assert.match(await total.innerText(), /272 total entries/, 'Reset must preserve route scope');
    await page.goto(base + '/ordinances/regulatory-ordinances', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Regulatory Ordinances', exact: true }).waitFor();
    await visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).first().waitFor();
    if (width === 1280) {
      const firstDesc = await visible(page.getByRole('link', { name: /^No\.\s+\d+/ })).first().innerText();
      await click(page.getByRole('button', { name: 'Ordinance No.', exact: true }));
      const firstAsc = await visible(page.getByRole('link', { name: /^No\.\s+\d+/ })).first().innerText();
      assert.notEqual(firstAsc, firstDesc, 'Legacy numeric identifiers sort in both directions');
      await click(page.getByRole('button', { name: 'Ordinance No.', exact: true }));
    }
    await visible(page.getByRole('textbox', { name: 'Search ordinances', exact: true })).fill('regulatory');
    await page.getByText('Page 1 of 2 (11 total entries)', { exact: true }).waitFor();
  }
  const metadataDoc = await (await fetch(base + '/api/v1/metadata.json')).json();
  assert.ok(metadataDoc.datasets.ordinances && metadataDoc.datasets['regulatory-ordinances'], 'Metadata retains ordinances compatibility key');
  const aliasRows = await (await fetch(base + '/api/v1/ordinances.json')).json();
  const sourceRows = await (await fetch(base + '/api/v1/ordinances/regulatory.json')).json();
  assert.deepEqual(aliasRows, sourceRows, '/api/v1/ordinances.json compatibility alias matches regulatory records');
  const revRows = await (await fetch(base + '/api/v1/ordinances/revenue.json')).json();
  assert.equal(revRows.find(r => r.ordinance_number === '34')?.active_status, 'Repealed');
  assert.equal(revRows.find(r => r.ordinance_number === '2020-191')?.active_status, 'Repealed');
  assert.equal(revRows.find(r => r.ordinance_number === '2026-206')?.date_enacted, 'June 24, 2026');
  const appRows = await (await fetch(base + '/api/v1/ordinances/appropriation.json')).json();
  assert.equal(appRows.find(r => r.ordinance_number === '771')?.date_enacted, '21 Oct 2026');
  const tagged = sourceRows.find(row => row.ordinance_number === 'Ordinance No. 286');
  assert.ok(tagged);
  for (const links of ['Taxation & Revenue', {}, null, [null], [{ ordinance_categories: 'Taxation & Revenue' }], [{ ordinance_categories: { name: 123 } }]]) {
    await page.route('**/api/v1/ordinances/revenue.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify([{ ...tagged, ordinance_category_links: links }]) }));
    await page.goto(base + '/ordinances/revenue-ordinances');
    await page.getByText('Ordinance records are unavailable. Try again later.', { exact: true }).waitFor();
  }
  await page.unroute('**/api/v1/ordinances/revenue.json');
  for (const links of [[], [{}], [{ ordinance_categories: null }], [{ ordinance_categories: {} }], [{ ordinance_categories: { name: null } }]]) {
    await page.route('**/api/v1/ordinances/regulatory.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify([{ ...tagged, ordinance_category_links: links }]) }));
    await page.goto(base + '/ordinances/regulatory-ordinances');
    await visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).waitFor();
  }
  const sample = sourceRows[0];
  const { ordinance_category_links, ...legacyOnly } = sample;
  legacyOnly.categories = ['unverified-source-label-zz'];
  await page.route('**/api/v1/ordinances/regulatory.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify([legacyOnly]) }));
  await page.goto(base + '/ordinances/regulatory-ordinances');
  await visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).first().waitFor();
  await visible(page.getByRole('textbox', { name: 'Search ordinances', exact: true })).fill('unverified-source-label-zz');
  await visible(page.getByRole('heading', { name: 'No Ordinances Found', exact: true })).waitFor();
  await page.goto(base + '/ordinances/appropriation-ordinances', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Appropriation Ordinances', exact: true }).waitFor();
  await visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).first().waitFor();
  assert.match(await visible(page.getByText(/total entries\)/)).innerText(), /70 total entries/);
  await visible(page.getByText(/Oct 21, 2026/)).first().waitFor();
  await visible(page.getByRole('textbox', { name: 'Search ordinances', exact: true })).fill('702');
  await visible(page.getByText('PDF unavailable', { exact: true })).first().waitFor();
  await visible(page.getByRole('link', { name: 'View Source Page', exact: true })).first().waitFor();
  assert.equal(await visible(page.getByRole('link', { name: 'Read Full', exact: true })).count(), 0, 'Missing PDF rows must not advertise Read Full');
  await click(visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).first());
  await visible(page.getByText(/No official PDF is published for this record\./)).waitFor();
  assert.equal(await page.getByRole('dialog').getByRole('link', { name: 'View Source Page', exact: true }).getAttribute('href'), 'https://zamboangacity.gov.ph/appropriation/');
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('link', { name: 'City appropriation records', exact: true }).getAttribute('href'), 'https://zamboangacity.gov.ph/appropriation/');
  await page.goto(base + '/site-map');
  const siteMap = page.locator('main');
  assert.equal(await siteMap.getByRole('link', { name: 'Regulatory Ordinances', exact: true }).getAttribute('href'), '/ordinances/regulatory-ordinances');
  assert.equal(await siteMap.getByRole('link', { name: 'Revenue Ordinances', exact: true }).getAttribute('href'), '/ordinances/revenue-ordinances');
  assert.equal(await siteMap.getByRole('link', { name: 'Appropriation Ordinances', exact: true }).getAttribute('href'), '/ordinances/appropriation-ordinances');
  console.log('PASS: 272-row revenue dataset, 70-row appropriation dataset, and regulatory ordinances');
} finally {
  await browser.close();
}
