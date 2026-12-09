# Ordinance Dataset Separation and Reconciliation (2026-12-07)

## Scope and Publishers

| Dataset | File | API Route(s) | Upstream Publisher & URL | Captured | Verified | Count |
| --- | --- | --- | --- | --- | --- | --- |
| Regulatory | `src/data/ordinances.json` | `/api/v1/ordinances/regulatory.json`, `/api/v1/ordinances.json` (v1 alias) | Ley de Zamboanga (`https://zamboangacity-ordinance.vercel.app/`) | 2026-11-28 | Preserved baseline | 862 |
| Revenue | `src/data/revenue-ordinances.json` | `/api/v1/ordinances/revenue.json` | City Government of Zamboanga (`https://zamboangacity.gov.ph/revenue/`) | 2026-12-04 | 2026-12-07 | 272 |
| Appropriation | `src/data/appropriation-ordinances.json` | `/api/v1/ordinances/appropriation.json` | City Government of Zamboanga (`https://zamboangacity.gov.ph/appropriation/`) | 2026-12-05 | 2026-12-07 | 70 |

## Reconciled Defects (Issue #34 / PR #35)

1. **Legal status claims (`active_status`):**
   - The Zamboanga City Website inventories (`/revenue/` and `/appropriation/`) do not publish a current legal-status column. Earlier generation defaulted all 342 city records to `Active` and `OrdinanceTable.tsx` substituted `Active` when `active_status` was missing.
   - Reconciled explicit intra-inventory full repeals (`39` revenue records: `2020-191` repealed by `2026-204`; `27` market/slaughterhouse franchise ordinances expressly repealed in Section 1 of `2005-120`; `92-007` by `2002-090`; `49` by `55`; `34` by `35`; `28` by `33`; `24` and `26` by `30`; `20` by `41`; `17` and `18` by `27`; `12` and `15` by `45`) as `Repealed`.
   - Reconciled explicit intra-inventory target amendments (`44` revenue records and `4` appropriation records: `765`, `735`, `718`, `710`) as `Amended`.
   - Omitted `active_status` on the remaining `190` revenue and `66` appropriation records where current legal force is unverified; UI surfaces (`OrdinanceTable`, `OrdinanceMobileCard`, `OrdinancePreviewModal`) render `Status unverified`.

2. **Enactment and approval dates (`date_enacted`, `date_approved`):**
   - Fixed the case-insensitive `[^A]+?` regular expression in `scripts/scrape_revenue_ordinances.py` and `scripts/scrape_appropriation_ordinances.py` that dropped enactment dates containing the letter `a` (`January`, `March`, `April`, `May`, `August`, `as an urgent measure`).
   - Reconciled `date_enacted` against captured primary inventory rows (`2026-206` → `June 24, 2026`; `2026-205` → `January 26, 2026`; `2026-204` → `January 21, 2026`; `2025-203` → `Dec 5, 2025`; `2023-197` → `06 Feb 2023`; `771` and `770` → `21 Oct 2026`; `769` → `16 Sep 2026`; `768` → `31 May 2026`) and extracted signed `ENACTED:` dates from the closing signature pages of each linked Google Drive PDF (`271/272` revenue and `69/70` appropriation records now carry `date_enacted`; `2004-113` revenue and `742` appropriation, whose inventory rows give no `Enacted:` date, retain `null`).

3. **Missing upstream PDFs (`704`, `703`, `702`):**
   - Three 2016 supplemental-budget rows on `zamboangacity.gov.ph/appropriation/` (`704`, `703`, `702`) publish no PDF URL (`pdf_url: null`). Desktop, mobile, and quick-preview modal views all state `PDF unavailable` / `No official PDF is published for this record.` and label the fallback link `View Source Page`.

## Follow-up Reconciliation (2026-12-09)

Addressed PR #35 review findings against the primary sources cited in the review:

- **Appropriation No. 763** (`src/data/appropriation-ordinances.json`): the OCR'd sponsor name, mayor, presiding officer, enactment date, and budget amount were corrected against the signed PDF (page 1 sponsor line and page 117 signature block): sponsor `Hon. Joselito A. Macrohon` (was `Fersoort`), mayor `Khymer Adan T. Olaso` (was `Joaquin F. Enriquez, Jr.`), presiding officer `Hon. Maria Isabelle G. Climaco` (was `null`), `date_enacted` `27 Aug 2025` (was `null`), and the budget figure corrected to `P1,432,008,519.09` (was `...518.09`).
- **Revenue No. 15, Series of 1977:** confirmed as a standalone row in the 272-row inventory (previously undercounted) and marked `Repealed`, since Ordinance No. 45 (1982) expressly repeals it "in their entirety" alongside No. 12, Series of 1976, in both this dataset and the city inventory.
- **`date_enacted` recovery:** re-scraped `zamboangacity.gov.ph/revenue/` and `.../appropriation/` and recovered `19` more revenue dates (`2024-201`, `2023-196`, `2004-112`, `98-074`, `98-069`, `98-068`, `98-065`, `98-064`, `98-063`, `94-022`, `94-021`, `94-020`, `59`, `44`, `41`, `16`, `15`, `13`, `6 (1711)`) and `7` more appropriation dates (`761`, `747`, `735`, `704`, `703`, `702`, and `763` above) directly from the inventory's `Enacted:` column. `2004-113` (inventory gives only `Approved:`) and `742` (inventory gives neither date) remain genuinely unknown.

4. **Public API v1 compatibility:**
   - Restored `/api/v1/ordinances.json` and `metadata.datasets.ordinances` as exact byte-compatible v1 aliases alongside `/api/v1/ordinances/{regulatory,revenue,appropriation}.json`.

## Remaining Verification Boundaries

- Plain-language ELI5 summaries, section summaries, authors, and fines on the 272 revenue and 70 appropriation records were AI-generated from `pdftotext`/Tesseract OCR text (bounded to opening pages on large budget PDFs) and have not undergone line-by-line legal review against every page of every PDF.
- External measures outside the published city tables (such as unindexed repeals or court/executive actions) are not reflected; linked official PDFs and city records remain authoritative.
