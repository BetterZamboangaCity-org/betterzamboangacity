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

## Update for 12 December 2026

The audit used Node 22.23.4, npm 10.9.9, and baseline `4a6aaacb5e9344740ba8505b00346cef14380a2a`, whose tree matches `master` at `780c80e00fef9bb68f1a12b2cb19866c49816d28`. The full and `--omit=dev` audits reported the same counts.

| Affected package entries | High | Moderate | Low | Total |
| --- | --- | --- | --- | --- |
| Before | 1 | 5 | 1 | 7 |
| After | 1 | 5 | 0 | 6 |

### Changes

Both lockfile updates use versions within their parent packages' declared ranges.

| Package | Change | Parent range |
| --- | --- | --- |
| minimatch | 11.0.9 → 11.0.12 | `glob` 14.0.9 declares `^11.0.8`. Clears [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w), patched in 11.0.10. |
| glob | 14.0.7 → 14.0.9 | `@vercel/nft` 1.11.16 declares `^14.0.6`. |

The `glob` update matters because `npm audit` does not inspect code that a package inlines. `@vercel/nft` loads `glob` through `dist/commonjs/index.min.js`, which carries its own copy of minimatch. The installed `node_modules/minimatch` was not loaded during a build. Comparing the source maps with published releases identifies the inlined copy as 11.0.5 in glob 14.0.7 and 11.0.10 in glob 14.0.9. No minimatch advisory listed on 12 December covers 11.0.10. Three cover 11.0.5:

- [GHSA-cf2h-pxjq-68xw](https://github.com/advisories/GHSA-cf2h-pxjq-68xw), high, quadratic pattern compile time.
- [GHSA-hqmv-qgp3-jx75](https://github.com/advisories/GHSA-hqmv-qgp3-jx75), moderate, cache memory retention.
- [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4), moderate, incomplete `escape()` output.

This check covered the `glob` path only. Other inlined code in the tree was not surveyed.

### Remaining entries

The reachability assessment covers the installed code, current project configuration, and module loads in a local macOS build. Configuration and dependency changes can alter which code loads.

| Entry | Path and observed use | Why it remains |
| --- | --- | --- |
| tar 7.5.24, high | `@astrojs/vercel` → `@vercel/nft` → `@mapbox/node-pre-gyp` → `tar`. The node-pre-gyp `install`, `package` and `testpackage` command modules require `tar`. The build loaded node-pre-gyp's entry and helper modules for file tracing. The module trace and server function inventory showed no `tar` files. | node-pre-gyp 2.0.3 declares `^7.4.0`. nft 1.11.22 declares node-pre-gyp `^2.0.0`. Clearing every reported advisory requires tar 8.0.2 or later. [Node-tar advisories](https://github.com/isaacs/node-tar/security/advisories) |
| css-what 7.0.0, css-select 6.0.0, svgo 4.1.0, moderate | Astro's optional SVGO optimizer uses SVGO, which imports `css-what` directly and through `css-select`. Both paths resolve to `css-what` 7.0.0. The current configuration leaves the optimizer disabled. Neither the build trace nor server function inventory showed these packages. The inspected application code showed no path from visitor input to this selector parser. [Astro configuration](../astro.config.mjs) | SVGO 4.1.0 declares css-what `^7.0.0` and css-select `^6.0.0`. Astro 7.5.1 declares svgo `^4.1.0`. All three advisories are patched in css-what 8.1.0. [Selector re-serialization](https://github.com/advisories/GHSA-4x64-245j-54h4) · [Parse recursion](https://github.com/advisories/GHSA-2xp8-p559-r942) · [Serialize recursion](https://github.com/advisories/GHSA-9j36-46c5-8qff) |
| astro, @astrojs/vercel, moderate | npm reports these parent packages through the SVGO dependency chain. | The audit's proposed versions, Astro 5.15.9 and adapter 10.0.0, are major downgrades. |

The six entries remain unresolved. The patched major versions fall outside the current parent ranges. Maintainer acceptance of the residual findings is pending. Review them when `@astrojs/vercel`, `@vercel/nft`, `@mapbox/node-pre-gyp`, `astro` or `svgo` publishes a compatible update, or before enabling SVG optimization.

### Verification

`npm ci`, `npm run check`, `npm run build`, `data-assets.mjs --built`, `metadata.mjs`, `barangay-metadata.mjs` and `service-coverage.mjs` passed locally. The build output has the same hash-normalized file list as a build of the baseline. The traced server `node_modules` and `.vercel/output/config.json` are identical. Vercel build and production reachability remain unverified.

## Update for 16 December 2026

Node 22.23.4, npm 10.9.9, baseline `7655cb0`.

| Package | Change | Effect |
| --- | --- | --- |
| semver under `@babel/core` and `@babel/helper-compilation-targets` | 6.3.1 to 6.3.2, within the declared range | Clears [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6), new since 12 December. |
| css-what under `svgo` and `css-select` | 7.0.0 to 8.1.0 through an override, a major version above both declared ranges | Clears the three `css-what` advisories and the `css-select`, `svgo`, `astro` and `@astrojs/vercel` entries that came from them. `svgo` selector handling passed through both `require` and `import`. Remove the override when `svgo` declares `css-what` 8. |

One high entry remains: `tar` 7.5.24 under `@mapbox/node-pre-gyp` 2.0.3, which declares `^7.4.0`. The advisories cover releases up to 8.0.1. A `tar` 8 override was tried and rejected: every tar 8 release tested returns a promise from a streaming `extract`, and `node-pre-gyp install` pipes into that call. Our build does not run that command, as described under 12 December. `node-pre-gyp` has [merged tar 8 support](https://github.com/mapbox/node-pre-gyp/pull/1032) but has not published it to npm. The decision is to wait for that release; [issue #77](https://github.com/BetterZamboangaCity-org/betterzamboangacity/issues/77) tracks the upgrade.
