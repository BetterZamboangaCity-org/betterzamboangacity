// The adapter bundles `main` from wrangler.jsonc (src/worker.ts) and writes the deploy config only when
// the project has an on-demand route; a fully static build emits an assets-only config with no Worker.
// This route keeps that Worker in the build. It is unreachable in production: a missing asset serves
// 404.html and `run_worker_first` lists only /government/barangays. Remove it with src/worker.ts.
export const prerender = false;
export const GET = () => new Response(null, { status: 404 });
