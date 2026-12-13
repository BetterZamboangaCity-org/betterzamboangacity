import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';
import { readFileSync } from 'node:fs';
import { districtOneRepresentative, districtTwoRepresentative } from '../src/components/representatives/records.ts';
import { isEnactedBill } from '../src/components/representatives/enactment.ts';

for (const [view, file, totalBills, principalAuthoredCount, coAuthoredCount] of [
  [districtOneRepresentative, 'congresswoman_L020_bills.json', 431, 148, 283],
  [districtTwoRepresentative, 'congressman_L095_bills.json', 28, 16, 12],
]) {
  const raw = JSON.parse(readFileSync(new URL('../src/content/congressman/' + file, import.meta.url)));
  // Independent oracle for these fixed captures only. Keep all other rows, including real substitutes.
  const retained = raw.bills.filter(b => b.billStatus !== 'Substituted by ' + b.billNo);
  assert.deepEqual(view.summary, { totalBills, principalAuthoredCount, coAuthoredCount });
  assert.deepEqual(view.profile, raw.profile);
  assert.deepEqual(view.bills, retained, 'Preserve order, roles, dates, statuses, history and links');
  assert.equal(new Set(view.bills.map(b => b.billNo)).size, totalBills);
}
assert.deepEqual(districtOneRepresentative.bills.filter(isEnactedBill).map(b => b.billNo).sort(), ['HB04058', 'HB08220', 'HB08476']);
assert.equal(districtOneRepresentative.bills.find(b => b.billNo === 'HB08476').authorshipType, 'Principal Authored Bills');
assert.equal(districtOneRepresentative.bills.find(b => b.billNo === 'HB06825').billStatus, 'Substituted by HB08476');
assert.equal(districtOneRepresentative.bills.find(b => b.billNo === 'HB07417').billStatus, 'Substituted by HB08413');
assert.match(districtTwoRepresentative.bills.find(b => b.billNo === 'HB07917').billStatus, /^Pending/);
assert.equal(districtTwoRepresentative.bills.filter(isEnactedBill).length, 0);

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const browser = await launchBrowser();
try {
  const page = await browser.newPage();
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  await page.goto(`${base}/zamboanga-city/house-of-representatives`, { waitUntil: 'domcontentloaded' });
  const stage = page.getByRole('heading', { name: '4. Enacted into Law (Republic Act)', exact: true });
  await stage.waitFor();
  const stageText = await stage.locator('..').locator('..').innerText();
  assert.match(stageText, /D1: 2% \(3\)/);
  assert.match(stageText, /D2: 0% \(0\)/);
  const stageBars = stage.locator('..').locator('..').locator('..').locator('div[style]');
  assert.deepEqual(await stageBars.evaluateAll(nodes => nodes.map(node => node.style.width)), ['2%', '0%'], 'The enactment bars show the actual rates, including a zero-width zero result');
  const authorship = page.getByRole('row', { name: /Active Authorship/ });
  assert.match(await authorship.innerText(), /34\.3% \(148 \/ 431\).*57\.1% \(16 \/ 28\)/s);
  for (const [member, expected, principal, coauthor, original] of [
    ['L020', 3, 148, 283, 'HB06825'],
    ['L095', 0, 16, 12, 'HB06771'],
  ]) {
    await page.goto(`${base}/zamboanga-city/house-of-representatives?rep=${member}`);
    const byName = name => page.getByRole('button', { name, exact: true });
    await byName(`Principal Authored (${principal})`).waitFor();
    await byName(`Co-Authored (${coauthor})`).press('Enter');
    const lookup = page.getByRole('textbox', { name: 'Search bills', exact: true });
    await lookup.fill(original);
    await page.getByText(original, { exact: true }).waitFor();
    await byName('History').press('Enter');
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    assert.ok((await dialog.innerText()).includes('House Bill/Resolution No.: ' + original));
    assert.ok((await dialog.getByRole('link').getAttribute('href')).endsWith('/' + original + '.pdf'));
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await lookup.fill('');
    await byName(`All Bills (${principal + coauthor})`).press('Enter');
    await byName(`Principal Authored (${principal})`).press('Enter');
    const enacted = page.getByRole('button', { name: /^Enacted into Law \(Republic Act\)/ });
    await enacted.waitFor();
    assert.match(await enacted.innerText(), new RegExp(`\\b${expected}\\s*\\(`), `${member}: count only explicit enacted records, not old-law references or substituted rows`);
    await enacted.click();
    if (expected) {
      await page.getByText('HB04058', { exact: true }).waitFor();
      for (const bill of ['HB04058', 'HB08220', 'HB08476']) assert.equal(await page.getByText(bill, { exact: true }).count(), 1);
      assert.equal(await page.getByRole('button', { name: 'History', exact: true }).count(), 3, 'Enacted action selects exactly the three enacted records');
      await page.getByRole('button', { name: 'Clear enacted filter', exact: true }).click();
      const search = page.getByRole('textbox', { name: 'Search bills', exact: true });
      await search.fill('HB04058');
      await page.getByText('HB04058', { exact: true }).waitFor();
      await enacted.click();
      assert.equal(await search.inputValue(), 'HB04058', 'Enacted scope composes with the resident search');
      assert.equal(await page.getByRole('button', { name: 'History', exact: true }).count(), 1);
      await page.getByRole('button', { name: 'Clear enacted filter', exact: true }).click();
      assert.equal(await search.inputValue(), 'HB04058');
      await search.fill('');
      await page.getByRole('button', { name: /^All Bills/ }).click();
      await enacted.click();
      await page.getByText('HB04058', { exact: true }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'History', exact: true }).count(), 3, 'All-authorship enacted scope excludes the substituted coauthor row');
    } else {
      await page.getByText('No bills found matching your current filter criteria.', { exact: true }).waitFor();
    }
  }
  console.log('PASS: House profiles preserve original filings and history, count separate substitutes once and use explicit enactment');
} finally {
  await browser.close();
}
