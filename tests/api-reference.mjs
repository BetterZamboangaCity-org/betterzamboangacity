// Checks the developer reference and /openapi.json against the built API. Run after `npm run build`.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import { Validator } from '@seriousme/openapi-schema-validator';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const output = '.vercel/output/static';
const origin = 'https://www.betterzamboangacity.org';
const referencePath = '/open-data/api';

const decode = (text) => text.replace(/&(#\d+|#x[\da-f]+|amp|lt|gt|quot);/gi, (_, entity) => entity.startsWith('#')
  ? String.fromCodePoint(Number(entity[1].toLowerCase() === 'x' ? `0${entity.slice(1)}` : entity.slice(1)))
  : { amp: '&', lt: '<', gt: '>', quot: '"' }[entity.toLowerCase()]);
const attribute = (tag, name) => decode(tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? '');
const text = (html) => decode(html.replace(/<[^>]+>/g, '')).trim();
const blocks = (html, tag, marker) => [...html.matchAll(new RegExp(`(<${tag}\\b[^>]*\\s${marker}(?=[=\\s>])[^>]*>)([\\s\\S]*?)</${tag}>`, 'g'))]
  .map(([, open, inner]) => ({ open, inner }));
const page = (route) => readFile(`${output}${route}/index.html`, 'utf8');
const json = async (route) => JSON.parse(await readFile(`${output}${route}`, 'utf8'));

// The route list comes from the built files, never from the reference itself.
const routes = (await readdir(`${output}/api`, { recursive: true }))
  .filter((file) => file.endsWith('.json')).map((file) => `/api/${file}`).sort();
assert.ok(routes.length, 'The build publishes API routes');

const html = await page(referencePath);
assert.equal([...html.matchAll(/<h1\b/g)].length, 1, 'Reference has one h1');

const listed = blocks(html, 'li', 'data-route');
assert.deepEqual(listed.map(({ open }) => attribute(open, 'data-route')).sort(), routes, 'Every published API route is listed once');

const kind = (value) => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
const isObject = (value) => kind(value) === 'object';

// An example keeps every key of a real value. Only arrays and the datasets map may be shortened.
function matches(example, actual, key) {
  if (Array.isArray(example)) {
    return Array.isArray(actual) && (example.length > 0 || actual.length === 0)
      && example.length <= actual.length && example.every((item, index) => matches(item, actual[index]));
  }
  if (isObject(example)) {
    if (!isObject(actual)) return false;
    const keys = Object.keys(example);
    if (key !== 'datasets' && keys.length !== Object.keys(actual).length) return false;
    return keys.length > 0 && keys.every((name) => Object.hasOwn(actual, name) && matches(example[name], actual[name], name));
  }
  return example === actual;
}

// OpenAPI: a valid 3.1 document whose schemas accept every built response and reject broken ones.
const spec = await json('/openapi.json');
const validator = new Validator();
const validation = await validator.validate(structuredClone(spec));
assert.ok(validation.valid, `OpenAPI document is valid: ${JSON.stringify(validation.errors)}`);
assert.equal(validator.version, '3.1');
assert.deepEqual(Object.keys(spec.paths).sort(), routes, 'OpenAPI lists every published API route and no other');
assert.deepEqual(spec.servers.map(({ url }) => url), ['/'], 'Try it out stays on the serving origin');

// Strict JSON Schema 2020-12, the dialect of OpenAPI 3.1. `components` only anchors the $ref targets.
const ajv = new Ajv2020({ strict: true, allowUnionTypes: true, strictRequired: false, allErrors: true });
addFormats(ajv);
ajv.addKeyword('components');

// Written by hand from the documented v1 structure, never read from the schema under test.
// Each route: a missing required field, then a wrong type.
const counterexamples = {
  '/api/v1/metadata.json': [(body) => delete body.datasets.officials.portraits.revision, (body) => delete body.datasets['minimum-wage'], (body) => { body.datasets.barangays.recordCount = '98'; }],
  '/api/v1/officials.json': [
    ([row]) => delete row.photoUrl,
    ([row]) => { row.year = '2001'; },
    ([row]) => { row.photoUrl = '/portrait.jpg'; },
    ([row]) => { row.photoUrl = 'http://example.org/photo.jpg'; },
    ([row]) => { row.photoUrl = 'https:///photo.jpg'; },
  ],
  '/api/v1/barangays.json': [([row]) => delete row.name, ([row]) => { row.district = '1'; }],
  '/api/v1/emergency-facilities.json': [([row]) => delete row.phone, ([row]) => { row.lat = '6.9'; }],
  '/api/v1/minimum-wage.json': [([row]) => delete row.currentAmount, ([row]) => { row.appliesToZamboangaCity = 'true'; }],
  '/api/v1/ordinances.json': [([row]) => delete row.official_title, ([row]) => { row.authors = 'One author'; }],
  '/api/v1/ordinances/regulatory.json': [([row]) => delete row.id, ([row]) => { row.categories = [1]; }],
  '/api/v1/ordinances/revenue.json': [([row]) => delete row.eli5_summary, ([row]) => { row.pdf_url = 7; }],
  // Every appropriation record has an empty fines array today. The contract still constrains its items.
  '/api/v1/ordinances/appropriation.json': [([row]) => { row.fines = [{ offense_level: 'First' }]; }, ([row]) => { row.active_status = 'Active'; }],
  '/api/v1/schools/basic-education.json': [([row]) => delete row.offers.elementary, ([row]) => { row.deped_school_id = 123; }],
  '/api/v1/schools/higher-education.json': [([row]) => delete row.source.url, ([row]) => { row.institution_type = 'College'; }],
};
assert.deepEqual(Object.keys(counterexamples).sort(), routes, 'Every route has counterexamples');

const deref = (schema) => schema.$ref ? spec.components.schemas[schema.$ref.split('/').at(-1)] : schema;
// Check even optional fields and empty arrays. A permissive schema can accept undeclared fields.
function checkFields(schema, values, path) {
  const node = deref(schema);
  if (node.items) return checkFields(node.items, values.flat(), path);
  const records = values.filter(isObject);
  for (const key of new Set(records.flatMap(Object.keys))) {
    assert.ok(Object.hasOwn(node.properties ?? {}, key), `${path}.${key}: published field is declared`);
  }
  for (const [key, child] of Object.entries(node.properties ?? {})) {
    const field = `${path}.${key}`;
    assert.ok(deref(child).description?.length > 5, `${field}: contract states a meaning`);
    checkFields(child, records.map((record) => record[key]), field);
  }
}

const sourceLinks = new Set();
for (const route of routes) {
  const body = await json(route);
  const operations = spec.paths[route];
  assert.deepEqual(Object.keys(operations), ['get'], `${route}: read-only`);
  const media = operations.get.responses['200'].content['application/json'];
  const validate = ajv.compile({ ...media.schema, components: spec.components });
  const check = (value, label) => assert.ok(validate(value), `${route}: ${label}: ${ajv.errorsText(validate.errors)}`);

  check(body, 'built response matches its schema');
  check(media.example, 'example matches its schema');
  if (route === '/api/v1/emergency-facilities.json') {
    assert.equal(media.example[0].phone, '', 'Show how v1 represents an unavailable contact');
  }
  if (Array.isArray(body)) {
    assert.ok(media.example.length, `${route}: example shows a record`);
    for (const record of media.example) assert.ok(body.some((actual) => matches(record, actual)), `${route}: OpenAPI example is a published record`);
  } else {
    assert.ok(matches(media.example, body), `${route}: OpenAPI example matches the published document`);
  }

  for (const [index, breakIt] of counterexamples[route].entries()) {
    const broken = structuredClone(body);
    breakIt(broken);
    assert.ok(!validate(broken), `${route}: counterexample ${index + 1} must fail`);
  }

  const { description, summary } = operations.get;
  assert.ok(summary.length > 20, route);
  for (const label of ['Verification', 'Reuse', 'Sources']) {
    assert.ok(description.includes(`**${label}:**`), `${route}: ${label}`);
  }
  for (const [, href] of description.matchAll(/\]\(([^)]+)\)/g)) sourceLinks.add(href);
  checkFields(media.schema, [body], route);
}

