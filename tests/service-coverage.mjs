import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { checkMetadata } from './metadata.mjs';

const output = '.vercel/output/static';
const inventory = JSON.parse(await readFile('docs/data/service-charter-inventory-2026.json', 'utf8'));
const included = new Set(inventory.ledger.filter(row => row.disposition === 'included' || row.disposition === 'grouped').flatMap(row => row.serviceIds));
assert.equal(included.size, inventory.publicServiceCount);
const covered = new Set(inventory.ledger.flatMap(row => row.sourcePages));
assert.ok(inventory.ledger.every(row => row.reviewStatus === 'reviewed'));
for (let page = 27; page <= 761; page++) assert.ok(covered.has(page), `Source page ${page} has a reviewed disposition`);

const built = new Set((await readdir(`${output}/services`, { withFileTypes: true })).filter(entry => entry.isDirectory()).map(entry => entry.name));
assert.deepEqual([...built].sort(), [...included].sort(), 'Every included transaction has exactly one built page; excluded routes are absent');

const functionOutput = '.vercel/output/functions/_render.func';
const config = JSON.parse(await readFile(`${functionOutput}/.vc-config.json`, 'utf8'));
const { default: handler } = await import(pathToFileURL(`${process.cwd()}/${functionOutput}/${config.handler}`));
const originalFetch = globalThis.fetch;
const serverFetches = [];
let directory;
try {
  globalThis.fetch = async (input) => {
    serverFetches.push(String(input));
    throw new Error('The service directory can render without external feeds');
  };
  const response = await handler.fetch(new Request('https://preview.example/services'));
  assert.equal(response.status, 200);
  directory = await response.text();
} finally {
  globalThis.fetch = originalFetch;
}
assert.deepEqual(serverFetches, [], 'The service directory makes no server fetches');
assert.match(directory, /id="topbar-clock"/, 'The live information strip stays visible');
checkMetadata(directory, 'https://www.betterzamboangacity.org/services');
const targets = [...directory.matchAll(/href="\/services\/([a-z0-9-]+)(?:\?[^\"]*)?"/g)].map(([, id]) => id);
assert.deepEqual([...new Set(targets)].sort(), [...included].sort(), 'Every source record is discoverable through real server-rendered links');
assert.doesNotMatch(directory, /&quot;requirements&quot;|&quot;agencyAction&quot;/, 'Full details are not serialized into directory hydration');

const sitemap = await readFile(`${output}/sitemap.xml`, 'utf8');
const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, value]) => value);
const serviceLocations = locations.filter(url => new URL(url).pathname.startsWith('/services/'));
assert.deepEqual(serviceLocations.sort(), [...included].map(id => `https://www.betterzamboangacity.org/services/${id}`).sort());
for (const id of included) {
  assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  const html = await readFile(`${output}/services/${id}/index.html`, 'utf8');
  checkMetadata(html, `https://www.betterzamboangacity.org/services/${id}`);
  assert.equal((html.match(/<main\b/g) || []).length, 1, id);
  assert.equal((html.match(/<h1\b/g) || []).length, 1, id);
  for (const heading of ['Requirements', 'Service steps', 'Fees', 'Processing time', 'Source notes']) assert.ok(html.includes(`>${heading}</h2>`), `${id}: ${heading}`);
  for (const [, heading] of html.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)) {
    const action = heading.replace(/<[^>]*>/g, '').replace(/^\s*\d+\.\s*/, '').trim();
    assert.ok(action.length >= 3, `${id}: a client step is a complete action, not a broken cell`);
  }
  assert.match(html, /CITIZENS-CHARTER-1ST-EDITION-2026_compressed\.pdf#page=\d+/);
}
const crosswalk = JSON.parse(await readFile('docs/data/service-topic-crosswalk-2026.json', 'utf8'));
assert.equal(crosswalk.topics.length, 47);
assert.equal(new Set(crosswalk.topics.map(row => row.legacyTopic)).size, 47);
for (const row of crosswalk.topics) {
  assert.ok(row.reason);
  assert.ok(row.disposition === 'unsupported' || row.serviceIds.length);
  for (const id of row.serviceIds) assert.ok(included.has(id), `${row.legacyTopic}: ${id}`);
}
console.log(`PASS: ${included.size} reviewed source identities match built pages, directory links and sitemap; all735 body pages and47 old topics have dispositions`);
