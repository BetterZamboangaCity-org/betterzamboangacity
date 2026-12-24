# Production recovery runbook

Written 17 December 2026 for [issue #74](https://github.com/BetterZamboangaCity-org/betterzamboangacity/issues/74). It holds no credentials; keep those out of this repository.

## Owners and access

| Role | Person | Status |
| --- | --- | --- |
| Incident owner (decides to roll back) | Jhoenil | |
| Backup | Chex | |
| Vercel project (deploy, rollback, logs) | Chex | **Gap:** the incident owner cannot roll back. Add a second person. |
| DNS registrar | Jhoenil | **Gap:** one person. Add a backup. |
| Privacy mailbox | Chex | One person. |

- **Incident channel:** Messenger.
- **If neither owner replies:** another repository admin with Vercel access acts. No such person is named yet, so this is also a gap.
- **Changes to `master`:** the repository ruleset requires a pull request, one approval, resolved review threads, an up-to-date branch and the `Chromium` check. Nobody can bypass it.

## When to roll back

Roll back first and investigate after if, following a deploy, the home page or a main section returns 5xx or 404, the maps or search on the main pages are broken, emergency contacts are wrong, or the privacy notice is unreachable.

## Roll back

1. In Vercel, open the project, go to the Production Deployment tile and choose **Instant Rollback**. Pick the newest healthy production deployment and **Confirm Rollback**. The project is on the Hobby plan, which can only roll back to the previous deployment.
2. A rollback needs no pull request or CI.
3. After a rollback Vercel stops putting new deployments live. Merges to `master` stay offline until you promote a deployment (**Manage** on the tile, or `vercel promote <deployment>`).
4. Rollback does not change environment variables or this repository.

Source: [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback).

## After the rollback

Confirm these return 200: the home page, `/privacy`, `/government/barangays/ayala`, `/zamboanga-city/flood-control`, `/api/v1/metadata` and `/sitemap.xml`. Then run:

```bash
BASE_URL=https://www.betterzamboangacity.org BROWSER_CHANNEL=chromium node tests/contrast.mjs
```

Record the time, the deployments rolled back from and to, and the reason in an issue.

## Fix the source

Revert the bad change with `git revert <merge-sha>` on a branch, open a pull request, wait for CI, merge, then promote the new deployment. The ruleset blocks force-pushes.

## Open items

- [ ] Add a second person to Vercel and a backup for DNS and the privacy mailbox.
- [ ] Set up a free external uptime monitor that alerts Messenger or email. Record the service name here, then trigger a test alert and note that it arrived.
- [x] Vercel Web Analytics is receiving data: the maintainer's dashboard screenshot of 17 December 2026 shows 276 visitors and 562 page views over the last 7 days, filtered to Production.
- [ ] Check Vercel log retention on Hobby and whether the first-hour logs of 15 December 2026 (12:00–13:00 PHT) are still available. If not, record that gap.
- [ ] No rollback drill for now (decision of 17 December 2026). Revisit if the hosting plan changes.

## Recurring checks

Jhoenil runs these every quarter. Record the date and result in an issue.

- Every owner above still has access.
- The uptime alert reaches the channel.
- Domain registration and HTTPS certificate expiry.
- The plan, rollback eligibility and log retention still match this page.
