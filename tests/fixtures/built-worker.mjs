import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

// The built Worker imports the workerd-only `cloudflare:workers` for its side effects. Stub it,
// and serve `dist/client` as the ASSETS binding with `html_handling: drop-trailing-slash`.
// `wrangler dev` covers the real runtime.
registerHooks({
  resolve: (specifier, context, next) => specifier === 'cloudflare:workers'
    ? { url: 'data:text/javascript,', shortCircuit: true }
    : next(specifier, context),
});

export const assets = (root = 'dist/client') => ({
  async fetch(input) {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    for (const file of [pathname, `${pathname}/index.html`]) {
      try {
        const body = await readFile(`${root}${file}`);
        return new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      } catch {}
    }
    return new Response('Not found', { status: 404 });
  },
});

export async function loadBuiltWorker(env = { ASSETS: assets() }) {
  const { default: worker } = await import(pathToFileURL(`${process.cwd()}/dist/server/entry.mjs`));
  return (request) => worker.fetch(request, env, { waitUntil() {}, passThroughOnException() {} });
}
