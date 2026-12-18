// @ts-check
import { defineConfig } from 'astro/config';

import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// Astro's workerd dev renderer (server-rendered routes) emits absolute file paths in script URLs,
// while prerendered routes use root-relative ones. A page opened by client navigation then loads
// the same script twice and its handlers run twice. Dev only.
// ponytail: rewrites each HTML chunk; a path split across chunks would be missed.
/** @returns {import('vite').Plugin} */
function devRootRelativeUrls() {
  return {
    name: 'dev-root-relative-urls',
    apply: 'serve',
    configureServer(server) {
      const root = server.config.root.replaceAll('\\', '/');
      server.middlewares.use((_req, res, next) => {
        for (const method of /** @type {const} */ (['write', 'end'])) {
          const original = /** @type {Function} */ (res[method]).bind(res);
          /** @type {any} */ (res)[method] = (/** @type {any} */ chunk, /** @type {any[]} */ ...rest) => {
            const html = String(res.getHeader('content-type')).includes('text/html');
            if (html && typeof chunk === 'string') chunk = chunk.replaceAll(`"${root}/`, '"/');
            else if (html && chunk instanceof Uint8Array) chunk = Buffer.from(Buffer.from(chunk).toString().replaceAll(`"${root}/`, '"/'));
            return original(chunk, ...rest);
          };
        }
        next();
      });
    },
  };
}

// https://astro.build/config
export default defineConfig({
  site: 'https://www.betterzamboangacity.org',
  // Build-time pages use Node (canvas, fs); images compile with sharp at build.
  adapter: cloudflare({ prerenderEnvironment: 'node', imageService: 'compile' }),
  // No page uses sessions, so skip the adapter's default KV binding.
  session: false,
  integrations: [react()],

  vite: {
    plugins: [tailwindcss(), devRootRelativeUrls()],
    optimizeDeps: {
      // Native canvas only runs in Node (build-time social cards); workerd cannot load it.
      exclude: ['@napi-rs/canvas'],
      include: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'swagger-ui-dist/swagger-ui-es-bundle.js']
    }
  }
});
