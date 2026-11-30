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
    assert.match(await total.innerText(), /38 total entries/, 'Overall must preserve the 38-row source-tag scope');
    for (let pageNumber = 1; pageNumber < 4; pageNumber++) await click(visible(page.getByRole('button', { name: 'Next', exact: true })));
    assert.match(await total.innerText(), /Page 4 of 4 \(38 total entries\)/);
    assert.equal(await visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).count(), 8, 'All final revenue records are reachable on mobile and desktop');
    await click(visible(page.getByRole('button', { name: /^Business & Trade/ })));
    assert.equal(await visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).count(), 5, 'Five revenue records also have the Business & Trade source subject');
    await click(overall);
    await click(visible(page.getByRole('button', { name: 'Years', exact: true })));
    assert.equal(await visible(page.getByRole('button', { name: /^(Year )?2026\b/ })).count(), 0, 'No 2026 record has the captured revenue tag');
    await click(visible(page.getByRole('button', { name: /^(Year )?2020\b/ })));
    assert.equal(await visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).count(), 2, '2020 has two captured revenue records');
    await click(overall);
    assert.match(await total.innerText(), /38 total entries/);
    await visible(page.getByRole('textbox', { name: 'Search ordinances', exact: true })).fill('no-captured-record-9876');
    await visible(page.getByRole('heading', { name: 'No Ordinances Found', exact: true })).waitFor();
    if (width === 1280) await page.getByRole('button', { name: 'Reset Filters', exact: true }).click();
    else await visible(page.getByRole('button', { name: 'Clear ordinance search', exact: true })).click();
    assert.match(await total.innerText(), /38 total entries/, 'Reset must preserve route scope');
    await page.goto(base + '/ordinances/regulatory-ordinances', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'All Ordinance Records', exact: true }).waitFor();
    await visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).first().waitFor();
    await visible(page.getByRole('textbox', { name: 'Search ordinances', exact: true })).fill('regulatory');
    await page.getByText('Page 1 of 2 (11 total entries)', { exact: true }).waitFor();
  }
  const sourceRows = await (await fetch(base + '/api/v1/ordinances.json')).json();
  const tagged = sourceRows.find(row => row.ordinance_number === 'Ordinance No. 286');
  assert.ok(tagged);
  for (const links of ['Taxation & Revenue', {}, null, [null], [{ ordinance_categories: 'Taxation & Revenue' }], [{ ordinance_categories: { name: 123 } }]]) {
    await page.route('**/api/v1/ordinances.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify([{ ...tagged, ordinance_category_links: links }]) }));
    await page.goto(base + '/ordinances/revenue-ordinances');
    await page.getByText('Ordinance records are unavailable. Try again later.', { exact: true }).waitFor();
  }
  for (const links of [[], [{}], [{ ordinance_categories: null }], [{ ordinance_categories: {} }], [{ ordinance_categories: { name: null } }]]) {
    await page.route('**/api/v1/ordinances.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify([{ ...tagged, ordinance_category_links: links }]) }));
    await page.goto(base + '/ordinances/regulatory-ordinances');
    await visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).waitFor();
  }
  const sample = sourceRows[0];
  const { ordinance_category_links, ...legacyOnly } = sample;
  legacyOnly.categories = ['unverified-source-label-zz'];
  await page.route('**/api/v1/ordinances.json', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify([legacyOnly]) }));
  await page.goto(base + '/ordinances/regulatory-ordinances');
  await visible(page.getByRole('button', { name: 'Quick Preview', exact: true })).first().waitFor();
  await visible(page.getByRole('textbox', { name: 'Search ordinances', exact: true })).fill('unverified-source-label-zz');
  await visible(page.getByRole('heading', { name: 'No Ordinances Found', exact: true })).waitFor();
  await page.goto(base + '/ordinances/appropriation-ordinances', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Appropriation Sources', exact: true }).waitFor();
  await page.getByText('Appropriation records are not yet verified in this directory.', { exact: true }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'City appropriation records', exact: true }).getAttribute('href'), 'https://zamboangacity.gov.ph/appropriation/');
  await page.goto(base + '/site-map');
  const siteMap = page.locator('main');
  assert.equal(await siteMap.getByRole('link', { name: 'All Ordinance Records', exact: true }).getAttribute('href'), '/ordinances/regulatory-ordinances');
  assert.equal(await siteMap.getByRole('link', { name: 'Revenue Subjects (Partial)', exact: true }).getAttribute('href'), '/ordinances/revenue-ordinances');
  assert.equal(await siteMap.getByRole('link', { name: 'Appropriation Sources', exact: true }).getAttribute('href'), '/ordinances/appropriation-ordinances');
  console.log('PASS: persistent source-tagged revenue scope through filters/reset and all mobile/desktop pages; unavailable appropriation coverage');
} finally {
  await browser.close();
}
