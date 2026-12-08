import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { attributes, checkMetadata } from './metadata.mjs';

const canonical = 'https://www.betterzamboangacity.org/government/barangays';
const liveFeedOrigins = ['https://api.open-meteo.com', 'https://open.er-api.com'];
const originalFetch = globalThis.fetch;
let close = async () => {};
let render;
try {
  if (process.argv.includes('--source')) {
    const { createServer } = await import('vite');
    const { getViteConfig } = await import('astro/config');
    const { experimental_AstroContainer } = await import('astro/container');
    const config = await getViteConfig({ server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, logLevel: 'error' })({ mode: 'test', command: 'serve' });
    const server = await createServer({ ...config, configFile: false });
    close = () => server.close();
    const { default: page } = await server.ssrLoadModule('/src/pages/government/barangays.astro');
    const { default: react } = await server.ssrLoadModule('@astrojs/react/server.js');
    const container = await experimental_AstroContainer.create({
      astroConfig: { site: 'https://www.betterzamboangacity.org' },
      renderers: [{ name: '@astrojs/react', ssr: react }],
    });
    container.addClientRenderer({ name: '@astrojs/react', entrypoint: '@astrojs/react/client.js' });
    render = (request) => container.renderToResponse(page, { request, partial: false });
  } else {
    const directory = '.vercel/output/functions/_render.func';
    const config = JSON.parse(await readFile(`${directory}/.vc-config.json`, 'utf8'));
    const { default: handler } = await import(pathToFileURL(`${process.cwd()}/${directory}/${config.handler}`));
    render = (request) => handler.fetch(request);
  }
  globalThis.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (liveFeedOrigins.includes(new URL(url).origin)) return new Response(null, { status: 503 });
    return originalFetch(input, init);
  };
  for (const query of ['?slug=not-a-barangay', '?slug=', '?slug=%3Cscript%3E']) {
    const response = await render(new Request(`https://preview.example/government/barangays${query}`));
    assert.equal(response.status, 404, `${query}: missing record must return 404`);
    const html = await response.text();
    checkMetadata(html, canonical);
    assert.deepEqual(attributes(html, 'meta', 'name', 'robots').map((item) => item.content), ['noindex, follow']);
    assert.match(html, /Barangay not found/);
    assert.match(html, /href="\/government\/barangays"/);
    assert.doesNotMatch(html, /<h1[^>]*>\s*Barangay Ayala/);
  }
  for (const [query, expectedSlug, name] of [
    ['?slug=ayala', 'ayala', 'Ayala'],
    ['?utm_source=test&slug=baliwasan&search=other&district=2#section', 'baliwasan', 'Baliwasan'],
    ['/?slug=ayala&slug=baliwasan', 'ayala', 'Ayala'],
  ]) {
    const response = await render(new Request(`https://preview.example/government/barangays${query}`));
    assert.equal(response.status, 200);
    const html = await response.text();
    const description = checkMetadata(html, `${canonical}?slug=${expectedSlug}`);
    assert.ok(description.includes(name));
    assert.match(html, new RegExp(`<h1[^>]*>\\s*Barangay ${name}\\s*</h1>`));
    assert.equal(attributes(html, 'meta', 'name', 'robots').length, 0);
  }
  const { profiles } = JSON.parse(await readFile(new URL('./fixtures/barangay-profiles.json', import.meta.url), 'utf8'));
  for (const { slug } of profiles) {
    const path = `/government/barangays?slug=${slug}`;
    const response = await render(new Request(`https://preview.example${path}`));
    assert.equal(response.status, 200, `${path}: profile must return 200`);
    checkMetadata(await response.text(), `${canonical}?slug=${slug}`);
  }
  const response = await render(new Request('https://preview.example/government/barangays?search=ayala&utm_source=test'));
  assert.equal(response.status, 200);
  const html = await response.text();
  checkMetadata(html, canonical);
  assert.match(html, /<title>Barangay Directory \| Better Zamboanga City<\/title>/);
  assert.equal(attributes(html, 'meta', 'name', 'robots').length, 0);
  console.log(`PASS: ${process.argv.includes('--source') ? 'source' : 'built handler'} metadata for the barangay directory, ${profiles.length} profiles, missing records, duplicate slug, tracking, filters, and trailing slash`);
} finally {
  globalThis.fetch = originalFetch;
  await close();
}
