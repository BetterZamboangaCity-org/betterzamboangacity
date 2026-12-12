# School Directory Source and Roster Reconciliation (2026-12-08)

## Scope and Publishers

| Dataset | File | API Route | Upstream Publisher & URL | Retrieved | Reconciled | Count |
| --- | --- | --- | --- | --- | --- | --- |
| Basic Education | `src/data/schools-basic-education.json` | `/api/v1/schools/basic-education.json` | DepEd Division of Zamboanga City — EBEIS Masterlist (`https://ebeis.deped.gov.ph/beis/reports_info/masterlist`) | 2026-12-06 | 2026-12-08 | 342 |
| Higher Education | `src/data/schools-higher-education.json` | `/api/v1/schools/higher-education.json` | CHED Regional Office IX — List of HEIs (`https://heida.ched.gov.ph/hei-directory`) | 2026-12-06 | 2026-12-08 | 20 |

This record separates retained source snapshots, primary-source field backfills, and unresolved inter-directory roster conflicts. Neither dataset certifies complete, currently operating school coverage; ongoing census verification remains tracked under [issue #16](https://github.com/BetterZamboangaCity-org/betterzamboangacity/issues/16).

## Reconciled Fields and Provenance (Issue #36 / PR #39)

1. **Per-record source citations (`source`, `additional_sources`):**
   - Every exported basic-education and higher-education record carries a resolvable `source` object (`dataset`, `publisher`, `name`, `url`, `retrievedAt: "2026-12-06"`) plus an `additional_sources` array citing the primary URL and verification date for every backfilled or reconciled field. Both API consumers and UI cards expose these citations directly.

2. **DepEd School IDs (`deped_school_id`):**
   - The retained EBEIS masterlist extract omits School IDs. Checked DepEd's official [ESC Participating Schools List (Region IX, page 60)](https://www.deped.gov.ph/wp-content/uploads/ESC-Participating-School.pdf#page=60) on 2026-12-08 (`18` Zamboanga City ESC rows).
   - Backfilled `14` unambiguous JHS-offering records: `Arturo Eustaquio Memorial Science High School` (`404923`), `Ateneo de Zamboanga University` (`404925`, exact name match on the Grades 7–10 JHS row; the separate K–12 Tumaga row `Ateneo De Zamboanga` retains `null` with a disambiguation note), `Bethany Child Development Center` (`404926`), `Caldwell Adventist Academy` (`404965`), `Claret School of Zamboanga City` (`404927`), `Creche Integrated Studies Centre` (`404928`), `Ferndale International School` (`459013`), `Good Shepherd Mission School` (`404935`), `HMIJ-Foundation Philippine Islamic College Inc.` (`404937`), `Immaculate Conception Archdiocesan School de Calarian` (`404960`), `Pilar College` (`404948`), `St. Joseph School Foundation, Inc.` (`404951`), `Victorian Community International School, INC` (`410598`, Canelar K–12 row; Manicahan is SHS-only), and `Zamboanga Chong Hua High School` (`404966`).
   - Left `4` ESC IDs unassigned (`null`) to avoid guessing across multi-row or historical/corporate name differences: `404924` (`A.B. Simpson Alliance School, Inc.`), `404934` (`Filipino-Turkish Tolerance School`), `404939` (`Immaculate Conception Archdiocesan School` — two Fr. Barua St. JHS-offering rows exist: K–12 day and Night Grades 7–10), and `404962` (`Zamboanga A.E. Colleges Technical High School`).

3. **Official institution websites (`website`):**
   - Verified every published CHED link on 2026-12-08 against live HTTP/TLS responses, PHNet `.edu.ph` institutional domains, and CHED's online HEI directory:
     - `http://www.icas.com` (`Immaculate Conception Archdiocesan School`) resolves to the Institute of Chartered Accountants of Scotland → published as `null`.
     - `http://www.ferndale.colleges.com` (`Ferndale College – Zamboanga Peninsula`) → corrected to `https://ferndalecolleges.com` per CHED HEI directory code `9100` and live site check.
     - `https://ebcs.edu.ph` (`Ebenezer Bible College and Seminary`) and CHED HEI directory's `http://www.myebenezerschool.org` both failed TLS/HTTP verification on 2026-12-08 → published as `null` with raw URLs retained in `data_quality`.
   - Backfilled `17` basic-education rows whose official institutional websites are verified primary `.edu.ph` or CHED-verified domains (including `https://adzu.edu.ph/academics/junior-high-school/` on `Ateneo de Zamboanga University`, `https://www.adzu.edu.ph`, `https://wmsu.edu.ph`, `https://uz.edu.ph`, `https://www.pczc.edu.ph`, `https://scci.edu.ph`, `https://ferndalecolleges.com`, `https://zppsu.edu.ph`, `https://zscmst.edu.ph`, and `https://www.ama.edu.ph`). Remaining rows retain `null`.

4. **Barangay and city district crosswalk (`barangay`, `district`):**
   - Reconciled `56` basic-education rows whose raw address explicitly names a single unambiguous Zamboanga City barangay against `src/data/barangay-reconciliation.json` (PSA PSGC & City District Directory baseline verified 2026-11-30). Free-text street, sitio, purok, zone, and multi-qualifier addresses (such as `Dulian` / `Bunguiao`) remain `null`.

5. **Curricular classification and read-boundary validation:**
   - Replaced `"ES and JHS (K to 10)"` with DepEd's official `"ES and JHS"` class so Grades 1–10 rows without Kindergarten (`Zamboanga Veritas School`, `offers.kindergarten: false`) do not claim Kindergarten.
   - Enforced the closed 7-value `CurricularClassification` set (plus `null`) and `SchoolRosterStatus` set in `src/lib/civic-data-client.ts`.

## Roster Dispositions for Closed, Renamed, and Conflicting Campuses

| Institution | Retained Record(s) | Disposition (`roster_status`) | Evidence & Resolution |
| --- | --- | --- | --- |
| **STI College - Zamboanga** | `deped-sti-college-zamboanga` (SHS 11–12); omitted from CHED CSV | `conflicting_closure_evidence` | STI Education Services Group, Inc.'s [2022 Definitive Information Statement (p. 57)](https://www.sti.edu/ASM2022/STI%20Education%20Services%20Group%2C%20Inc._Definitive%20Information%20Statement_21November2022.pdf#page=57) records cessation of STI Zamboanga operations in 2021 and [sti.edu/campuses.asp](https://www.sti.edu/campuses.asp) omits Zamboanga, whereas the undated DepEd EBEIS extract and CHED's online HEI directory (code `9039`) still list it. Retained in the DepEd snapshot with an explicit closure-conflict warning; not added as an active HEI. |
| **AMA Computer College-Zamboanga City** | `deped-ama-computer-college-zamboanga-city` (SHS 11–12); omitted from CHED CSV | `source_omission_conflict` | Listed in DepEd SHS, AMA's live campus list ([ama.edu.ph/contact-us.html](https://www.ama.edu.ph/contact-us.html), `AMACC - Zamboanga`), and CHED's online HEI directory ([code `9055`](https://heida.ched.gov.ph/hei-directory/9?page=1)), but absent from the retained 20-row CHED CSV snapshot. Flagged on the record and disclosed in the directory reconciliation notice. |
| **Western Mindanao Foundation College / Western Mindanao Cooperative College** | `deped-western-mindanao-cooperative-college` (Grades 7–10), `deped-western-mindanao-foundation-college-inc` (Grades 11–12); omitted from CHED CSV | `renamed_institution` / `source_omission_conflict` | CHED's online HEI directory ([code `9069`](https://heida.ched.gov.ph/hei-directory/9?page=9)) records *Western Mindanao Foundation College formerly Western Mindanao Cooperative College* in Zamboanga City. Both DepEd rows remain distinct pending primary DepEd ID confirmation, with explicit rename and CHED CSV omission notes. |
| **Zamboanga City State Polytechnic College** | `deped-zamboanga-city-state-polytechnic-college` (SHS 11–12), `ched-zamboanga-peninsula-polytechnic-state-university` (SUC) | `renamed_institution` | Converted to Zamboanga Peninsula Polytechnic State University (ZPPSU) under RA 11321 (CHED code `9032` retains legacy email `zcspc@zcspc.edu.ph`). Cross-referenced on the DepEd SHS row. |
| **Southern City Colleges-West Campus** | `ched-southern-city-colleges-west-campus` | `renamed_institution` | CHED's online HEI directory ([code `9094`](https://heida.ched.gov.ph/hei-directory/9?page=7)) identifies this campus as formerly *MEIN College Inc.* |
| **Western Mindanao State University-Molave** | Excluded (outside Zamboanga City) | `upstream_locality_mismatch_excluded` | CHED's online HEI directory (code `09030h`, page 10) prints `Zamboanga City, Zamboanga del Sur` on the Molave external studies unit; Molave is a municipality in Zamboanga del Sur, so it remains excluded from Zamboanga City scope. |
