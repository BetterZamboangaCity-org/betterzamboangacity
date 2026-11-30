import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launchBrowser } from './browser.mjs';

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const response = await fetch(base + '/api/v1/barangays.json');
assert.equal(response.status, 200);
const records = await response.json();
assert.equal(records.find(record => record.slug === 'ayala').population, '27,119', 'Ayala uses the verified 2024 PSA value');
assert.equal(records.find(record => record.slug === 'kasanyangan').district, 2);
assert.equal(records.find(record => record.slug === 'kasanyangan').coast, 'West Coast', 'Preserve the captured coast; a district correction is not coast evidence');
assert.equal(records.find(record => record.slug === 'tumaga').district, 1);
assert.equal(records.filter(record => record.district === 1).length, 37);
const source = JSON.parse(await readFile('src/content/Barangay-officials/population2024.json', 'utf8'));
const aliases = {
  'Dulian (Pasonanca)': 'Dulian (Upper Pasonanca)', 'Dulian (Bunguiao)': 'Dulian (Upper Bunguiao)',
  'San Jose (Cawa-Cawa)': 'San Jose Cawa-cawa', 'San Jose (Gusu)': 'San Jose Gusu', Sinunuc: 'Sinunoc',
  'Zone I (Poblacion)': 'Barangay Zone I', 'Zone II (Poblacion)': 'Barangay Zone II',
  'Zone III (Poblacion)': 'Barangay Zone III', 'Zone IV (Poblacion)': 'Barangay Zone IV', 'Talon-Talon': 'Talon-talon',
};
assert.equal(new Set(records.map(record => record.id)).size, 98);
assert.equal(new Set(records.map(record => record.psgcUrl)).size, 98);
for (const record of records) {
  const expected = source[aliases[record.name] || record.name];
  assert.ok(expected, record.name);
  assert.equal(record.sourceName, aliases[record.name] || record.name, 'Verified source identity crosswalk');
  assert.equal(record.population, expected.population, record.name);
  assert.equal(record.category, expected.category, record.name);
  assert.equal(record.psgcUrl, expected.url, record.name);
  assert.equal(record.populationYear, 2024);
}
const browser = await launchBrowser();
try {
  const page = await browser.newPage();
  await page.goto(base + '/government/barangays');
  const categoryValues = await page.getByLabel('Category:', { exact: true }).locator('option').evaluateAll(options => options.map(option => option.value));
  assert.deepEqual(categoryValues.sort(), ['all', ...new Set(records.map(record => record.category))].sort(), 'Only captured PSA classifications are available as filters');
  assert.doesNotMatch(await page.getByLabel('District:', { exact: true }).innerText(), /Coast/);
  assert.doesNotMatch(await page.locator('main').innerText(), /Official Barangay Repository|View Official Page|Sourced directly/);
  assert.doesNotMatch(await page.locator('main').innerText(), /San Rocco|offshore island barangays including Sacol|iv>/);
  assert.equal(await page.getByRole('link', { name: 'City district directory', exact: true }).getAttribute('href'), 'https://zamboangacity.gov.ph/by-district/');
  assert.doesNotMatch(await page.locator('main').innerText(), /Governance Data: Sourced from the Department/);
  const officialLinks = page.locator('footer').getByRole('heading', { name: 'Official Links', exact: true }).locator('..');
  assert.equal(await officialLinks.locator('a[href="/government/barangays"]').count(), 0, 'Official sources do not imply that the volunteer directory is official');
  assert.equal(await page.locator('footer a[href="/government/barangays"]').count(), 1, 'The volunteer directory remains available in the footer');
  await page.getByRole('textbox', { name: 'Search barangays', exact: true }).fill('Kasanyangan');
  const card = page.locator('a[href="/government/barangays?slug=kasanyangan"]');
  await card.waitFor();
  assert.equal(await card.getByText('District 2', { exact: true }).count(), 1);
  assert.equal(await card.getByText('Captured coast: West Coast', { exact: true }).count(), 1, 'List cards separate checked districts from retained coast labels');
  await page.goto(base + '/government/barangays?slug=ayala');
  assert.match(await page.locator('main').innerText(), /27,119/);
  assert.doesNotMatch(await page.locator('main').innerText(), /Term 2023[–-]2026/, 'The retained roster does not establish an officeholder term');
  assert.match(await page.locator('main').innerText(), /Retained roster/);
  await page.goto(base + '/government/barangays?slug=camino-nuevo');
  assert.match(await page.locator('main').innerText(), /Punong Barangay Roster Pending/);
  assert.doesNotMatch(await page.locator('main').innerText(), /0 Members/);
  assert.match(await page.locator('main').innerText(), /Member count unavailable/);
  await page.goto(base + '/government/barangays?slug=kasanyangan');
  assert.match(await page.locator('main').innerText(), /District 2.*Captured coast: West Coast/);
  await page.goto(base + '/government/barangays?slug=zone-i-poblacion');
  assert.doesNotMatch(await page.locator('main').innerText(), /Punong Barangay Roster Pending/);
  for (const [name, capturedCaptain] of [
    ['Dulian (Pasonanca)', 'MA.SOCORRO ALEJANDRO PAYAT'],
    ['Dulian (Bunguiao)', 'JONIT McCLINTOCK HASSAN'],
    ['Sinunuc', 'PILARICA KINTANAR LEDESMA'],
  ]) {
    const record = records.find(record => record.name === name);
    await page.goto(`${base}/government/barangays?slug=${record.slug}`);
    assert.ok((await page.locator('main').innerText()).includes(capturedCaptain), `${name}: join the correct retained roster, without certifying current tenure`);
  }
  console.log('PASS: 98 stable public barangay identities, primary population/category/link parity, district corrections and honest roster states');
} finally {
  await browser.close();
}
