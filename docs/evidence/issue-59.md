# Search Console exclusions for [#59](https://github.com/BetterZamboangaCity-org/betterzamboangacity/issues/59)

The all-known-pages report for betterzamboangacity.org ends on 7 December 2026. It lists 236 indexed and six excluded pages. The export contains counts only. The URL examples below came from read-only Search Console checks. No indexing or validation request was sent.

## Three pages with redirects

| Reported URL | Last crawl in 2026 | Live GET on 14 December 2026 |
| --- | --- | --- |
| http://betterzamboangacity.org/ | 4 December | 308 to https://betterzamboangacity.org/ |
| https://betterzamboangacity.org/ | 4 December | 308 to https://www.betterzamboangacity.org/ |
| http://www.betterzamboangacity.org/ | 28 November | 308 to https://www.betterzamboangacity.org/ |

Keep these redirects to the preferred HTTPS www host. These exclusions are expected.

## Two alternate pages with proper canonical tags

Google crawled both on 4 December 2026. Both returned 200 on 14 December. Each declared the URL without the query string. The local build lists those clean URLs in the sitemap.

- https://www.betterzamboangacity.org/services/environment-certification-river-sand-gravel?category=environment-resources
- https://www.betterzamboangacity.org/services/investment-incentives?category=business-trade

Keep the category links and clean canonical URLs. These exclusions are expected.

## One duplicate with a different Google-selected canonical

Search Console first detected the duplicate on 1 December 2026. URL Inspection reported a successful smartphone crawl on 30 November at 02:16:29. Crawling and indexing were allowed.

| Signal | URL Inspection evidence |
| --- | --- |
| Inspected and declared canonical | https://www.betterzamboangacity.org/zamboanga-city/house-of-representatives |
| Google-selected canonical | https://betterzamboangacity.vercel.app/zamboanga-city/house-of-representatives |
| Submitted URL | Unknown. Inspection detected no referring sitemaps. This does not establish submission history. |
| Referring pages | `/services/colegio-send-feedback` and `/zamboanga-city/flood-control` |

Chrome showed the House directory on both hosts. The sitemap built from master `22bb6b6` included the declared URL. On 14 December 2026, live GETs returned 200 for the inspected URL and both Vercel URL forms, with and without the final slash. All three declared the same clean www URL.

In the candidate build both referring pages link to the slashless House path. The sitemap contains its clean www URL. The built barangay handler still redirects valid legacy `?slug=` links to profile paths with 301. These checks cannot establish why Google chose the Vercel host.

## Domain redirect verification

> **Superseded:** hosting moved from Vercel to Cloudflare Workers, so `vercel.json` no longer exists and the commands below no longer apply. The duplicate-host question is tracked in the README Deployment section.

The [project redirect](../../vercel.json) matches only `betterzamboangacity.vercel.app`. It redirects every path to the same path on `https://www.betterzamboangacity.org` with HTTP 308. This includes API and asset requests. Preview hosts and the www host do not match.

On 14 December 2026, Vercel CLI 69.1.0 ran `vercel build --prod` locally with Astro 7.4.13, Node 22, locally supplied project settings and dependencies installed by `npm ci`. The build used `npm run build`. It did not use the team's dashboard settings or deploy anything. The CLI merged the host condition, 308 and captured path into `.vercel/output/config.json` before the filesystem handler. The API headers and Astro service and barangay routes remained present.

Run `node tests/metadata.mjs` after a plain Astro build to check the project and framework routes with Vercel's routing utilities. After a Vercel CLI build, run `VERCEL_BUILD_OUTPUT=1 node tests/metadata.mjs` to check the final routes directly. The named regex capture includes the empty root path and trailing slashes. The compiler's `/:path*` pattern missed both in local testing.

Keep #59 open. After production deployment, check the Location header and query forwarding for both House paths with `?rep=L020`, the homepage, a service search, and an API URL. Check the final www response and a preview host for unwanted redirects. After recrawl, compare Google's selected canonical with the declared URL again.
