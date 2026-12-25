const networkFetch = globalThis.fetch;
const feedOrigins = new Set(['https://api.open-meteo.com', 'https://open.er-api.com']);

// Browser interception cannot reach requests made by the Astro server.
globalThis.fetch = async (input, options) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (feedOrigins.has(url.origin)) return new Response(null, { status: 503 });
  return networkFetch(input, options);
};
// astro.config.mjs drops the dev toolbar: it imports modules on every page load, and WebKit reports the ones a later navigation cancels.
process.env.TEST_SERVER = '1';
