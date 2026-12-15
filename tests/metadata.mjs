import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { getTransformedRoutes, mergeRoutes } from '@vercel/routing-utils';

const origin = 'https://www.betterzamboangacity.org';
const output = '.vercel/output/static';
const decode = (value) => value.replaceAll('&amp;', '&').replaceAll('&#39;', "'").replaceAll('&quot;', '"');
export function attributes(html, tag, key, value) {
  return [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>`, 'g'))]
    .map(([element]) => Object.fromEntries([...element.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, name, content]) => [name, decode(content)])))
    .filter((attrs) => attrs[key] === value);
}

const socialPath = route => '/social' + (route === '/' ? '/home' : route) + '.png';

export function checkMetadata(html, canonical) {
  assert.deepEqual(attributes(html, 'link', 'rel', 'canonical').map((item) => item.href), [canonical]);
  assert.deepEqual(attributes(html, 'meta', 'property', 'og:url').map((item) => item.content), [canonical]);
  const image = origin + socialPath(new URL(canonical).pathname);
  const values = key => attributes(html, 'meta', key.startsWith('og:') ? 'property' : 'name', key).map(item => item.content);
  assert.deepEqual(values('og:image'), [image]);
  assert.deepEqual(values('twitter:image'), [image]);
  assert.deepEqual(values('og:image:type'), ['image/png']);
  assert.deepEqual(values('og:image:width'), ['1200']);
  assert.deepEqual(values('og:image:height'), ['630']);
  const alt = values('og:image:alt');
  assert.equal(alt.length, 1);
  assert.ok(alt[0].trim().length > 10);
  assert.deepEqual(values('twitter:image:alt'), alt);
  // The site map deliberately has no custom card. Its preview follows the page metadata.
  if (canonical === origin + '/site-map') {
    const title = values('og:title')[0].replace(/\s*\| Better Zamboanga City$/, '');
    assert.equal(alt[0], `${title} — ${values('og:description')[0]}`);
  }
  assert.deepEqual(values('twitter:card'), ['summary_large_image']);
  assert.equal(values('og:title').length, 1);
  assert.ok(values('og:title')[0].trim());
  assert.deepEqual(values('twitter:title'), values('og:title'));
  assert.deepEqual(values('twitter:description'), values('og:description'));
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
  // Visitors can reach both notices from any shared footer and from the site map.
  const home = await readFile(path.join(output, 'index.html'), 'utf8');
  const siteMap = await readFile(path.join(output, 'site-map/index.html'), 'utf8');
  for (const route of ['/privacy', '/terms']) {
    assert.ok(routes.includes(route), route);
    assert.equal(attributes(home.match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)[0], 'a', 'href', route).length, 1, route);
    assert.equal(attributes(siteMap.match(/<main\b[^>]*>[\s\S]*?<\/main>/)[0], 'a', 'href', route).length, 1, route);
  }
  for (const page of ['privacy', 'terms', 'about']) {
    const html = await readFile(path.join(output, page, 'index.html'), 'utf8');
    assert.ok(html.includes('BetterZamboangaCity.org Team'), page + ' identifies the portal operator');
  }
  const privacy = await readFile(path.join(output, 'privacy/index.html'), 'utf8');
  assert.ok(attributes(privacy, 'a', 'href', 'mailto:betterzamboangacity@gmail.com').length, 'Private contact for personal requests');

  const house = '/zamboanga-city/house-of-representatives';
  assert.ok(routes.includes(house), 'The House redirect target must have a static page');
  // Astro emits framework routes. Vercel adds the project rules during deployment.
  const project = JSON.parse(await readFile('vercel.json', 'utf8'));
  const framework = JSON.parse(await readFile('.vercel/output/config.json', 'utf8'));
  const { routes: userRoutes, error } = getTransformedRoutes(project);
  assert.ifError(error);
  function checkRedirect(routing) {
    const filesystem = routing.findIndex(route => route.handle === 'filesystem');
    assert.ok(filesystem > 0);
    const redirects = routing.slice(0, filesystem).filter(route => route.headers?.Location);
    assert.equal(redirects.length, 1);
    const [redirect] = redirects;
    assert.equal(redirect.status, 308);
    // Exact equality excludes the www host and every preview deployment.
    assert.deepEqual(redirect.has, [{ type: 'host', value: { eq: 'betterzamboangacity.vercel.app' } }]);
    const pattern = new RegExp(redirect.src);
    for (const pathname of [...routes, house + '/', '/services', '/government/barangays',
      '/api/v1/metadata.json', '/images/ZC.svg', '/a%20b/c/', '/sitemap.xml']) {
      assert.equal(pathname.replace(pattern, redirect.headers.Location), origin + pathname, pathname);
    }
  }
  // Vercel CLI builds already include project rules. Plain Astro builds do not.
  if (process.env.VERCEL_BUILD_OUTPUT === '1') {
    checkRedirect(framework.routes);
  } else {
    checkRedirect(mergeRoutes({
      userRoutes,
      builds: [{ use: '@astrojs/vercel', entrypoint: 'package.json', routes: framework.routes }],
    }));
  }

  assert.ok(routes.includes('/'));
  assert.ok(!routes.includes('/services'), 'The service directory renders on request');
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
  for (const { slug, name, district, population, populationYear } of publicBarangays) {
    const html = await readFile(path.join(output, 'government/barangays', slug, 'index.html'), 'utf8');
    const [alt] = attributes(html, 'meta', 'property', 'og:image:alt');
    assert.ok(alt.content.includes(name) && alt.content.includes(`District ${district}`), slug);
    if (population && populationYear) {
      assert.ok(alt.content.includes(String(populationYear)) && alt.content.includes(population), slug);
    }
  }
  const profileRoutes = profileSlugs.map((slug) => `/government/barangays/${slug}`);
  for (const route of profileRoutes) {
    assert.equal(routes.filter((item) => item === route).length, 1, `${route} has one static page`);
    assert.equal(locations.filter((url) => url === origin + route).length, 1, `${route} has one sitemap entry`);
  }
  assert.ok(locations.every((url) => !url.includes('slug=')), 'No sitemap URL uses a slug query');
  const sitemapRoutes = [...routes, '/government/barangays', '/services'];
  for (const route of [...sitemapRoutes, '/404']) {
    const file = route === '/404' ? '/images/og-image.png' : socialPath(route);
    const image = await readFile(path.join(output, file));
    assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', file);
    assert.equal(image.readUInt32BE(16), 1200, file);
    assert.equal(image.readUInt32BE(20), 630, file);
  }
  assert.deepEqual(locations.sort(), sitemapRoutes.map((route) => origin + route).sort());
  assert.equal(new Set(locations).size, locations.length);
  const robots = await readFile(path.join(output, 'robots.txt'), 'utf8');
  assert.match(robots, /^User-agent: \*/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.ok(robots.includes(`Sitemap: ${origin}/sitemap.xml`));
  console.log(`PASS: metadata on ${routes.length} static pages, PNG dimensions, sitemap, and robots`);
}
