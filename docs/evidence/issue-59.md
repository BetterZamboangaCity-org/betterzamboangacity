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

The build adds one [Vercel Build Output v3 route](https://vercel.com/docs/build-output-api/configuration#routes) before static files. Only the duplicate host and the two House paths receive a 308 to the declared URL. Keep the mismatch open. After deployment, check both forms with query parameters, the Location header, and the final www response. After recrawl, compare the Google-selected canonical with the declared URL again.
