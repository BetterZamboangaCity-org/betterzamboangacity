# Project context

## Purpose and terms

Better Zamboanga City is an independent, volunteer-maintained civic-information portal. It helps residents find city services, barangay records, officials, ordinances, emergency contacts, and public project information. It is not an official government website. Preserve that distinction in copy and design.

| Term | Meaning in this repository |
| --- | --- |
| Barangay | A local administrative unit. Directory records have stable IDs and URL slugs. |
| District | City district 1 or 2 in the barangay and project datasets. |
| Ordinance | A local legislative record. Categories include Regulatory, Revenue, and Appropriation. Its type is in `src/types/ordinance.ts`. |
| House bill | A national legislative record in the representative snapshots. It is separate from a city ordinance. |
| Emergency facility | A mapped hospital, police, fire, or rescue record with coordinates and contact information. |
| Dataset | Records with a source/capture baseline. Capture integrity and civic accuracy are separate checks. |
| API version | A major response-structure version, currently `v1`. Data corrections do not change this version. |
| Data revision | SHA-256 of the exact public JSON body. It changes when those response bytes change. |

## Architecture and entry points

- [package.json](package.json) defines the runtime and scripts. Node **>=22.23.4** and npm **>=9.6.5** are required. [package-lock.json](package-lock.json) pins npm dependencies.
- [astro.config.mjs](astro.config.mjs) configures Astro, React islands, Tailwind CSS through Vite, the public site origin, and the Cloudflare Workers adapter. [wrangler.jsonc](wrangler.jsonc) names the Worker and its assets.
- `src/pages/` defines routes. Every page is prerendered, so page views use no Worker CPU. [government/barangays.astro](src/pages/government/barangays.astro) is the static directory. [src/worker.ts](src/worker.ts) runs first only for `/government/barangays`: it redirects old `?slug=` addresses (301) to the profiles at [government/barangays/[slug].astro](src/pages/government/barangays/[slug].astro) and serves [barangay-not-found.astro](src/pages/government/barangay-not-found.astro) with status 404 for unknown slugs. The [service directory](src/pages/services/index.astro) is static; its React island applies the `search`, `q` and `category` URL filters in the browser. On the Cloudflare Free plan only `/government/barangays` counts against the 100,000 Worker requests per day.
- [Layout.astro](src/layouts/Layout.astro) owns shared metadata, `ClientRouter`, header/footer, and the `main#main-content` landmark. Check both first load and client navigation when changing shared behavior.
- `src/components/` contains Astro components and React islands. [ServicesDirectory.tsx](src/components/services/ServicesDirectory.tsx) contains the service catalog and filters. [ServiceSearch.tsx](src/components/ServiceSearch.tsx) handles the shared search entry.
- [global.css](src/styles/global.css) holds shared styles. Tailwind is configured through the Vite plugin; inspect that configuration before relying on the older `tailwind.config.mjs` file.
- [disaster-interactive.ts](src/scripts/disaster-interactive.ts) owns emergency map interactions and cleanup. `.gitignore` has a broad `scripts/` rule; use `git ls-files src/scripts` to discover this tracked file.
- `public/` contains assets served by URL. `src/data/` holds the migrated civic JSON and provenance manifests. Other imported JSON/CSV sources retain their existing `src/content/` paths. There is no configured Astro content collection schema yet.

## Current data access

[src/lib/civic-data.ts](src/lib/civic-data.ts) reads JSON for build/server rendering. [src/lib/civic-data-client.ts](src/lib/civic-data-client.ts) reads only the same-origin ordinance and emergency JSON assets. Its imports are types only. Routes in `src/pages/api/v1/` explicitly prerender the three ordinance category arrays (`regulatory`, `revenue`, `appropriation`), the `/api/v1/ordinances.json` compatibility alias, barangays, city election results, emergency facilities, and a metadata document. Metadata separates the API structure version from exact-body data revisions. No database or runtime API service is needed. The public barangay API exposes the same records already serialized into the directory island; the full roster stays server-side.

| Feature | Active data path |
| --- | --- |
| Barangays | `src/data/barangays.json` retains the raw capture. `src/data/barangay-reconciliation.json` supplies reviewed 2024 population/category, PSGC links, source names and city districts through the server reader. List, profiles and `/api/v1/barangays.json` use the same corrected view. Profiles join the retained server-side roster by source name; missing and unverified roster states remain explicit. |
| Ordinances | `src/data/ordinances.json` preserves all 862 captured Ley de Zamboanga regulatory records; the server retains legacy normalization and serves both `/api/v1/ordinances/regulatory.json` and the `/api/v1/ordinances.json` v1 compatibility alias. `src/data/revenue-ordinances.json` (272 records from `zamboangacity.gov.ph/revenue/`) feeds `/api/v1/ordinances/revenue.json`, and `src/data/appropriation-ordinances.json` (70 records from `zamboangacity.gov.ph/appropriation/`) feeds `/api/v1/ordinances/appropriation.json`. |
| City officials | `src/content/city-officials/zamboanga_city_officials.json`, shared by the directory and `/api/v1/officials.json`. Both match `portraits.json` by election year, office and full name. The API preserves source order and adds an absolute HTTPS `photoUrl` or `null`. Election results do not establish current tenure. |
| Emergency directory | `src/data/emergency-facilities.json` is the unchanged capture. The public reader withholds [two disputed hospital contacts](docs/data/emergency-contacts-2026-12-15.md) as empty phone strings in `/api/v1/emergency-facilities.json`. Police/fire lists still use `src/data/disaster-data.ts`. Separate `src/content/hotlines/` snapshots do not replace those active lists. |
| Flood control | Components import `src/data/flood-control-data.ts`. Source CSV snapshots are in `src/content/Flood-control/`. |
| House representatives | [records.ts](src/components/representatives/records.ts) supplies the directory and charts. The raw snapshots in `src/content/congressman/` stay unchanged. |
| History and ethnic groups | Components contain local content. |
| Services | `src/data/services.json` contains the reviewed 2026 charter transactions. `src/lib/services.ts` supplies static detail pages and a compact directory index. `/services/[slug]` keeps full requirements, steps and source notes server-side; the directory island receives only search fields. `service-categories.ts` retains the ten legacy category IDs and adds government, culture/tourism and veterinary categories. |

