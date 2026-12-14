import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const origin = 'https://www.betterzamboangacity.org';
const output = '.vercel/output/static';
const decode = (value) => value.replaceAll('&amp;', '&').replaceAll('&#39;', "'").replaceAll('&quot;', '"');
export function attributes(html, tag, key, value) {
  return [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>`, 'g'))]
    .map(([element]) => Object.fromEntries([...element.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name, content]) => [name, decode(content)])))
    .filter((attrs) => attrs[key] === value);
}

export function checkMetadata(html, canonical) {
  assert.deepEqual(attributes(html, 'link', 'rel', 'canonical').map((item) => item.href), [canonical]);
  assert.deepEqual(attributes(html, 'meta', 'property', 'og:url').map((item) => item.content), [canonical]);
  assert.deepEqual(attributes(html, 'meta', 'property', 'og:image').map((item) => item.content), [`${origin}/images/og-image.png`]);
  assert.deepEqual(attributes(html, 'meta', 'name', 'twitter:image').map((item) => item.content), [`${origin}/images/og-image.png`]);
  const descriptions = attributes(html, 'meta', 'name', 'description');
  assert.equal(descriptions.length, 1);
  assert.ok(descriptions[0].content.length > 30);
  assert.deepEqual(attributes(html, 'meta', 'property', 'og:description').map((item) => item.content), [descriptions[0].content]);
  return descriptions[0].content;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const routes = [];
  const descriptions = new Set();
  for (const file of await readdir(output, { recursive: true })) {
    if (!file.endsWith('.html') || file === 'ordinances/index.html' || /^(404|500)\.html$/.test(file)) continue;
    const route = `/${file.replace(/(?:^|\/)index\.html$/, '').replace(/\.html$/, '').replace(/\/$/, '')}`;
    const description = checkMetadata(await readFile(path.join(output, file), 'utf8'), origin + route);
    assert.ok(!descriptions.has(description), `Repeated description on ${route}`);
    descriptions.add(description);
    routes.push(route);
  }
  const house = '/zamboanga-city/house-of-representatives';
  assert.ok(routes.includes(house), 'The House redirect target must have a static page');
  const config = JSON.parse(await readFile('.vercel/output/config.json', 'utf8'));
  assert.equal(config.version, 3);
  const filesystem = config.routes.findIndex((route) => route.handle === 'filesystem');
  assert.ok(filesystem >= 0);
  const redirects = config.routes.slice(0, filesystem).filter((route) => route.headers?.Location);
  const duplicate = 'betterzamboangacity.vercel.app';
  const matches = (host, pathname) => redirects.filter(({ src, has }) =>
    new RegExp(src).test(pathname) && (!has || has.every((condition) =>
      condition.type === 'host' && condition.value.eq === host)));
  for (const pathname of [house, house + '/']) {
    const hits = matches(duplicate, pathname);
    assert.equal(hits.length, 1, pathname);
    assert.equal(hits[0].status, 308);
    assert.equal(hits[0].headers.Location, origin + house);
    for (const host of [new URL(origin).host, 'betterzamboangacity.org', 'preview.vercel.app', duplicate + '.example']) {
      assert.equal(matches(host, pathname).length, 0, host);
    }
  }
  for (const pathname of ['/', '/services', '/zamboanga-city/flood-control', house + '/child', house + '-old']) {
    assert.equal(matches(duplicate, pathname).length, 0, pathname);
  }

  assert.ok(routes.includes('/'));
  assert.ok(!routes.includes('/services'), 'The service directory renders on request');
  const image = await readFile(path.join(output, 'images/og-image.png'));
  assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(image.readUInt32BE(16), 1200);
  assert.equal(image.readUInt32BE(20), 630);
  for (const asset of ['images/ZC.svg', 'images/og-image.png']) {
    assert.ok((await stat(path.join(output, asset))).size > 0);
  }

  const sitemap = await readFile(path.join(output, 'sitemap.xml'), 'utf8');
  const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => decode(url));
  const { profiles } = JSON.parse(await readFile(new URL('./fixtures/barangay-profiles.json', import.meta.url), 'utf8'));
  const profileSlugs = profiles.map(({ slug }) => slug).sort();
  const publicBarangays = JSON.parse(await readFile(path.join(output, 'api/v1/barangays.json'), 'utf8'));
  assert.equal(profileSlugs.length, 98);
  assert.deepEqual(publicBarangays.map(({ slug }) => slug).sort(), profileSlugs);
  const profileRoutes = profileSlugs.map((slug) => `/government/barangays/${slug}`);
  for (const route of profileRoutes) {
    assert.equal(routes.filter((item) => item === route).length, 1, `${route} has one static page`);
    assert.equal(locations.filter((url) => url === origin + route).length, 1, `${route} has one sitemap entry`);
  }
  assert.ok(locations.every((url) => !url.includes('slug=')), 'No sitemap URL uses a slug query');
  const sitemapRoutes = [...routes, '/government/barangays', '/services'];
  assert.deepEqual(locations.sort(), sitemapRoutes.map((route) => origin + route).sort());
  assert.equal(new Set(locations).size, locations.length);
  const robots = await readFile(path.join(output, 'robots.txt'), 'utf8');
  assert.match(robots, /^User-agent: \*/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.ok(robots.includes(`Sitemap: ${origin}/sitemap.xml`));
  console.log(`PASS: metadata on ${routes.length} static pages, PNG dimensions, sitemap, and robots`);
}