for (const { open, inner } of listed) {
  const route = attribute(open, 'data-route');
  const body = await json(route);
  assert.match(text(inner), /\bGET\b/, `${route}: states its method`);
  assert.ok(inner.includes(`href="${route}"`), `${route}: direct JSON link`);
  assert.equal(attribute(open, 'data-shape'), kind(body), `${route}: response shape`);
  assert.ok(text(blocks(inner, 'p', 'data-description')[0]?.inner ?? '').length > 20, `${route}: description`);
}

assert.ok(html.includes('href="/openapi.json"'));
assert.match(html, /<noscript>/);
assert.ok(!existsSync(`${output}${referencePath}/swagger/index.html`), 'One API page');
const styles = async (markup) => (await Promise.all([...markup.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)]
  .map(([tag]) => attribute(tag, 'href')).filter((href) => href.startsWith('/'))
  .map((href) => readFile(`${output}${href}`, 'utf8')))).join('') + markup;
assert.ok((await styles(html)).includes('.swagger-ui'), 'Explorer loads the local Swagger UI styles');
assert.ok((await readFile('README.md', 'utf8')).includes(`${origin}/openapi.json`), 'README links to the OpenAPI document');

assert.equal(
  await readFile(`${output}/api/v1/ordinances.json`, 'utf8'),
  await readFile(`${output}/api/v1/ordinances/regulatory.json`, 'utf8'),
  'The documented compatibility alias is byte-identical',
);