The ordinance capture contains 862 records: 745 Active, 83 Amended, 33 Repealed and one Reenacted. Its manifest identifies Ley de Zamboanga as the upstream source and records the capture interval and checksum. It covers the public read-policy view. Barangay and emergency data are preserved repository baselines, not exports of an unavailable main database. The 30 November 2026 [source reconciliation](docs/data/reconciliation-2026-11-30.md) verifies all 98 population/category values against the PSA table and 34 project offices against bundled CSVs. Roster currency, full transaction/emergency verification and legal ordinance coverage remain for #16.

Ordinance record parity is compared by stable ID, preserving nested values, array order and nulls. Loader output uses year descending and ID ascending for ties. The previous database query had no specified tie order. A data refresh is a reviewed file update; read [README data instructions](README.md#data-provenance-and-versions) before changing a snapshot or its fixed oracle. There are no Supabase clients or database configuration in application paths.

## Civic-data rules

- For a new or corrected record, retain the publisher, source URL or document reference, source period, and actual verification date. Keep them with the dataset or in adjacent tracked documentation. Distinguish the record's year from the date someone checked it.
- Inspect the schema and all consumers before editing IDs, slugs, names, categories, phone numbers, or coordinates. Preserve stable identity and source meaning.
- Show unavailable or unverified information honestly. Keep unknown values distinct from zero and empty results distinct from a verified absence. Do not invent contacts, statistics, officials, or verification claims.
- Preserve source credits and check redistribution rights. A source comment, existing snapshot, successful fetch, or passing fixture test alone does not establish data accuracy.
- [Issue #16](https://github.com/BetterZamboangaCity-org/betterzamboangacity/issues/16) owns civic-data reconciliation. [Issue #17](https://github.com/BetterZamboangaCity-org/betterzamboangacity/issues/17) owns reproducible checks, CI, and dependency work. [Issue #18](https://github.com/BetterZamboangaCity-org/betterzamboangacity/issues/18) owns production launch acceptance.

## Reconciled views and remaining launch work

The barangay base capture stays unchanged. Its public reader applies the stable-ID crosswalk and preserves IDs/slugs. Metadata records both the base source revision and the separate reconciliation revision/date/URLs. The public body revision identifies all corrected bytes. District counts derive from the same view:37/61. Roster name joins do not establish current officeholders. Flood project districts and implementing offices retain their separate recorded CSV meanings; the obsolete fuzzy district lookup is removed.

House charts and enacted action filtering require an explicit enacted status for that captured row. The shared view excludes only the [17 verified copies](docs/data/reconciliation-2026-12-13.md#house-bill-identities). Keep the original filings, separately filed substitutes and September 2026 statuses. Regulatory, revenue, and appropriation ordinances use separate upstream datasets (`Ley De Zamboanga` for the 862 regulatory records; `zamboangacity.gov.ph/revenue/` and `zamboangacity.gov.ph/appropriation/` for the 272 revenue and 70 appropriation records with AI-generated ELI5 previews). City-inventory ordinances carry `Repealed` or `Amended` only when expressly established by another measure in the inventory; otherwise `active_status` is omitted and displayed as `Status unverified` rather than assumed `Active`. Records without a published PDF (`704`, `703`, `702`) state `PDF unavailable` and link to the source inventory page. No title substring establishes a legal ordinance type. Service office contacts cite the2026 charter; transaction-specific timing and requirements remain source-dependent. CDRRMO955-9601 is charter-backed, with no test call. Other emergency records remain unverified.

The services feature uses every public-facing workflow identified in the 2026 charter. Public eligibility and actual client steps control inclusion; an Internal/External or G2G label alone does not. Source procedures with the same name but different markets or separate application paths retain distinct IDs. Conditional fees, filing windows, processing totals, release periods and source conflicts remain separate. The source/disposition ledger is `docs/data/service-charter-inventory-2026.json`; the legacy-topic reconciliation is `docs/data/service-topic-crosswalk-2026.json`. The source review establishes what this edition says, not current agency acceptance or legal/clinical accuracy. The services data are not a new public API or database. The directory receives search aliases and exact legacy queries, not full requirements or procedures. Fully supported compound legacy topics match exactly so a shorter query does not find an unrelated branch.

Policy drafts and launch acceptance evidence stay local until owner facts and approval exist. User confirmed volunteer operation and BetterZamboangaCity’s organizational privacy channel, betterzamboangacity@gmail.com. About, Privacy and Terms identify the operator as the BetterZamboangaCity.org Team. Ordinance source credits retain BetterZamboangaCity Volunteers. Recovery ownership and the final launch decision owner remain unconfirmed.
