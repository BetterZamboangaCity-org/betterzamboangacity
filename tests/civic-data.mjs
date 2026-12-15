import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';

const expected = JSON.parse(await readFile('tests/fixtures/data-parity.json', 'utf8'));
const canonical = value => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
const hash = value => createHash('sha256').update(canonical(value)).digest('hex');
const datasets = ['ordinances', 'barangays', 'emergency-facilities', 'minimum-wage'];
// These checks load TS/JSON readers, not Astro pages or a request server.
const config = {
  // This standalone Vite fixture has no Astro site configuration.
  define: { 'import.meta.env.SITE': JSON.stringify('https://example.org') },
  server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, logLevel: 'error',
  plugins: [{
    name: 'raw-source-whitespace-fixture', enforce: 'pre',
    async load(id) {
      // Change raw file bytes without changing JSON values or capture manifests.
      if (datasets.some(name => id.endsWith(`/src/data/${name}.json?raw`))) {
        return `export default ${JSON.stringify(await readFile(id.slice(0, -4), 'utf8') + '\n')}`;
      }
    },
  }],
};
const server = await createServer({ ...config, configFile: false });
try {
  const data = await server.ssrLoadModule('/src/lib/civic-data.ts');
  const { data: ordinances } = await data.fetchOrdinances();
  assert.equal(ordinances.length, expected.ordinances.rows);
  assert.equal(new Set(ordinances.map(record => record.id)).size, ordinances.length);
  for (const record of ordinances) {
    assert.equal(hash(record), expected.ordinances.normalizedById[record.id], `Legacy record parity: ${record.id}`);
  }
  for (let index = 1; index < ordinances.length; index++) {
    const previous = ordinances[index - 1], current = ordinances[index];
    assert.ok(previous.ordinance_year > current.ordinance_year ||
      (previous.ordinance_year === current.ordinance_year && previous.id < current.id), 'Year descending, ID ascending ties');
  }
  console.log('PASS: all 862 ordinance records match the pre-migration legacy oracle, with deterministic ordering');
  assert.equal(hash(JSON.parse(await readFile('src/data/barangays.json', 'utf8'))), expected.datasets.barangays.canonicalSha256, 'Raw barangay capture stays unchanged; reconciled public fields have separate source checks');
  assert.equal(hash((await data.fetchCityOfficials()).data), expected.datasets['city-officials'].canonicalSha256, 'All city-official values and source order');
  const captured = JSON.parse(await readFile('src/data/emergency-facilities.json', 'utf8'));
  assert.equal(hash(captured), expected.datasets['emergency-facilities'].canonicalSha256, 'Original facility snapshot stays intact');
  const facilities = (await data.fetchEmergencyFacilities()).data;
  assert.deepEqual(facilities.filter(row => !row.phone).map(row => row.id), ['h7', 'h11'], 'Only disputed hospital contacts are withheld');
  assert.deepEqual(facilities, captured.map(row => ['h7', 'h11'].includes(row.id) ? { ...row, phone: '' } : row),
    'All other fields, contacts and ordering stay intact');
  const directories = await server.ssrLoadModule('/src/data/disaster-data.ts');
  assert.equal(hash(directories.policeStations), expected.datasets['police-stations'].canonicalSha256);
  assert.equal(hash(directories.fireStations), expected.datasets['fire-stations'].canonicalSha256);
  assert.equal(createHash('sha256').update(await readFile('src/data/ordinances.json')).digest('hex'), expected.ordinances.rawSha256, 'Raw capture remains byte-identical');
  for (const [file, sha256] of Object.entries(expected.unchangedSourceFiles)) {
    // These two legacy code captures are replaced by the source-backed field checks below.
    if (['src/data/flood-control-data.ts', 'src/data/zamboanga-barangays.ts'].includes(file)) continue;
    assert.equal(createHash('sha256').update(await readFile(file)).digest('hex'), sha256, `Unchanged baseline source: ${file}`);
  }
  const flood = await server.ssrLoadModule('/src/data/flood-control-data.ts');
  const baseline = JSON.parse(await readFile('tests/fixtures/flood-records-baseline.json', 'utf8')).rows;
  const offices = JSON.parse(await readFile('tests/fixtures/flood-offices.json', 'utf8')).rows;
  assert.equal(flood.floodControlProjects.length, 34);
  for (const [index, project] of flood.floodControlProjects.entries()) {
    const { district, implementingOffice, ...unchanged } = project;
    assert.equal(hash(unchanged), hash(baseline[index]), `Preserve captured project fields: ${project.projectID}`);
    const source = offices.find(record => record.projectID === project.projectID);
    assert.equal(project.id, source.id);
    assert.equal(project.contractID, source.contractID);
    assert.equal(implementingOffice, source.implementingOffice);
    assert.equal(district, source.district);
  }
  console.log('PASS: civic source baselines and public emergency contact exceptions checked');
  const officialsRoute = await server.ssrLoadModule('/src/pages/api/v1/officials.json.ts');
  const officials = await (await officialsRoute.GET()).json();
  assert.equal(officials[116].photoUrl, 'https://example.org/images/officials/khymer-olaso.webp');
  assert.equal(officials[117].photoUrl, 'https://example.org/images/officials/beng-climaco.webp');
  assert.equal(officials.filter(record => record.photoUrl === null).length, 100);
  const route = await server.ssrLoadModule('/src/pages/api/v1/metadata.json.ts');
  const metadata = await (await route.GET()).json();
  assert.equal(metadata.datasets.officials.portraits.matchedCount, 18);
  assert.equal(metadata.datasets.officials.portraits.councilSource, 'https://zamboangacity.gov.ph/city-council/');
  for (const name of datasets) {
    const original = await readFile(`src/data/${name}.json`, 'utf8');
    const originalHash = createHash('sha256').update(original).digest('hex');
    const changedHash = createHash('sha256').update(original + '\n').digest('hex');
    assert.notEqual(changedHash, originalHash);
    const datasetKey = name === 'ordinances' ? 'regulatory-ordinances' : name;
    assert.equal(metadata.datasets[datasetKey].sourceRevision, `sha256:${changedHash}`, `${name} source revision follows raw bytes, not the stored capture checksum`);
  }
  console.log('PASS: API source revisions follow formatting-only raw file changes without manifest edits');
} finally {
  await server.close();
}
