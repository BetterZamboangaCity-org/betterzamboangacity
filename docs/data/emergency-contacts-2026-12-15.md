# Labuan and Quiniput hospital contacts

Reviewed on 15 December 2026 for [issue #72](https://github.com/BetterZamboangaCity-org/betterzamboangacity/issues/72). No test calls were made. A shared number alone cannot establish who answers it.

## Hospital records

- **h7, Labuan Public Hospital.** The [PhilHealth list dated 30 September 2026, page 56, row 1433](https://www.philhealth.gov.ph/partners/providers/facilities/accredited/HOSP_093026.pdf#page=56) names Labuan General Hospital in Purok 4. Its telephone entry differs from the captured mobile number. The name and address differ from our record. The list does not establish that the two records describe the same facility or that the listed telephone handles emergencies.
- **h11, Cristino M. Paragas Memorial Community Hospital.** The [PhilHealth list dated 30 April 2024, page 66, row 1389](https://www.philhealth.gov.ph/partners/providers/institutional/accredited/HOSP_043024.pdf#page=66) gives a different general contact. The archived search result was available during review, but the original PDF link returned 404. A text search of the September 2026 list found no Paragas or Quiniput match. This does not establish closure or a replacement emergency number.

## City government cross-check

- The [city transport notice dated 25 May 2021](https://zamboangacity.gov.ph/ltfrb-rolls-out-free-rides-for-healthcare-workers/) names Labuan Public Hospital as a stop. It gives no hospital line and does not establish a match with Labuan General Hospital.
- [Ordinance 139](https://zamboangacity.gov.ph/regulatory/) renamed Curuan Medicare Community Hospital in 1992. The [2016–2021 development plan, PDF page 23](https://zamboangacity.gov.ph/wp-content/uploads/2026/04/Zamboanga-City_CDP-2016-2021.pdf#page=23) places the Paragas facility in Quiniput. Neither record establishes a current telephone assignment.
- Neither disputed number appeared in the searchable text of the [2026 Citizen’s Charter](https://zamboangacity.gov.ph/citizen-charter/) or the [city disaster office page](https://zamboangacity.gov.ph/office-of-the-city-disaster-risk-deduction-management/). The [City Health Office](https://zamboangacity.gov.ph/office-of-the-city-health/) and charter page 762 list an office contact for verification. Do not substitute an office number for a hospital emergency line.

## Fire substations

The captured numbers also appear in the [fire directory](../../src/data/disaster-data.ts). Third-party copies of posts attributed to [Labuan](https://www.govserv.org/PH/Zamboanga-City/101592868988047/BFP-R9-Labuan-Fire-Substation) and [Quiniput](https://www.globgov.com/PH/Zamboanga-City/422600047610170/BFP-R-IX-Quiniput-Fire-Sub-Station) associate them with fire response. These are secondary sources. We could not independently confirm either assignment with a current Bureau of Fire Protection publication. The two fire entries remain unchanged and unverified.

## Public records

The [original capture](../../src/data/emergency-facilities.json) stays intact. The public v1 reader returns an empty string for each disputed hospital phone. Consumers should show that the phone is unavailable and omit phone actions. Names, coordinates and directions are unchanged. The source revision identifies the capture and the response revision identifies the public records.

Before restoring either number, record a current facility or agency source, the facility identity, the date checked and whether the line handles emergencies or general inquiries. Verify fire contacts separately. Update the reader, API notes and tests together.
