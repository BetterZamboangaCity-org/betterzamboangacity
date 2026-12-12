import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const expected = JSON.parse(await readFile('tests/fixtures/barangay-profiles.json', 'utf8'));
const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || 'chrome' });
try {
  const page = await browser.newPage({ viewport: expected.viewport });
  const publicRecords = await (await page.request.get(`${base}/api/v1/barangays.json`)).json();
  const databaseRequests = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname.endsWith('.supabase.co')) databaseRequests.push(url.origin + url.pathname);
    return ['localhost', '127.0.0.1'].includes(url.hostname) ? route.continue() : route.abort();
  });
  for (const profile of expected.profiles) {
    const response = await page.goto(`${base}/government/barangays/${encodeURIComponent(profile.slug)}`, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200);
    const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ').trim();
    const current = publicRecords.find(record => record.id === profile.id);
    assert.ok(current, profile.id);
    assert.equal(current.slug, profile.slug, 'Stable profile URL');
    assert.equal(current.name, profile.name, 'Stable profile name');
    assert.equal(await page.getByRole('heading', { level: 1 }).innerText(), `Barangay ${profile.name}`);
    assert.ok(text.includes(current.population), `Reconciled population: ${profile.slug}`);
    assert.ok(text.includes(`District ${current.district}`), `Reconciled district: ${profile.slug}`);
    assert.equal(await page.getByRole('link', { name: 'PSA Record', exact: true }).getAttribute('href'), current.psgcUrl);
    if (profile.slug === 'ayala') {
      assert.ok(text.includes('MERCELITO ACAIN OLVINAR'), 'Existing exact-name roster join');
      assert.ok(text.includes('27,119'), 'Verified 2024 population replaces the older baseline');
    }
    if (profile.slug === 'camino-nuevo') {
      assert.ok(text.includes('Punong Barangay Roster Pending'));
      assert.ok(text.includes('SK Chairperson Roster Pending'));
    }
  }
  await page.goto(`${base}/government/barangays?slug=ayala&utm_source=test`);
  assert.equal(new URL(page.url()).pathname + new URL(page.url()).search, '/government/barangays/ayala', 'Old profile address lands on the new one');
  const unknownPath = await page.goto(`${base}/government/barangays/nope`, { waitUntil: 'domcontentloaded' });
  assert.equal(unknownPath.status(), 404);
  const missing = await page.goto(`${base}/government/barangays?slug=unknown-migration-record`, { waitUntil: 'domcontentloaded' });
  assert.equal(missing.status(), 404);
  assert.ok((await page.locator('main').innerText()).includes('Barangay not found'));
  assert.deepEqual(databaseRequests, []);
  console.log('PASS: all 98 public profiles preserve identity and match reconciled API fields; retained roster/missing states and unknown identity 404');
} finally {
  await browser.close();
}
