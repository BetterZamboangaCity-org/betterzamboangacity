import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { attributes, checkMetadata } from './metadata.mjs';
import { loadBuiltWorker } from './fixtures/built-worker.mjs';

const canonical = 'https://www.betterzamboangacity.org/government/barangays';
const liveFeedOrigins = ['https://api.open-meteo.com', 'https://open.er-api.com'];
const originalFetch = globalThis.fetch;
let close = async () => {};
let render;
const source = process.argv.includes('--source');
try {
  if (source) {
    const { createServer } = await import('vite');
    const { getViteConfig } = await import('astro/config');
    const { experimental_AstroContainer } = await import('astro/container');
    const config = await getViteConfig({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, logLevel: 'error' })({ mode: 'test', command: 'serve' });
    const server = await createServer({ ...config, configFile: false });
    close = () => server.close();
    const { default: react } = await server.ssrLoadModule('@astrojs/react/server.js');
    const container = await experimental_AstroContainer.create({
      astroConfig: { site: 'https://www.betterzamboangacity.org' },
      renderers: [{ name: '@astrojs/react', ssr: react }],
    });
    container.addClientRenderer({ name: '@astrojs/react', entrypoint: '@astrojs/react/client.js' });
    const html = async (file) => await (await container.renderToResponse((await server.ssrLoadModule(file)).default, { request: new Request('https://preview.example/'), partial: false })).text();
    const { profiles } = JSON.parse(await readFile(new URL('./fixtures/barangay-profiles.json', import.meta.url), 'utf8'));
    // Stand-in for the prerendered assets the Worker reads: the two source pages and an empty profile per slug.
    const pages = {
      '/government/barangays': await html('/src/pages/government/barangays.astro'),
      '/government/barangay-not-found': await html('/src/pages/government/barangay-not-found.astro'),
      ...Object.fromEntries(profiles.map(({ slug }) => [`/government/barangays/${slug}`, ''])),
    };
    const ASSETS = { fetch: async (input) => {
      const body = pages[new URL(input instanceof Request ? input.url : input).pathname];
      return body === undefined ? new Response('Not found', { status: 404 }) : new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    } };
    const { default: worker } = await import('../src/worker.ts');
    render = (request) => worker.fetch(request, { ASSETS });
  } else {
    render = await loadBuiltWorker();
  }
  globalThis.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (liveFeedOrigins.includes(new URL(url).origin)) return new Response(null, { status: 503 });
    return originalFetch(input, init);
  };
  for (const query of ['?slug=not-a-barangay', '?slug=', '?slug=%3Cscript%3E', '?slug=..%2Fabout', '?slug=ayala%2F..']) {
    const response = await render(new Request(`https://preview.example/government/barangays${query}`));
    assert.equal(response.status, 404, `${query}: missing record must return 404`);
    const html = await response.text();
    checkMetadata(html, canonical);
    assert.deepEqual(attributes(html, 'meta', 'name', 'robots').map((item) => item.content), ['noindex, follow']);
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, follow', `${query}: the status page is also noindex by header`);
    assert.match(html, /Barangay not found/);
    assert.match(html, /href="\/government\/barangays"/);
    assert.doesNotMatch(html, /<h1[^>]*>\s*Barangay Ayala/);
  }
  const redirects = async (query, slug) => {
    const response = await render(new Request(`https://preview.example/government/barangays${query}`));
    assert.equal(response.status, 301, `${query}: known record must redirect permanently`);
    assert.equal(response.headers.get('location'), `/government/barangays/${slug}`, query);
  };
  await redirects('?utm_source=test&slug=baliwasan&search=other&district=2#section', 'baliwasan');
  await redirects('/?slug=ayala&slug=baliwasan', 'ayala');
  const { profiles } = JSON.parse(await readFile(new URL('./fixtures/barangay-profiles.json', import.meta.url), 'utf8'));
  for (const { slug } of profiles) {
    await redirects(`?slug=${slug}`, slug);
    if (source) continue;
    const html = await readFile(`dist/client/government/barangays/${slug}/index.html`, 'utf8');
    checkMetadata(html, `${canonical}/${slug}`);
    assert.match(html, /<h1[^>]*>\s*Barangay /);
    assert.equal(attributes(html, 'meta', 'name', 'robots').length, 0);
  }
  const response = await render(new Request('https://preview.example/government/barangays?search=ayala&utm_source=test'));
  assert.equal(response.status, 200);
  const html = await response.text();
  checkMetadata(html, canonical);
  assert.match(html, /<title>Barangay Directory \| Better Zamboanga City<\/title>/);
  assert.equal(attributes(html, 'meta', 'name', 'robots').length, 0);
  // Crawlers and visitors without JavaScript reach every profile through real anchors in the initial HTML.
  const linked = [...html.matchAll(/<a\b[^>]*?\shref="(\/government\/barangays\/[^"]*)"/g)].map(([, href]) => href);
  assert.deepEqual([...new Set(linked)].sort(), profiles.map(({ slug }) => `/government/barangays/${slug}`).sort(), 'Initial HTML links every barangay profile and no other');
  console.log(`PASS: ${source ? 'source' : 'built Worker and static pages'} metadata for the barangay directory, ${profiles.length} profile links and redirects, missing records, duplicate slug, tracking, filters, and trailing slash`);
} finally {
  globalThis.fetch = originalFetch;
  await close();
}
