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
    await click(overall);
    assert.match(await total.innerText(), /272 total entries/);
    await visible(page.getByRole('textbox', { name: 'Search ordinances', exact: true })).fill('no-captured-record-9876');
    await visible(page.getByRole('heading', { name: 'No Ordinances Found', exact: true })).waitFor();
    if (width === 1280) await page.getByRole('button', { name: 'Reset Filters', exact: true }).click();
    else await visible(page.getByRole('button', { name: 'Clear ordinance search', exact: true })).click();
    assert.match(await total.innerText(), /272 total entries/, 'Reset must preserve route scope');
    await page.goto(base + '/ordinances/regulatory-ordinances', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Regulatory Ordinances', exact: true }).waitFor();
    await visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).first().waitFor();
    await visible(page.getByRole('textbox', { name: 'Search ordinances', exact: true })).fill('regulatory');
    await page.getByText('Page 1 of 2 (11 total entries)', { exact: true }).waitFor();
  }
  const sourceRows = await (await fetch(base + '/api/v1/ordinances/regulatory.json')).json();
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
