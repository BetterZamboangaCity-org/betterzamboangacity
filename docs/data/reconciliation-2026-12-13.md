# Civic records checked on 13 December 2026

This [issue #16](https://github.com/BetterZamboangaCity-org/betterzamboangacity/issues/16) addendum updates the [30 November review](reconciliation-2026-11-30.md). It distinguishes published evidence from checks of the retained files. No agency calls or form submissions took place.

## House bill identities

The 20 September 2026 [House snapshots](../../src/content/congressman/) contain 476 rows. In 17 rows the bill number equals the number after “Substituted by”. Each of these rows has a second entry under the original filing number for the same member. Only `billNo`, `pdfUrl`, `historyUrl` and `history` differ within each pair. The extra row carries the substitute's history and links.

The linked 20th Congress listings identify the originals. On 13 December the indexed House entries matched the full title and principal authors after normalizing punctuation, case and spacing. Filing and first reading dates matched exactly. Each original also appears in the substitute's captured history. The role below comes from both retained rows. This check does not independently certify every coauthor. To repeat it, find the original number in the linked House listing. Listings can move between pages.

| Member and role | Extra row number | Original filing and House source | Filed |
| --- | --- | --- | --- |
| L020 coauthor | HB06276 | [HB00484](https://congress.gov.ph/committees/committee/view/0518) | 2025-06-30 |
| L020 coauthor | HB09466 | [HB02425](https://congress.gov.ph/house-members/view/L020) | 2025-07-29 |
| L020 principal | HB06762 | [HB04934](https://www.congress.gov.ph/index.php/house-members/view/L020) | 2025-09-29 |
| L020 coauthor | HB08477 | [HB05481](https://www.congress.gov.ph/index.php/house-members/view/L020) | 2025-10-13 |
| L020 coauthor | HB09461 | [HB05494](https://congress.gov.ph/index.php/committees/committee/view/0529?page=2) | 2025-10-13 |
| L020 coauthor | HB06739 | [HB05649](https://www.congress.gov.ph/index.php/house-members/view/L020) | 2025-10-21 |
| L020 coauthor | HB09377 | [HB05759](https://congress.gov.ph/house-members/view/L020) | 2025-11-04 |
| L020 coauthor | HB06789 | [HB05831](https://www.congress.gov.ph/committees/committee/view/0516) | 2025-11-11 |
| L020 coauthor | HB08043 | [HB05893](https://www.congress.gov.ph/index.php/house-members/view/L020) | 2025-11-12 |
| L020 principal | HB09048 | [HB06670](https://congress.gov.ph/house-members/view/L020) | 2025-12-09 |
| L020 coauthor | HB08420 | [HB06812](https://congress.gov.ph/house-members/view/L020) | 2025-12-15 |
| L020 coauthor | HB08476 | [HB06825](https://congress.gov.ph/house-members/view/L020) | 2025-12-15 |
| L020 coauthor | HB10923 | [HB06832](https://congress.gov.ph/house-members/view/K117) | 2025-12-15 |
| L020 coauthor | HB08464 | [HB07443](https://www.congress.gov.ph/index.php/committees/committee/view/0538) | 2026-01-27 |
| L020 coauthor | HB08413 | [HB07417](https://congress.gov.ph/house-members/view/L020) | 2026-01-27 |
| L020 coauthor | HB09305 | [HB08834](https://congress.gov.ph/house-members/view/L017) | 2026-04-08 |
| L095 coauthor | HB08389 | [HB06771](https://congress.gov.ph/index.php/house-members/view/K085) | 2025-12-10 |

The House lists the same substitute in 16 cases. For HB07417 the September capture names HB08413. The December listing names HB11628. Preserve the September status as historical.

Exclude only the 17 extra rows from display. Keep the original filing and any separately authored substitute. Twelve L020 numbers and one L095 number also occur on genuine principal rows. Four other L020 errors have no repeated number. Grouping by number alone misses them. The resulting counts are 431 for L020 (148 principal, 283 coauthored) and 28 for L095 (16 principal, 12 coauthored).

The explicit enacted status selects L020 HB04058, HB08220 and [HB08476](https://www.congress.gov.ph/index.php/legis/results?congress=20&oth_nos=HB08476&qrytype=N&signif=NL). It excludes the substituted HB06825 filing and pending L095 HB07917. L095 has no enacted row. The captured history text for L020 HB09429 contains a site access check and cannot establish legislative action.

## Barangays and flood control

All 98 stable IDs and slugs are distinct. The crosswalk matches all 98 retained [PSA 2024](https://psa.gov.ph/classification/psgc/barangays/0931700000) population, category and PSGC link entries checked on 30 November. Total population is 1,018,849, including 27,119 in Ayala. The [city table](https://zamboangacity.gov.ph/by-district/) still places Tumaga in District I and Kasanyangan in District II. Counts are 37 and 61. The city gives no source period.

The source-name join accounts for all 841 retained roster entries across 91 barangays. Camino Nuevo, Kasanyangan, Licomo, Lumayang, Pasobolong, Victoria and Zambowood have no rows. Baliwasan and La Paz lack both a Punong Barangay and council members. Calarian also lacks council members. These gaps do not establish vacancies. The [DILG IX inventory](https://region9.dilg.gov.ph/list-of-punong-barangays-in-region-ix-who-have-complied-with-the-conduct-of-the-initial-inventory-of-barangay-properties-financial-records-documents-and-money-accountabilities/) covers compliance on 11 May 2018. A current roster remains necessary.

Directory revisions `06e28aa` and `22bb6b6` redirect recognized legacy slugs and return 404 for unknown slugs. The later directory adds an A–Z index. All 34 flood project IDs, global IDs, contracts and implementing offices match the [two CSVs](../../src/content/Flood-control/). Only 21J00043, 21J00002 and 18J00009 report Region IX. The other 31 report Zamboanga City 2nd District Engineering Office.

## Transactions and emergency contacts

All 241 service IDs match the [charter ledger](service-charter-inventory-2026.json). Each has a page reference, locator and review date. Reviewers checked 200 on 30 November, 16 on 1 December and 25 on 2 December 2026. See the [service review](service-charter-reconciliation-2026.md) for source conflicts and scope.

The following checks establish what publishers list. They do not verify call routing, operating hours in practice, coordinates or entrances. The hospital and venue pages give no effective period.

- [DILG's July 2026 campaign](https://ncr.dilg.gov.ph/dilg-leads-nationwide-campaign-for-unified-911-emergency-hotline/) identifies 911 nationwide. The [2026 charter, page 579](https://zamboangacity.gov.ph/wp-content/uploads/2026/03/LGU-ZAMBOANGA_CITIZENS-CHARTER-1ST-EDITION-2026_compressed.pdf#page=579) describes the city workflow. The 30 November review of page 762 supports CDRRMO 955-9601. The separate hotline snapshot still contains 995-9601.
- The [Department of Tourism venue guide](https://www.tourism.gov.ph/sports/venues/joaquin-f-enriquez-memorial-sports-complex) also lists 955-9601, EMS 926-1849 and ZCPO 0977-855-8138. It does not establish HQ routing. The station list assigns the same mobile number to ZCPS 12.
- [ZCMC](https://zcmc.doh.gov.ph/about-us/) lists h1 as a direct line. [Ciudad Medical](https://ciudadmedicalzamboanga.com.ph/) includes h2 in its emergency range. [West Metro](https://new.westmetro.com.ph/connect-with-us/) lists h3 as a general contact and a separate emergency number.
- [Zamboanga Peninsula Medical Center](https://www.zampenmedicalcenter.com/) lists the h12 mobile number. Its published landline range is (062) 955-4579 to 83. The captured landline (062) 991-5500 remains unconfirmed.
- Hospital h7 matches the Labuan fire station number. Hospital h11 matches the Quiniput fire station number. The [April 2024 PhilHealth inventory](https://www.philhealth.gov.ph/partners/providers/institutional/accredited/HOSP_043024.pdf#page=66) gives a different contact for h11. It cannot establish a current emergency line. Obtain current agency evidence for both conflicts, the other hospital lines, all 12 police and 30 fire station assignments and remaining hotlines. The map has 11 hospital and 11 police entries.

## Ordinance coverage and navigation

The [December ordinance review](ordinance-reconciliation-2026-12-07.md) supersedes November's partial revenue and appropriation coverage. The three files have 862, 272 and 70 distinct IDs respectively for regulatory, revenue and appropriation records. The actual files omit status on **189** revenue rows (272 less 39 repealed and 44 amended) and 66 appropriation rows. The earlier review reports 190 revenue omissions. Appropriations 702–704 have no PDF link. Legal completeness and the generated summaries remain unverified.

The header, HTML site map and XML generator include all three categories. Each page selects its own loader. The explorer separates load failure, an empty snapshot and zero filter matches. The home count uses the regulatory array length. These are source checks. They do not establish browser or production behavior.
