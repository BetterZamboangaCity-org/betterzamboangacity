# Better Zamboanga City

Better Zamboanga City is an independent, volunteer-maintained civic-information portal under the [BetterGov.ph](https://bettergov.ph/) initiative. It aims to make verified public information, local records, and civic data across Zamboanga City accessible, searchable, and easy to understand.

> **Better Zamboanga City is not an official government website.** It is not owned, operated, endorsed, or approved by the City Government of Zamboanga or any public agency. Always verify time-sensitive transactions and legal matters directly with the responsible city department.

---

## 🚦 Project Status

**Work in Progress / Active Development.** 

The application architecture and static content pipeline are actively being constructed. Public records covering city identity, barangay rosters, public utilities, emergency hotlines, and local ordinances are staged and validated against our verification guidelines prior to live indexing.

### Roadmap & Next Steps

1. Configure the core Astro content collections schema for city documents and datasets.
2. Index verified Zamboanga City public directories and emergency hotlines.
3. Integrate interactive client islands for filtering services and barangay records.
4. Finalize automated accessibility (a11y), link integrity, and responsive layout audits.
5. Deploy preview builds and prepare for official directory verification.

---

## 🛠️ Technical Foundation

The project is built on **Astro** for structured content delivery and React for interactive components.

* **Framework:** [Astro](https://astro.build/) (Static Site Generation / Islands Architecture)
* **Content:** Repository JSON/CSV files; see [project context](CONTEXT.md).
* **Styling:** Tailwind CSS
* **Deployment:** [Cloudflare Workers](#deployment) (prerendered static assets plus a small Worker for legacy barangay `?slug=` addresses)

## Deployment

The site runs as one Cloudflare Worker named `betterzamboangacity`. [wrangler.jsonc](wrangler.jsonc) sets the name, the `ASSETS` binding for `dist/client`, and `keep_vars` so a deploy keeps variables set in the dashboard. Every page, including `/services` and `/government/barangays`, is prerendered, and `/api/v1/*` files are static assets. [src/worker.ts](src/worker.ts) is the only Worker code. `assets.run_worker_first` runs it first for `/government/barangays` alone. It answers an old `?slug=<slug>` address with a 301 to `/government/barangays/<slug>`, or a 404 with `noindex` (the prerendered `/government/barangay-not-found` page) for an unknown slug. Every other request, including that path without `slug`, goes straight to the asset. `not_found_handling: "404-page"` serves `404.html` for missing paths without a Worker run. The `/services` URL filters (`search`, `q`, `category`) apply in the browser after the island hydrates. `public/_headers` adds the API's CORS and revalidation headers. The adapter appends immutable caching for `/_astro/*`. `html_handling: drop-trailing-slash` serves `/privacy` directly, which matches the canonical URLs.

**Free plan.** Static asset requests use no Worker CPU and are free and unlimited. Only `/government/barangays` invokes the Worker (it reads the query string and forwards the request, which takes negligible CPU), so only those requests count against the 100,000 Worker requests per day and the 10 ms CPU limit. Prerendered HTML is served with `Cache-Control: public, max-age=0, must-revalidate` and an `ETag`, so browsers revalidate and a new deployment shows at once (unchanged files return 304). `src/pages/worker-build-anchor.ts` is an unreachable on-demand route. The adapter builds `src/worker.ts` and writes the deploy configuration only when one exists; a fully static build emits an assets-only configuration without a Worker. Remove the route together with the Worker if legacy slugs stop mattering.

Connect the repository in the Cloudflare dashboard (Workers & Pages → Workers Builds). Use `master` as the production branch, `npm run build` as the build command and `npx wrangler deploy` as the deploy command. Set the `NODE_VERSION` build variable to `22.23.4` to match `engines`. Non-production branches use `npx wrangler preview`, which needs the `previews` block in `wrangler.jsonc` (`versions upload --preview-alias` would not get a URL while `workers_dev` is `false`). This site has no preview-specific behavior.

`PUBLIC_CARTO_API_KEY` is optional and nothing reads it today. If a feature starts using it, it is inlined into the browser bundle at build time, so add it as a Workers Builds **build variable** (a Worker runtime variable does not reach the build). Never commit it.

**Before cutover, decide the duplicate hosts.** Issue #59 recorded Google picking a duplicate host as canonical. `workers_dev` is `false` in `wrangler.jsonc`, so the production Worker has no `*.workers.dev` copy (branch previews use `previews`). The old `betterzamboangacity.vercel.app` host stops redirecting once its Vercel project is gone. Attach `www.betterzamboangacity.org` as a Workers custom domain only when the DNS move is authorized. `/privacy/` redirects (307) to `/privacy`; canonical URLs have no trailing slash.

Local checks of the built Worker:

```sh
npm run build
npx wrangler deploy --dry-run
npx wrangler dev   # serves the build at http://localhost:8787
```

With `wrangler dev`, `/government/barangays?slug=ayala` returns 301, `?slug=nope` returns 404 with `x-robots-tag: noindex, follow`, and `/services` returns the static HTML with the revalidation headers above. `astro dev` has no Worker, so it does not handle `?slug=`.

Cloudflare Web Analytics replaces Vercel Analytics. It is enabled with automatic setup on the `betterzamboangacity.org` zone, so Cloudflare injects the beacon into HTML responses for `www` (no code or script tag). View it under Analytics & Logs > Web Analytics. Local Worker state and `.dev.vars*` files are Git-ignored.

## Development and verification

Run commands from the repository root. Read [AGENTS.md](AGENTS.md) and [CONTEXT.md](CONTEXT.md) first.

### Setup

Use Node >=22.23.4 and npm >=9.6.5. The lockfile is the dependency source for a clean install.

```sh
git clone https://github.com/BetterZamboangaCity-org/betterzamboangacity.git
cd betterzamboangacity
npm ci
```

For an existing checkout, inspect its status and use its root directory. Skip the clone steps.

Database credentials are not required. Server and build readers import repository JSON. The ordinance and emergency islands read the generated `/api/v1/ordinances/{regulatory,revenue,appropriation}.json` (with `/api/v1/ordinances.json` retained for v1 compatibility) and `/api/v1/emergency-facilities.json` assets. See [project context](CONTEXT.md) for data boundaries.

[.env.example](.env.example) lists the optional public Carto setting. Preserve existing local environment files and keep credentials out of Git. Public configuration is browser-visible.

### Background server

Use the installed Astro CLI through npm. Preserve background mode (`astro dev --background`).

```sh
npm run astro -- dev status
npm run astro -- dev --background --host 127.0.0.1
npm run astro -- dev logs
npm run astro -- dev status
```

The default URL is `http://127.0.0.1:4321`. Read the reported URL. If a server is already running, verify its checkout and configuration before reuse. Coordinate with its owner before stopping it. After your work, stop the server you started and check cleanup:

```sh
npm run astro -- dev stop
npm run astro -- dev status
```

Run browser suites sequentially against the server you own. Their JSON fixtures run in the browser; they need no database or extra fixture server. Keep the Astro server lock and coordinate shared ports.

### Automated checks and E2E

Run type diagnostics and the fixed source-data parity checks with:

```sh
npm run check
```

Run the existing browser and API suites in sequence against the built site. Stop any dev server on the same port first, and rebuild after each source change:

```sh
npm run build
npm run astro -- preview --background --host 127.0.0.1
TEST_BASE_URL=http://127.0.0.1:4321 npm run test:e2e
npm run astro -- preview stop
```

The suites also run against the dev server while you edit. The command covers navigation, service search, ordinance filters and states, all barangay profiles, dialogs, emergency behavior, JSON assets and native CORS. `swagger.mjs` covers the API explorer. It stops at the first failure. It does not start or stop the app; use the background server commands above. Most scripts use `BASE_URL`; the accessibility and emergency suites retain their documented per-suite URL overrides below.

Set test URLs only for the test command. Leave `BASE_URL` unset when building or starting Astro; Astro also uses that name for its asset base.

The default browser is Playwright's headless Chromium shell, as in CI. It uses less CPU and memory than full Chrome. For the controlled network cases used in CI:

```sh
npx playwright install --only-shell chromium
TEST_BASE_URL=http://127.0.0.1:4321 EMERGENCY_TEST_SKIP_CDN=1 npm run test:e2e
```

[Checks and E2E](.github/workflows/e2e.yml) runs for pull requests and `master` pushes. A pull request that changes only Markdown that no test reads (`docs/`, `AGENTS.md`, `CONTEXT.md` and similar, not this file) skips the jobs below; a `master` push skips only the three browser jobs, and only when its files match a pull request that already passed them. One job runs the pinned checker tools, build/output checks and contrast. Three more run `test:e2e` (Chromium) and `test:browsers` (Firefox, WebKit), one job per engine. Every job uses Node 22.23.4, a clean lockfile install, its own build and its own local server, and runs its suites one at a time. The required `Chromium` check passes only when every job passes. CI retains logs/screenshots under `test-results/`, and stops each server after test failure or success. The pinned Playwright container includes the browser engines and system packages.

CI runs the browser suites against the built site with `astro preview`. The dev server compiles modules on request and sends each page unbundled, which costs more CPU in both the server and the browser. Separate tests inspect the built static assets and request handler. Production acceptance remains [#18](https://github.com/BetterZamboangaCity-org/betterzamboangacity/issues/18). See the [dependency audit](docs/dependency-audit-2026-11-30.md) and [civic-data reconciliation](docs/data/reconciliation-2026-11-30.md) for source boundaries and remaining gaps.

The full 21-suite Chromium command also checks official portraits, the shared page header on every route, House enactment, reconciled barangay fields, all 34 exported flood offices/districts, service source contacts and ordinance coverage. Run navigation, service and keyboard/dialog journeys in the other browser engines. The 11-suite command below also checks official portraits, flood inspection and counts, mobile/desktop revenue filters and paging, hotline copying after repeated Astro client navigation, and flood map disposal, bounded library failure and keyboard sorting:

```sh
npx playwright install --no-shell firefox webkit
BROWSER_ENGINE=firefox BASE_URL=http://127.0.0.1:4321 TEST_BASE_URL=http://127.0.0.1:4321 SCREENSHOT_DIR=.agents/handoffs/local-check/firefox/navigation TEST_EVIDENCE_DIR=.agents/handoffs/local-check/firefox/dialogs npm run test:browsers
BROWSER_ENGINE=webkit BASE_URL=http://127.0.0.1:4321 TEST_BASE_URL=http://127.0.0.1:4321 SCREENSHOT_DIR=.agents/handoffs/local-check/webkit/navigation TEST_EVIDENCE_DIR=.agents/handoffs/local-check/webkit/dialogs npm run test:browsers
npm run test:contrast
```

`BROWSER_ENGINE` selects an actual engine; browser channel variables apply only to Chromium. Evidence directories must differ between engines. CI runs the engines in separate jobs. The contrast command uses axe's `color-contrast` rule on home, service, ordinance, emergency and brand-guideline pages at 375/1280 pixels, including individual service pages and ordinance dialogs and a selected revenue subject with its inactive Overall count. Flood pages and inspection dialogs are also checked at both widths, for 22 states, including the emergency911 service page. It saves JSON, screenshots and incomplete cases under `test-results/contrast`. External browser media are blocked for these deterministic checks. They do not verify external map/provider integration or full WCAG conformance.

On macOS, Firefox can fail with “Could not find profile folder” when its shared app-data directory is protected. [Upstream report](https://github.com/microsoft/playwright/issues/42768). A task-specific `CFFIXED_USER_HOME` can isolate its app data without accessing your personal Firefox profile. This local workaround is not needed by the Ubuntu CI job.

### Choose checks

| Changed area | Checks and evidence |
| --- | --- |
| Documentation | Check every command, relative link, and path against source and CLI help. Walk through discovery, check selection, server cleanup, and the handoff path. |
| Shared layout, navigation, search | Build, relevant metadata tests, `navigation.mjs`, and `service-intent.mjs`. Capture desktop/mobile and keyboard behavior. |
| Dialogs or focus behavior | `accessibility.mjs` with its local fixture configuration. |
| Emergency directory or map | `emergency-directory.mjs` with its own fixture configuration. |
| Flood records or map | `flood-records.mjs` checks CSV/table/dialog identity and rapid popup actions with a controlled Leaflet interface. Use `FLOOD_TEST_LIVE_MAP=1 node tests/flood-records.mjs` for the separate online library/marker check. |
| Public API structure, reference or explorer | Update `src/lib/api-contract.ts`. Build, run `api-reference.mjs`, then `swagger.mjs` against a running app. |
| Metadata or barangay routing | Build and both metadata tests. The barangay test also has a source mode. |
| Civic data | Run `civic-data.mjs`, `data-assets.mjs`, `data-migration.mjs`, and `barangay-data.mjs`. Compare records and provenance; fixtures and parity do not verify real civic facts. |

#### Build and metadata

```sh
npm run build
node tests/data-assets.mjs --built
node tests/metadata.mjs
node tests/barangay-metadata.mjs
node tests/service-coverage.mjs
node tests/api-reference.mjs
```

The build writes 1200 × 630 Open Graph and Twitter images to `dist/client/social/`. Standalone `.astro` pages that use `Layout` get a preview from the page title and description. The build uses the same page list as the sitemap and shortens long preview text. Use `src/lib/social-cards.ts` for optional custom labels. Service and barangay pages use their public records. New dynamic route families need their own record list for the sitemap and previews. Check the generated PNGs after changing the logo, type or labels. The build fails if a label cannot fit.

The metadata tests inspect `dist/client` and call the built Worker (`dist/server/entry.mjs`) in Node through `tests/fixtures/built-worker.mjs`, which stands in for the workerd-only `cloudflare:workers` module and serves `dist/client` as the `ASSETS` binding. Build the candidate first. For a source-only barangay routing check without a listening HTTP server:

```sh
node tests/barangay-metadata.mjs --source
```

`npm run check` uses the checker and TypeScript versions pinned in the lockfile, then checks retained capture integrity and source-backed flood corrections. The workflow also runs the build and built-output commands above. The obsolete `filter-officials` command was removed because its script was absent.

#### Navigation and service intent

These suites need a running app. They default to Playwright's headless Chromium shell. `BROWSER_CHANNEL` selects another installed channel, such as `chrome`. Set `BASE_URL` to the actual server URL if it differs from the default.

```sh
BASE_URL=http://127.0.0.1:4321 SCREENSHOT_DIR=.agents/handoffs/local-check/ui node tests/navigation.mjs
BASE_URL=http://127.0.0.1:4321 SCREENSHOT_DIR=.agents/handoffs/local-check/ui node tests/service-intent.mjs
```

#### Snapshot checks

Without a running server, check every ordinance against the fixed pre-migration record hashes, all migrated local datasets, and unchanged source files:

```sh
node tests/civic-data.mjs
```

With the background server running, check the four public JSON endpoints, directory/filter/error behavior, and all 98 barangay profiles:

```sh
node tests/data-assets.mjs
node tests/api-cors.mjs
node tests/data-migration.mjs
node tests/barangay-data.mjs
```

These use `BASE_URL` when the local server URL differs from `http://127.0.0.1:4321`. Browser checks use Playwright's headless Chromium shell; `BROWSER_CHANNEL` can select another installed channel. The CORS test serves a small consumer page on a temporary local port and closes it after checking the real API. Astro blocks cross-site subresources during development; this test uses the same hostname with a different port to test cross-origin reads without disabling that protection. `TEST_EVIDENCE_DIR` controls the migration suite's screenshots. Record parity preserves known source conflicts and pending states; source reconciliation stays in #16.

### Accessibility fixtures

Run against the same background server. The suite replaces only `/api/v1/ordinances/regulatory.json` in its browser. Components, keyboard behavior and Astro navigation remain real. External browser requests are blocked.

```sh
TEST_BASE_URL=http://127.0.0.1:4321 TEST_EVIDENCE_DIR=.agents/handoffs/local-check/accessibility node tests/accessibility.mjs
```

The test defaults to Playwright's headless Chromium shell; `PLAYWRIGHT_CHANNEL` selects another installed channel. No fixture API, database variables or additional port is required.

### Emergency directory fixtures

The suite replaces only `/api/v1/emergency-facilities.json` in its browser. It retains hostile values, delayed/aborted reads, uncancellable stale responses, navigation cleanup, geolocation and map-failure cases.

```sh
EMERGENCY_TEST_URL=http://127.0.0.1:4321 EMERGENCY_TEST_OUTPUT=.agents/handoffs/local-check/emergency node tests/emergency-directory.mjs
```

It uses Playwright's headless Chromium shell by default; `BROWSER_CHANNEL=chrome` selects installed Google Chrome. The real-library case needs the Leaflet CDN; other cases use a controlled map stub. `EMERGENCY_TEST_SKIP_CDN=1` explicitly logs a skip for only the live CDN case. CI uses that mode and still runs the controlled map, hostile-input, cleanup and failure cases. Unset the flag for the online integration check. Inspect output images and report actual network coverage. Fixture results establish interaction behavior only.

### Data provenance and versions

`src/data/ordinances.json` preserves the captured public records and category relationships. Its adjacent `ordinances.manifest.json` records the upstream source, UTC capture interval, page counts, status counts, checksum and public-read scope. `repository.manifest.json` identifies the pinned repository baselines for barangays and emergency facilities. Existing city/roster/population files retain their paths. A frozen capture is not an administrative backup or agency verification.

The public, read-only API is generated at build time. The [API reference](https://www.betterzamboangacity.org/open-data/api) lets you run each route in a browser and inspect fields, sources and reuse limits. The [OpenAPI 3.1 document](https://www.betterzamboangacity.org/openapi.json) describes the same routes for tools.

`src/lib/api-contract.ts` holds the field types, meanings, sources and reuse notes that the reference and `/openapi.json` share. Change it when a response structure changes. `tests/api-reference.mjs` validates the OpenAPI document, its examples and every built response against it.

| URL | Response |
| --- | --- |
| `/api/v1/ordinances.json` | v1 compatibility alias returning all 862 normalized regulatory ordinance records, as an array. |
| `/api/v1/ordinances/regulatory.json` | All 862 normalized regulatory ordinance records from Ley de Zamboanga, as an array. |
| `/api/v1/ordinances/revenue.json` | All 272 city revenue ordinance records with ELI5 summaries and official PDF links, as an array. |
| `/api/v1/ordinances/appropriation.json` | All 70 city appropriation ordinance records with ELI5 summaries and official PDF links, as an array. |
| `/api/v1/officials.json` | All 118 city election results in snapshot order, with an absolute HTTPS `photoUrl` or `null`. |
| `/api/v1/barangays.json` | All 98 existing public barangay records, as an array. |
| `/api/v1/emergency-facilities.json` | All 22 emergency facilities, as an array. An empty `phone` string means unavailable. Omit call and copy actions for that record. |
| `/api/v1/minimum-wage.json` | Region IX private-sector and domestic worker minimum wage records, as an array. |
| `/api/v1/schools/basic-education.json` | DepEd-listed basic education school records, as an array. |
| `/api/v1/schools/higher-education.json` | CHED-listed higher education institution records, as an array. |
| `/api/v1/metadata.json` | API version, dataset URLs, record counts, capture dates, source details and revisions. |

```sh
curl http://127.0.0.1:4321/api/v1/metadata.json
curl http://127.0.0.1:4321/api/v1/officials.json
curl http://127.0.0.1:4321/api/v1/ordinances.json
curl http://127.0.0.1:4321/api/v1/ordinances/regulatory.json
curl http://127.0.0.1:4321/api/v1/ordinances/revenue.json
curl http://127.0.0.1:4321/api/v1/ordinances/appropriation.json
```

`v1` identifies the API structure. Correcting or adding records keeps `v1`; an incompatible response structure requires a new major API version. Each dataset's `revision` is `sha256:<digest>` of the exact UTF-8 JSON response body. `sourceRevision` identifies the raw source file instead. The two digests can differ because the ordinance response retains the existing normalization and deterministic ordering. Capture dates identify the source capture, not a new agency verification.

The [OpenHalalan Project by Robert R. Leung](https://robertrleung.github.io/OpenHalalan) is credited for the [election snapshot](src/content/city-officials/zamboanga_city_officials.json). It covers 2001, 2004, 2007, 2016, 2019, 2022 and 2025. These results do not establish current tenure. Under `datasets.officials`, `capturedAt` is the repository commit time for `bf9dcad35522fb1766e929407bd90ffe42abeaf9`. The upstream capture date is unknown. `sourceRevision` hashes the election file and `portraits.revision` hashes the separate [portrait map](src/content/city-officials/portraits.json).

The directory and API match portraits by election year, office and full name. All 18 records from 2025 have portraits. The 100 earlier records have a `null` `photoUrl`. The [portrait sources and reuse terms](src/content/city-officials/portraits.md) credit the House of Representatives of the Philippines (2023) for Olaso and the Zamboanga City Council gallery for Climaco and the 16 councilors.

Keep canonical source filenames stable in `src/data/`. Git keeps their history; do not add dated copies or edit revision strings by hand. A reviewed data change followed by a new build/deployment generates the current revisions. These stable URLs use browser revalidation (`public, max-age=0, must-revalidate`), not long immutable caching. The responses allow public cross-origin reads without credentials. `public/_headers` applies the same headers when Workers static assets serve the generated files. Verify deployed headers separately from local HTTP checks. This API has no writes, authentication, pagination or runtime database.

For a deliberate data update:

1. Confirm source completeness, redistribution permission and attribution before publishing a new export. Keep credentials out of records and logs.
2. Capture all pages with a stable unique key. Check exact totals and duplicate IDs. Compare two full reads for drift; retain raw fields and nulls. Replace files only after the full capture validates.
3. Compare the old and new records, relationships and status counts. Review civic corrections under #16. Record actual source/verification dates separately from capture dates.
4. Update manifests and fixed test expectations only for reviewed changes. `tests/fixtures/data-parity.json` and `barangay-profiles.json` are independent pre-migration oracles. Never generate expected records from the new production loader just to make a test pass.
5. Run snapshot, build, metadata and relevant browser checks. Review the full diff before publishing. Builds and app startup must stay independent of external database access.

The ordinance API retains legacy `categories` values for compatibility, including inferred labels on five untagged records. Actual source subjects are in `ordinance_category_links`. The public explorer uses those relationships for subject filters and subject search; it does not treat a legacy inferred category as a verified legal classification.

The browser reader accepts omitted legacy subject relationships, empty arrays, and optional null category/name values. It rejects malformed supplied relationship shapes and shows the unavailable state. A damaged payload must not silently reduce a subject view.

### Reconciled barangay data

The raw barangay capture and old migration oracles remain unchanged. The server applies `src/data/barangay-reconciliation.json`, a reviewed stable-ID crosswalk to the PSA2024 population/category and city district sources. List, profiles and API use that view. Metadata keeps the base `sourceRevision` and adds `reconciliation.revision`, source URLs and actual check date. Its exact public `revision` includes the corrected response bytes. A roster name match does not certify current tenure. Read the [source record](docs/data/reconciliation-2026-11-30.md) before changing the crosswalk or related expectations.

### UI evidence and handoff

For a visible change, inspect desktop and mobile layouts, keyboard focus, empty/error states, and Astro client navigation. Record viewport sizes, URLs, and relevant states with screenshots. Identify browser and dev-server versus built-output coverage. Keep local images and logs in `.agents/handoffs/<issue-or-task>/`; publish selected evidence only within the authorized PR scope.

Use the candidate's base/head SHA or a local changed-file manifest in the handoff. Record exact commands and results, unavailable checks, review findings, remaining risks, and server cleanup. A local pass does not establish GitHub approval, civic-data verification, deployment, or launch acceptance.

### Charter-backed service pages

`src/data/services.json` supplies static `/services/<slug>` pages through `src/lib/services.ts`. The directory receives a compact search index. Full requirements, steps, fees and source notes stay in the generated detail HTML. The source edition and exact PDF page references are visible on every page. New detail pages use the shared header/footer without the live-information bar, so building the catalog does not multiply its weather/forex server reads. Existing pages keep their current widget behavior.

The source ledger in `docs/data/service-charter-inventory-2026.json` records 241 public workflows, exclusions, references and grouping decisions across body pages 27–761. `service-topic-crosswalk-2026.json` records all 47 prior topic dispositions. These are reviews of what the dated charter says, not current agency or production acceptance. Source conflicts remain explicit on affected pages.

After a build, run `node tests/service-coverage.mjs` for exact directory/detail/sitemap parity and `node tests/metadata.mjs` for canonical and social metadata. `tests/service-pages.mjs` runs in both existing browser commands. Service-page checks replace the old category-dialog assertions; shared ordinance and bill dialog checks remain.
