// Worker entry. Pages and API files are prerendered static assets, so `wrangler.jsonc`
// runs this Worker first only for /government/barangays (`assets.run_worker_first`).
// It handles the legacy `?slug=` addresses, which a static file cannot, and passes
// everything else straight to the asset.
interface Env {
  ASSETS: { fetch(input: Request | URL): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const slug = url.searchParams.get('slug');
    if (slug === null || (request.method !== 'GET' && request.method !== 'HEAD')) return env.ASSETS.fetch(request);

    // A known profile is a prerendered asset; the pattern also keeps `slug` from escaping the path.
    if (/^[a-z0-9-]+$/.test(slug)) {
      const profile = await env.ASSETS.fetch(new URL(`/government/barangays/${slug}`, url));
      await profile.body?.cancel();
      if (profile.ok) return new Response(null, { status: 301, headers: { location: `/government/barangays/${slug}` } });
    }
    const page = await env.ASSETS.fetch(new URL('/government/barangay-not-found', url));
    const headers = new Headers(page.headers);
    headers.set('x-robots-tag', 'noindex, follow');
    return new Response(request.method === 'HEAD' ? null : page.body, { status: 404, headers });
  },
};
