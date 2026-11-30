# Civic-data reconciliation: 30 November 2026

This record separates source agreement, retained captures, and unresolved civic facts. The portal is independent of the city government.

## Barangays

The [PSA City of Zamboanga table](https://psa.gov.ph/classification/psgc/barangays/0931700000) was checked on 30 November 2026 through the web reader. It lists 98 barangays, their PSGC codes, 2024 POPCEN population, and urban/rural category. All 98 values match the existing `population2024.json` snapshot, with a total population of 1,018,849. PSA's page states CC BY 4.0 unless otherwise stated. Direct shell download returned 403; this check is not a new bulk export from PSA.

The [city district directory](https://zamboangacity.gov.ph/by-district/) was read on the same date. It lists Kasanyangan in District II and Tumaga in District I: 37 and 61 barangays. The page has no stated source period. Later direct reads timed out; retain that access limit separately from the inspected table.

`src/data/barangay-reconciliation.json` maps every retained directory ID to one source name, PSGC link, population, category and district. The two Dulian qualifiers remain distinct. The alias pairs cover the two Dulian names, two San Jose names, four Zone names, Sinunuc/Sinunoc, and Talon-Talon/Talon-talon. IDs, URL slugs and directory names remain stable. The original `barangays.json` capture remains unchanged. The reader applies the reviewed fields to the list, profiles and API. API metadata retains the base source checksum and adds the reconciliation checksum, date and source URLs. The exact response revision changes with the corrected public body; the API remains v1.

Profiles join the retained roster through the source name. The complete roster, including its contact fields, stays server-side. A name match does not verify current tenure. Missing Camino Nuevo and other missing roster entries remain pending. No official name or contact was invented. The old profile-text hashes remain historical migration evidence; current tests check stable identities, all public profile/API fields and the unchanged roster/population captures instead of regenerating those hashes from the new reader.

District evidence does not establish a geographic coast. Preserve the capture's coast labels, including Kasanyangan, with their existing unverified status. Profiles identify the roster as retained; they do not assign an unsupported term or turn an unavailable councilor list into a zero-member claim.

District counts and filters use district-only labels. The directory exposes the current Urban/Rural categories, rather than the old Suburban/Island terms. Local volunteer-built profiles are identified as barangay profiles, not official government pages. Header and profile text distinguish checked fields from retained coast and roster labels.

The district overview does not assign unsupported geographic areas or example barangays. Explorer cards show the district separately from the retained, unverified coast label.

Directory credits identify the city district source and PSA population/category source separately. Rosters and other details remain retained, unverified captures. The shared footer keeps the volunteer directory in its navigation, outside the official-source group.

## Flood control

The two bundled CSVs contain 34 unique ProjectID values. Each record matches the TS capture by GlobalID, ProjectID and ContractID. Thirty-one ImplementingOffice values are Zamboanga City 2nd District Engineering Office. Three are Region IX: P00522042MN / 21J00043, P00522033MN / 21J00002, and P00223199MN / 18J00009.

The public table, map, modal and CSV now retain these values. A missing office displays “Office not recorded”. Project districts retain the CSV's LegislativeDistrict field. They are source project classifications, separate from a barangay's district or the implementing office. The former fuzzy district lookup is removed. In particular, the CSV's Tumaga project classification and the city barangay directory must not be silently treated as the same claim.

The original CSVs remain unchanged. A separate pre-change raw-project fixture checks all other captured fields and order. The office oracle is extracted from the original CSVs. This verifies source preservation, not the accuracy of budgets, locations, completion status or upstream reporting. The CSVs identify the original [public flood map](https://sumbongsapangulo.ph/flood-control-map/) as the existing project source. New agency confirmation or a new redistribution grant is not claimed.

Map, filter and chart labels use the recorded district without assigning a coast. Each popup action is bound to its own project before the popup opens. Immediate actions and rapid marker changes must retain the last selected ProjectID, ContractID and implementing office. A controlled Leaflet interface checks those event paths; the separate online smoke uses the real library.

The work-type counts are 25 flood mitigation, 8 drainage, 0 shore protection and 1 slope protection. Missing types display zero; the old fallback invented four shore-protection records. District shares of 79% and 21% describe the 27 and 7 captured projects, not their contract-cost shares. The summary labels the total as recorded contract cost and displays the full amount on mobile. These sums do not verify current expenditure.

Analytics and CSV labels describe recorded contract values, the difference from ABC and the contract-cost/ABC ratio. They do not claim verified expenditure, savings or budget use. Header and table setup bind once per current element. Old table filter listeners stop before Astro replaces the page. One export or inspection action produces one event.

Flood-page map instances, event listeners and pending timers are disposed before Astro replaces the page. Sidebar and view handlers bind once per current element. A library failure stops after a bounded wait and leaves the project table available. A later return can initialize the map when the library is available. All seven table sort controls use keyboard buttons and report sort direction. The Analytics table shortcut uses the current control. Equal chart-axis intervals represent equal currency amounts. Chart regions allow pointer and keyboard access to later years on mobile.

## House bills

Only the snapshot's explicit “Republic Act … enacted” status establishes enactment for a row. Old-law references in titles/history and copied presidential-action fields do not. L020 has three such records: HB04058, HB08220 and HB08476. L095 has none. Pending HB07917 and the substituted coauthor HB08476 row are regression cases. All three analytics callers and the enacted-list action use the same rule.

Funnel bar widths show their stated rates. The 2% and 0% enactment rates use 2% and zero widths; the chart does not give a zero result a minimum positive bar.

Twelve L020 bill numbers and one L095 bill number repeat with conflicting title, filing date, role or status. Their congress-20 history/PDF URLs are also reused. Retain every row and give the UI a distinct row key; do not merge by bill number or promote copied action evidence. Counts describe captured authorship rows. The original JSON and CSV files remain unchanged. Original identity evidence or a source-owner disposition is still required before deduplication. The Congress history endpoint was inaccessible during this work. See issue #16; the detailed conflict inventory stays in the local task evidence.

## Ordinance coverage

The 862-record API and captured categories remain unchanged. The source provides subject tags, including 38 Taxation & Revenue links, rather than a complete legal instrument classification. The old title substring rule admitted breastfeeding records through “fee”. The revenue view now uses only that explicit source tag and says its coverage is partial. The all-record route no longer presents all rows as certified regulatory instruments.

Five untagged records retain a synthetic Regulatory category in the compatibility API. Public source-subject filters and search instead use the raw category relationships. A text search for regulatory has11 genuine number/title/summary matches, rather than adding those five legacy category guesses. This changes the explorer's match semantics without rewriting the API or capture.

The [city revenue inventory](https://zamboangacity.gov.ph/revenue/) and [city appropriation inventory](https://zamboangacity.gov.ph/appropriation/) were inspected on 30 November 2026. They contain separate published inventories. They have not been merged into the capture or matched by number alone. The appropriation route states that verified appropriation records are not yet available in this directory and links the city inventory. This is unavailable coverage, not a verified absence of appropriation ordinances. Completeness and legal classification remain pending under #16.

The HTML site map uses the same all-records, partial-revenue and appropriation-source labels as the destination pages. The all-records and appropriation headings use these labels too.

## Services and emergency contacts

The [2026 city Citizen's Charter](https://zamboangacity.gov.ph/wp-content/uploads/2026/03/LGU-ZAMBOANGA_CITIZENS-CHARTER-1ST-EDITION-2026_compressed.pdf) was downloaded and its office table visually inspected on 30 November 2026. Pages 762–763 support the retained office contacts in the service panels. The Business Permits entry has an incomplete number; it does not support the previous invented-looking number. Educational-assistance contact evidence is also missing. These contacts are explicitly unconfirmed. The PDF is linked, not republished in the repository.

The service cards formerly gave one requirements list and processing time for several different transactions. These were not transaction-specific evidence. Remove the unused requirements data and broad timing promises. Link the charter and tell residents to check the exact transaction. Service topics still need a full transaction-level audit; a directory phone does not certify every topic, requirement or processing time.

Page 762 lists CDRRMO (062) 955-9601 as the 24/7 line. The home, disaster cards, hotline grid, dial links, copy values and service panel now agree with that entry. It replaces (062) 995-9601. No call was made. Other station, hotline, hospital/facility and emergency coordinates remain retained, unverified records. The UI and API metadata identify that limit. Original emergency datasets remain unchanged. Full primary-source verification, currency and any missing redistribution evidence remain open under #16/#18.

The emergency map states at entry that coordinates and entrances have not been verified. The home Copy handler binds to each new home section after Astro client navigation. The public regression checks three home/services return cycles and one subsequent disaster-page copy, with exactly one clipboard write per action.