// Run the browser example against the built files.
const scripts = Object.fromEntries(blocks(html, 'pre', 'data-script').map(({ open, inner }) => [attribute(open, 'data-script'), text(inner)]));
const curlUrls = scripts.curl?.match(/https?:\/\/[^\s'"]+/g) ?? [];
assert.ok(curlUrls.length, 'Has a curl request');
for (const url of curlUrls) assert.ok(routes.includes(url.replace(origin, '')), `curl uses a published route: ${url}`);
const logged = [];
const AsyncFunction = (async () => {}).constructor;
await new AsyncFunction('fetch', 'console', scripts.fetch)(async (url) => {
  assert.ok(String(url).startsWith(`${origin}/`), 'fetch example uses the public origin');
  const body = await readFile(`${output}${new URL(url).pathname}`, 'utf8');
  return { ok: true, status: 200, json: async () => JSON.parse(body) };
}, { log: (...values) => logged.push(values) });
assert.ok(logged.length && logged.flat().every((value) => value !== undefined), 'fetch example prints a result');

// Internal links, anchors and repository links resolve.
const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
const links = [...main.matchAll(/<a\b[^>]*>/g)].map(([tag]) => attribute(tag, 'href'));
const noticesPath = '/open-data/swagger-ui-notices.txt';
assert.ok(links.includes(noticesPath), 'The API reference links to the Swagger UI software notices');
const notices = await readFile(output + noticesPath);
for (const file of ['LICENSE', 'NOTICE', 'swagger-ui-es-bundle.js.LICENSE.txt']) {
  const original = await readFile(`node_modules/swagger-ui-dist/${file}`);
  assert.ok(original.length && notices.includes(original), `Swagger UI preserves every byte of ${file}`);
}
const css = await readFile('node_modules/swagger-ui-dist/swagger-ui.css', 'utf8');
for (const name of ['normalize.css', 'tailwindcss']) {
  const banner = css.split('/*! ').find((part) => part.startsWith(name + ' '))?.split('*/')[0];
  assert.ok(banner && notices.includes(`/*! ${banner}*/`), `Swagger UI preserves the ${name} banner`);
}

assert.ok(sourceLinks.size);
for (const href of [...links, ...sourceLinks]) {
  if (href.startsWith('#')) assert.ok(html.includes(` id="${href.slice(1)}"`), `Anchor resolves: ${href}`);
  else if (href.startsWith('/')) {
    const file = `${output}${href}`;
    const target = existsSync(file) && (await stat(file)).isDirectory() ? `${file}/index.html` : file;
    assert.ok(existsSync(target), `Internal link resolves: ${href}`);
  } else {
    const repository = href.match(/github\.com\/BetterZamboangaCity-org\/betterzamboangacity\/blob\/master\/([^#?]+)/);
    if (repository) assert.ok(existsSync(repository[1]), `Repository link resolves: ${href}`);
  }
}

assert.ok((await page('/open-data')).includes('href="/api/v1/officials.json"'), 'Data sources links to the election results');
for (const source of ['/open-data', '/site-map']) {
  assert.ok((await page(source)).includes(`href="${referencePath}"`), `${source} links to the reference`);
}
assert.ok((await readFile('README.md', 'utf8')).includes(`${origin}${referencePath}`), 'README links to the reference');

console.log(`PASS: developer reference and OpenAPI cover ${routes.length} built routes, their schemas, fields, examples and links`);
