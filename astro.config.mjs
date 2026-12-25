// @ts-check
import { defineConfig } from 'astro/config';

import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://www.betterzamboangacity.org',
  // Build-time pages use Node (canvas, fs); images compile with sharp at build.
  adapter: cloudflare({ prerenderEnvironment: 'node', imageService: 'compile' }),
  // No page uses sessions, so skip the adapter's default KV binding.
  session: false,
  integrations: [react()],
  devToolbar: { enabled: !process.env.TEST_SERVER },

  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      // Native canvas only runs in Node (build-time social cards); workerd cannot load it.
      exclude: ['@napi-rs/canvas'],
      // Prebundle the ClientRouter modules at startup. Vite otherwise finds them on the first page load and
      // reloads the page mid-navigation, which aborts a test's `goto`.
      include: [
        'react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'swagger-ui-dist/swagger-ui-es-bundle.js',
        'astro/virtual-modules/transitions-events.js', 'astro/virtual-modules/transitions-router.js',
        'astro/virtual-modules/transitions-swap-functions.js', 'astro/virtual-modules/transitions-types.js',
      ]
    }
  }
});
