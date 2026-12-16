import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';

const base = process.env.BASE_URL || 'http://127.0.0.1:4321';
const built = process.argv.includes('--built');
const parity = JSON.parse(await readFile('tests/fixtures/data-parity.json', 'utf8'));
const canonicalHash = value => createHash('sha256').update(JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item)).digest('hex');
async function asset(name) {
  if (built) return readFile(`.vercel/output/static/api/v1/${name}.json`, 'utf8');
  const response = await fetch(`${base}/api/v1/${name}.json`);
  assert.equal(response.status, 200, `Public v1 ${name} asset exists`);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.equal(response.headers.get('access-control-allow-origin'), '*', 'Public read-only API permits browser consumers');
  assert.equal(response.headers.get('access-control-allow-credentials'), null, 'Public API does not enable credentialed cross-origin reads');
  assert.equal(response.headers.get('cache-control'), 'public, max-age=0, must-revalidate', 'Stable v1 URLs revalidate');
  return response.text();
}
const metadata = JSON.parse(await asset('metadata'));
assert.equal(metadata.apiVersion, 'v1');
const datasets = [
  ['ordinances', 'ordinances', 'ordinances', 862],
  ['regulatory-ordinances', 'ordinances/regulatory', 'ordinances', 862],
  ['revenue-ordinances', 'ordinances/revenue', 'revenue-ordinances', 272],
  ['appropriation-ordinances', 'ordinances/appropriation', 'appropriation-ordinances', 70],
  ['officials', 'officials', '../content/city-officials/zamboanga_city_officials', 118],
  ['barangays', 'barangays', 'barangays', 98],
  ['emergency-facilities', 'emergency-facilities', 'emergency-facilities', 22],
  ['minimum-wage', 'minimum-wage', 'minimum-wage', 5],
  ['schools-basic-education', 'schools/basic-education', 'schools-basic-education', 342],
  ['schools-higher-education', 'schools/higher-education', 'schools-higher-education', 20],
];
assert.deepEqual(Object.keys(metadata.datasets).sort(), datasets.map(([key]) => key).sort());
for (const [key, assetPath, sourceFile, count] of datasets) {
  const text = await asset(assetPath);
  const records = JSON.parse(text);
  assert.ok(Array.isArray(records), 'Record endpoints retain array responses');
  assert.equal(records.length, count, `Complete ${key} dataset`);
  const info = metadata.datasets[key];
  assert.equal(info.url, `/api/v1/${assetPath}.json`);
  assert.equal(info.recordCount, count);
  assert.equal(info.revision, `sha256:${createHash('sha256').update(text).digest('hex')}`, 'Revision identifies exact served UTF8 JSON bytes');
  const source = await readFile(`src/data/${sourceFile}.json`);
  assert.equal(info.sourceRevision, `sha256:${createHash('sha256').update(source).digest('hex')}`, 'Source revision identifies raw file bytes');
  assert.ok(Number.isFinite(Date.parse(info.capturedAt)), 'Capture date is source metadata');
  if (key === 'ordinances' || key === 'regulatory-ordinances') {
    assert.equal(new Set(records.map(record => record.id)).size, count);
    for (const record of records) assert.equal(canonicalHash(record), parity.ordinances.normalizedById[record.id], `Public legacy parity: ${record.id}`);
  } else if (key === 'revenue-ordinances' || key === 'appropriation-ordinances') {
    assert.equal(new Set(records.map(record => record.id)).size, count);
    for (const record of records) assert.ok(record.id && record.ordinance_number && record.official_title, `Valid ${key} record: ${record.id}`);
  } else if (key === 'schools-basic-education') {
    assert.equal(info.redistribution, 'confirmed');
    assert.equal(info.reconciliation?.reconciledAt, '2026-12-08');
    assert.equal(new Set(records.map(record => record.id)).size, count);
    for (const record of records) {
      assert.ok(record.id && record.name && (record.sector === 'Public' || record.sector === 'Private') && record.curricular_classification, `Valid ${key} record: ${record.id}`);
      assert.ok(record.source && record.source.name && record.source.url && record.source.retrievedAt, `Record attribution: ${record.id}`);
      assert.ok(Array.isArray(record.additional_sources), `Additional sources array: ${record.id}`);
    }
    const byId = Object.fromEntries(records.map(record => [record.id, record]));
    assert.equal(byId['deped-arturo-eustaquio-memorial-science-high-school'].deped_school_id, '404923', 'Verified DepEd ID backfilled');
    assert.equal(byId['deped-ateneo-de-zamboanga-university'].deped_school_id, '404925', 'Exact-match JHS ESC ID backfilled');
    assert.equal(byId['deped-ateneo-de-zamboanga-university'].website, 'https://adzu.edu.ph/academics/junior-high-school/');
    assert.equal(byId['deped-bethany-child-development-center'].deped_school_id, '404926', 'Verified DepEd ID backfilled');
    assert.equal(byId['deped-zamboanga-veritas-school'].offers.kindergarten, false);
    assert.equal(byId['deped-zamboanga-veritas-school'].curricular_classification, 'ES and JHS', 'Grades 1-10 row must not claim Kindergarten');
    assert.equal(byId['deped-ateneo-de-zamboanga'].barangay, 'Tumaga');
    assert.equal(byId['deped-ateneo-de-zamboanga'].district, 'District 1');
    assert.equal(byId['deped-sti-college-zamboanga'].roster_status, 'conflicting_closure_evidence');
  } else if (key === 'schools-higher-education') {
    assert.equal(info.redistribution, 'confirmed');
    assert.equal(info.reconciliation?.reconciledAt, '2026-12-08');
    assert.equal(new Set(records.map(record => record.id)).size, count);
    for (const record of records) {
      assert.ok(record.id && record.name && record.institution_type && record.municipality === 'City of Zamboanga', `Valid ${key} record: ${record.id}`);
      assert.ok(record.source && record.source.name && record.source.url && record.source.retrievedAt, `Record attribution: ${record.id}`);
      assert.ok(Array.isArray(record.additional_sources), `Additional sources array: ${record.id}`);
    }
    const byId = Object.fromEntries(records.map(record => [record.id, record]));
    assert.equal(byId['ched-immaculate-conception-archdiocesan-school'].website, null, 'Non-institution website published as unavailable');
    assert.equal(byId['ched-ferndale-college-zamboanga-peninsula'].website, 'https://ferndalecolleges.com', 'Verified CHED HEI directory website applied');
    assert.equal(byId['ched-ebenezer-bible-college-and-seminary'].website, null, 'Unreachable source website published as unavailable');
  } else if (key === 'officials') {
    const elections = JSON.parse(source);
    assert.equal(canonicalHash(elections), parity.datasets['city-officials'].canonicalSha256);
    assert.deepEqual(records.map(({ photoUrl, ...row }) => row), elections, 'Election fields and snapshot order');
    // Election snapshot order differs from the City Council gallery order.
    const paths = [
      'bong-atilano', 'kap-fred-atilano', 'rey-bayoging', 'jihan-edding', 'gian-enriquez', 'joel-esteban',
      'bg-guingona', 'vladimir-jimenez', 'lit-lit-macrohon', 'junnie-navarro', 'hannah-nuno', 'king-omaga',
      'mel-sadain', 'james-siason', 'dan-vicente', 'kim-villaflores', 'khymer-olaso', 'beng-climaco',
    ].map(slug => `/images/officials/${slug}.webp`);
    const expected = [...Array(100).fill(null), ...paths.map(path => `https://www.betterzamboangacity.org${path}`)];
    assert.deepEqual(records.map(row => row.photoUrl), expected, 'All 18 portraits match the 2025 election records');
    const portraits = await readFile('src/content/city-officials/portraits.json');
    const hashes = new Map(JSON.parse(portraits).map(photo => [photo.photoUrl, photo.sha256]));
    for (const path of paths) {
      const bytes = built ? await readFile(`.vercel/output/static${path}`)
        : Buffer.from(await (await fetch(base + path)).arrayBuffer());
      assert.equal(createHash('sha256').update(bytes).digest('hex'), hashes.get(path), `Portrait bytes: ${path}`);
    }
    assert.equal(info.portraits.revision, `sha256:${createHash('sha256').update(portraits).digest('hex')}`);
    assert.equal(info.portraits.matchedCount, 18);
    assert.equal(info.portraits.mayorVerifiedAt, '2026-12-13');
    assert.equal(info.portraits.councilVerifiedAt, '2026-12-14');
    assert.equal(info.portraits.councilSource, 'https://zamboangacity.gov.ph/city-council/');
    assert.equal(info.capturedAt, '2026-09-20T05:08:36+08:00');
    assert.equal(info.source.baseCommit, 'bf9dcad35522fb1766e929407bd90ffe42abeaf9');
    assert.match(info.source.publisher, /OpenHalalan/);
    assert.match(info.redistribution, /Zamboanga City Council gallery/);
    assert.match(info.redistribution, /House of Representatives/);
  } else if (key === 'emergency-facilities') {
    const captured = JSON.parse(source);
    assert.equal(canonicalHash(captured), parity.datasets[key].canonicalSha256);
    const withheld = captured.filter(row => ['h7', 'h11'].includes(row.id));
    assert.equal(withheld.length, 2);
    for (const row of withheld) {
      assert.ok(!text.includes(row.phone), row.id + ' disputed number absent from public data');
      row.phone = '';
    }
    assert.deepEqual(records, captured, 'Only the two disputed numbers may change');
  } else if (key === 'barangays') {
    const baseline = JSON.parse(await readFile('src/data/barangays.json', 'utf8'));
    assert.equal(canonicalHash(baseline), parity.datasets.barangays.canonicalSha256, 'Raw barangay capture remains unchanged');
    const approvedFields = new Set(['district', 'category', 'population', 'psgcUrl', 'sourceName', 'populationYear']);
    const unchanged = rows => rows.map(record => Object.fromEntries(Object.entries(record).filter(([key]) => !approvedFields.has(key))));
    assert.equal(canonicalHash(unchanged(records)), canonicalHash(unchanged(baseline)), 'Only approved barangay fields change, with stable identity and source order');
    const corrections = await readFile('src/data/barangay-reconciliation.json');
    assert.equal(info.reconciliation.revision, `sha256:${createHash('sha256').update(corrections).digest('hex')}`);
    assert.equal(info.reconciliation.populationYear, 2024);
  } else if (key === 'minimum-wage') {
    assert.equal(new Set(records.map(record => record.id)).size, count);
    for (const record of records) {
      assert.ok(record.id && record.orderNumber && record.effectiveDate && record.retrievedDate && record.officialOrderUrl);
      assert.equal(record.psgcCode, '0900000000', `${record.id}: current 10-digit Region IX PSGC code`);
      assert.equal(record.psgcCorrespondenceCode, '090000000', `${record.id}: legacy 9-digit Region IX PSGC correspondence code`);
      assert.equal(record.previousOrderNumber, undefined, `${record.id}: no collapsed scalar previousOrderNumber`);
      assert.equal(record.previousEffectiveDate, undefined, `${record.id}: no collapsed scalar previousEffectiveDate`);
      assert.equal(record.previousOrderUrl, undefined, `${record.id}: no collapsed scalar previousOrderUrl`);
      assert.ok(Array.isArray(record.previousOrders) && record.previousOrders.length >= 1, `${record.id}: previousOrders array present`);
      for (const prev of record.previousOrders) {
        assert.ok(prev.orderNumber && prev.territory && prev.effectiveDate && prev.officialOrderUrl);
        assert.ok(typeof prev.previousAmount === 'number' && prev.previousAmount > 0);
      }
      assert.ok(typeof record.currentAmount === 'number' && record.currentAmount > 0);
    }
    const byId = new Map(records.map(record => [record.id, record]));
    assert.equal(byId.get('rix-24-non-agriculture')?.currentAmount, 464);
    assert.equal(byId.get('rix-24-non-agriculture')?.appliesToZamboangaCity, true);
    assert.equal(byId.get('rix-24-agriculture')?.currentAmount, 451);
    assert.equal(byId.get('rix-24-agriculture')?.appliesToZamboangaCity, true);
    assert.equal(byId.get('rix-dw-06-chartered-cities')?.currentAmount, 6000);
    assert.equal(byId.get('rix-dw-06-chartered-cities')?.appliesToZamboangaCity, true);

    const suluFirstClass = byId.get('rix-dw-06-sulu-first-class');
    assert.equal(suluFirstClass?.previousOrders.length, 1);
    assert.deepEqual(suluFirstClass?.previousOrders[0], {
      orderNumber: 'Wage Order No. BARMM-DW-01',
      territory: 'First-Class Municipalities in Sulu Province (prior to transfer under Executive Order No. 91)',
      previousAmount: 5000,
      effectiveDate: '2024-09-19',
      officialOrderUrl: 'https://nwpc.dole.gov.ph/wp-content/uploads/2024/09/WO-No.-BARMM-DW-01.pdf',
    });

    const otherMunicipalities = byId.get('rix-dw-06-other-municipalities');
    assert.equal(otherMunicipalities?.previousOrders.length, 2);
    assert.deepEqual(otherMunicipalities?.previousOrders, [
      {
        orderNumber: 'Wage Order No. RIX-DW-05',
        territory: 'Other Municipalities in Region IX',
        previousAmount: 5000,
        effectiveDate: '2025-04-03',
        officialOrderUrl: 'https://nwpc.dole.gov.ph/wp-content/uploads/2025/03/Wage-Order-No.-RIX-DW-05.pdf',
      },
      {
        orderNumber: 'Wage Order No. BARMM-DW-01',
        territory: 'Other Municipalities in Sulu Province (prior to transfer under Executive Order No. 91)',
        previousAmount: 5000,
        effectiveDate: '2024-09-19',
        officialOrderUrl: 'https://nwpc.dole.gov.ph/wp-content/uploads/2024/09/WO-No.-BARMM-DW-01.pdf',
      },
    ]);
  } else {
    assert.equal(canonicalHash(records), parity.datasets[key].canonicalSha256, `Complete public ${key} parity`);
  }
}
if (!built) {
  assert.equal((await fetch(`${base}/api/v2/metadata.json`)).status, 404, 'Unknown API versions do not silently serve v1');
}
if (process.argv.includes('--built')) {
  const ids = Object.keys(parity.ordinances.normalizedById);
  const markers = [ids[0], ids[Math.floor(ids.length / 2)], ids.at(-1)];
  const root = '.vercel/output/static';
  for (const file of await readdir(root, { recursive: true })) {
    if (!file.endsWith('.js')) continue;
    const text = await readFile(`${root}/${file}`, 'utf8');
    assert.doesNotMatch(text, /@supabase|\.supabase\.co|PUBLIC_(?:ORDINANCES_)?SUPABASE/, `No database client/config: ${file}`);
    assert.ok(!markers.some(id => text.includes(id)), `Ordinance corpus stays out of browser JS: ${file}`);
  }
}
console.log('PASS: API v1 arrays, metadata, exact-byte revisions, complete counts and build isolation at the selected boundary');
