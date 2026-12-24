# Production recovery runbook

Written for [issue #74](https://github.com/BetterZamboangaCity-org/betterzamboangacity/issues/74) and updated 23 December 2026 after the move to Cloudflare Workers ([#81](https://github.com/BetterZamboangaCity-org/betterzamboangacity/pull/81)). It holds no credentials; keep those out of this repository.

## Owners and access

| Role | Person | Status |
| --- | --- | --- |
| Incident owner (decides to roll back) | Jhoenil | |
| Backup | Chex | **Gap:** no Cloudflare access, so cannot roll back. |
| Cloudflare account (deploy, rollback, logs, DNS, analytics) | Jhoenil | **Gap:** one person. Add a second member. |
| Domain registrar (renewal, nameservers) | Jhoenil | **Gap:** one person. |
| Privacy mailbox | Chex | One person. |

- **Incident channel:** Discord, where the uptime alerts arrive.
- **If neither owner replies:** another repository admin with Cloudflare access acts. Nobody else has that access yet, so this is also a gap.
- **Changes to `master`:** the repository ruleset requires a pull request, one approval, resolved review threads, an up-to-date branch and the `Chromium` check. Nobody can bypass it.

## When to roll back

Roll back first and investigate after if, following a deploy, the home page or a main section returns 5xx or 404, the maps or search on the main pages are broken, emergency contacts are wrong, or the privacy notice is unreachable.

A rollback only helps with a bad deploy. If the site is down without one, check [Cloudflare status](https://www.cloudflarestatus.com/), DNS records and domain expiry.

## Roll back

The site is one Cloudflare Worker, `betterzamboangacity`. See [Deployment](../README.md#deployment).

1. In the Cloudflare dashboard, open **Workers & Pages** → `betterzamboangacity` → **Deployments**, use the menu on the newest healthy version and choose **Rollback**. From a logged-in terminal, `npx wrangler rollback` does the same.
2. A rollback needs no pull request or CI.
3. Do not merge anything else to `master` until the source is fixed. Workers Builds deploys `master`, so the next merge is expected to replace the rolled-back version.
4. A rollback does not change this repository, DNS or connected resources.

Source: [Cloudflare Workers rollbacks](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/). Not rehearsed.

## After the rollback

Confirm these return 200: `/`, `/privacy`, `/government/barangays/ayala`, `/zamboanga-city/flood-control`, `/contact/disaster`, `/api/v1/metadata.json` and `/sitemap.xml`. Confirm `/government/barangays?slug=ayala` returns 301. Then run:

```bash
BASE_URL=https://www.betterzamboangacity.org BROWSER_CHANNEL=chromium node tests/contrast.mjs
```

Record the time, the versions rolled back from and to, and the reason in an issue.

## Fix the source

Revert the bad change with `git revert <merge-sha>` on a branch, open a pull request, wait for CI and merge. Check that the Workers Builds deployment succeeds and repeat the checks above. The ruleset blocks force-pushes.

## Monitoring, logs and analytics

- UptimeRobot checks `www.betterzamboangacity.org` over HTTP(S). [Public status page](https://stats.uptimerobot.com/2DNuFxF2n2). Alerts go to Discord. Its data starts 17 December 2026.

- Worker logs are enabled and kept for at most [7 days](https://developers.cloudflare.com/workers/observability/logs/workers-logs/). Static pages do not run the Worker, so only `/government/barangays` requests are expected there.
- Cloudflare Web Analytics is receiving data (checked 23 December 2026: page views recorded for `www` on 22 and 23 December).

## Open items

- [ ] Give a second person Cloudflare access, and add a backup for the registrar and the privacy mailbox.
- [x] Uptime alert delivery: a real DOWN alert (HTTP 404) arrived in Discord on 23 December 2026 at 00:57 PHT (22 December 16:57 UTC), minutes after #81 was merged.
- [ ] The first-hour logs of 15 December 2026 were on Vercel and have not been reviewed. Record that gap, or review them if Vercel still has them.
- [ ] No rollback drill for now (decision of 17 December 2026). The host has changed since, so consider one.

## Recurring checks

Jhoenil runs these every quarter. Record the date and result in an issue.

- Every owner above still has access.
- The uptime alert still reaches Discord.
- Domain registration and HTTPS certificate expiry.
- Rollback steps and log retention still match this page.
