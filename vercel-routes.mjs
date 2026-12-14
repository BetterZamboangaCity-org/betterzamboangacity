import { readFile, writeFile } from 'node:fs/promises';

const output = '.vercel/output/config.json';
const config = JSON.parse(await readFile(output, 'utf8'));
if (config.version !== 3 || !config.routes.some((route) => route.handle === 'filesystem')) {
  throw new Error('Expected Vercel Build Output v3 with a filesystem route');
}

// Match before Vercel serves the prerendered House page.
const house = '/zamboanga-city/house-of-representatives';
config.routes.unshift({
  src: `^${house}/?$`,
  has: [{ type: 'host', value: { eq: 'betterzamboangacity.vercel.app' } }],
  headers: { Location: `https://www.betterzamboangacity.org${house}` },
  status: 308,
});
await writeFile(output, JSON.stringify(config, null, '\t'));
