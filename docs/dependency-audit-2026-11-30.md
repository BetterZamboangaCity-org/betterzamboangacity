# Dependency audit: 30 November 2026

Baseline: `aef7e0aa806a3708862fe23d42bdf35a8c69689c`, same tree as master `d5d549dd6dc06aa35b7476933df03c7e581075cb`. Node 22.23.4, npm 10.9.9. Full and `--omit=dev` audits initially reported 32 affected package entries: 1 critical, 26 high, 5 moderate. Parent entries include transitive findings; these are not 32 independently established exploit paths.

| Path | Inspection and disposition |
| --- | --- |
| Astro 7.2.4 and its tree | Updated within major 7 to 7.4.13. The [upstream AVIF advisory](https://github.com/withastro/astro/security/advisories/GHSA-26w7-cxv4-gfx2) requires processing an untrusted AVIF image and is patched from 7.2.8. The Vercel build has image/request routing, so static pages alone cannot establish non-reachability. No production exploit probe was made. Other reported Astro/tree entries are removed from the resulting audit. |
| Vercel adapter 11.0.7 → routing-utils → path-to-regexp 6.1.0 | Updated adapter within major 11 to 11.0.22. Its routing utility still pins 6.1.0 and imports it in route/config compilation. A narrow override selects the patched same-major 6.3.0. Do not use npm's suggested adapter 8 downgrade. Build and route/header behavior must pass on the resolved tree. [Advisory](https://github.com/advisories/GHSA-9wv6-86v2-598j). |
| React integration → devalue 5.9.0 | Compatible transitive update to 5.9.4. This is rendering/serialization tooling; absence of Svelte does not remove the React integration's dependency path. Astro separately resolves devalue 6.0.4. |
| React integration/internal helpers → js-yaml 4.3.1 | Compatible transitive update to 4.3.2. This is a configuration/build input path. Untrusted configuration reachability was not established. |
| Puppeteer/browser-wrapper trees | Remove unused puppeteer, puppeteer-real-browser, puppeteer-extra, puppeteer-extra-plugin-stealth and playwright-extra declarations. These brought archive/proxy/FTP, browser-protocol and schema dependency branches into the install. Tracked-source search found no consumers. Preserve Playwright, which the real E2E suites use. This boundary does not claim to inspect external private scraper projects. |
| MDX | Remove unused @astrojs/mdx. No tracked MDX files or configured MDX integration exist. Preserve React integration. |
| filter-officials | Remove the package command that pointed to an absent root script; update the development guide with the actual commands. |

The resulting full audit reported zero advisories after these changes. Re-run both audit modes after any further lockfile change. Zero reported advisories is registry evidence at a point in time, not a guarantee of security, safe production input handling or deployment. No forced downgrade, audit suppression or broad override was used. The sole routing override must be revisited when its parent no longer pins the affected release.

`@axe-core/playwright` 4.14.1 is pinned as a dev dependency for rendered text contrast. The existing Playwright package now runs representative journeys through the actual Firefox/WebKit launchers as well as the full Chromium suite. Browser binaries are installed by the documented command. The selected color-contrast checks are bounded checks, not complete WCAG conformance or manual assistive-technology certification.

The resolved Astro 7.4.13 release requires Node >=22.23.4 and npm >=9.6.5. Its installed CLI also enforces the Node floor. Root engine declarations, lockfile root metadata and development guidance match those requirements. CI and local verification use Node22.23.4; local npm is10.9.9. The older >=22.12.0 project declaration would admit versions rejected by this Astro release.
