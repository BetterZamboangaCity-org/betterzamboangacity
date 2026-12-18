import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

// The built Worker only imports `env` from the workerd-only `cloudflare:workers`.
// Serve a Node stand-in so tests can call the real bundle. Static assets are not
// served here; `wrangler dev` covers the real runtime.
const env = { ASSETS: { fetch: async () => new Response('Not found', { status: 404 }) } };
globalThis.__builtWorkerEnv = env;
registerHooks({
  resolve: (specifier, context, next) => specifier === 'cloudflare:workers'
    ? { url: 'data:text/javascript,export const env = globalThis.__builtWorkerEnv;', shortCircuit: true }
    : next(specifier, context),
});

export async function loadBuiltWorker() {
  const { default: worker } = await import(pathToFileURL(`${process.cwd()}/dist/server/entry.mjs`));
  const ctx = { waitUntil() {}, passThroughOnException() {} };
  return (request) => worker.fetch(request, env, ctx);
}
