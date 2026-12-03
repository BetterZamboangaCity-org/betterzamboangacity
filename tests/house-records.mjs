import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';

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
  for (const [member, expected] of [['L020', 3], ['L095', 0]]) {
    await page.goto(`${base}/zamboanga-city/house-of-representatives?rep=${member}`);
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
  console.log('PASS: explicit House enactment counts and enacted action exclude pending/amending and substituted records');
} finally {
  await browser.close();
}
