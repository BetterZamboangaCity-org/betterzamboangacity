# City official portraits

Checked on 13 December 2026 for the 2025 election records. The directory matches the election year, position and full name in [portraits.json](portraits.json). The election snapshot stays unchanged.

- **Khymer Olaso, mayor.** The City Government of Zamboanga [Mayor’s Desk](https://zamboangacity.gov.ph/mayors-desk/) identifies Khymer Adan T. Olaso. Its [portrait](https://zamboangacity.gov.ph/wp-content/uploads/2025/07/olaso-k.jpg) matches the [2023 House portrait, 19th Congress](https://commons.wikimedia.org/w/index.php?title=File:Rep._Khymer_Adan_T._Olaso_(19th_Congress).jpg&oldid=1245411207) byte for byte.

The House file record credits the House of Representatives of the Philippines and marks the work as public domain in the Philippines. See [Republic Act 8293, sections 171.11 and 176](https://lawphil.net/statutes/repacts/ra1997/ra_8293_1997.html) for use for profit. The original JPEG has SHA-256 digest `333dd01dc2df692c03a24ee57b2be8d7fb6d4d826e17abcdc0a205c16a7c1ce5`.

## City Council photographs

The City Government of Zamboanga publishes the [City Council gallery](https://zamboangacity.gov.ph/city-council/). Match the vice mayor by the page label and councilors by printed caption and district. Gallery order differs from file numbering. Check aliases against the 2025 COMELEC [candidate records](https://www.comelec.gov.ph/?r=2025NLE%2FCOC2025%2FCOC2025NLE_R9%2FZDS%2FZAMBOANGA_CITY) and sample ballots for [District 1](https://www.comelec.gov.ph/php-tpls-attachments/2025NLE/2025BallotFace/BFT_R9/ZAMBOANGADELSUR/ZAMBOANGACITY_1ST.pdf) and [District 2](https://www.comelec.gov.ph/php-tpls-attachments/2025NLE/2025BallotFace/BFT_R9/ZAMBOANGADELSUR/ZAMBOANGACITY_2ND.pdf). The [archived House profile](https://web.archive.org/web/20130518232412/http://www.congress.gov.ph/members/search.php?congress=15&id=climaco) also identifies Maria Isabelle “Beng” G. Climaco.

| Directory name | City Council name | District | File stem |
| --- | --- | --- | --- |
| Beng Climaco | Maria Isabelle G. Climaco | City-wide | 18-scaled |
| Lit-Lit Macrohon | Joselito A. Macrohon | 1 | 1 |
| Dan Vicente | Dan S. Vicente | 1 | 2 |
| Mel Sadain | Melchor Rey K. Sadain | 1 | 3 |
| Joel Esteban | Joel H. Esteban | 1 | 4 |
| Vladimir Jimenez | Vladimir T. Jimenez | 1 | 5 |
| King Omaga | El-King K. Omaga | 1 | 6 |
| Bong Atilano | Elbert C. Atilano Sr. | 1 | 7 |
| Gian Enriquez | Gian Paolo U. Enriquez | 1 | 8-1 |
| James Siason | James P. Siason | 2 | 9 |
| BG Guingona | Benjamin B. Guingona IV | 2 | 10 |
| Jihan Edding | Jihan El R. Edding | 2 | HON.-JIHAN-EL-R.-EDDING-1-1 |
| Kim Villaflores | Kimberly Anne Villaflores | 2 | 12-1 |
| Junnie Navarro | Rolando Navarro | 2 | 13-1 |
| Hannah Nuño | Hannah M. Nuño | 2 | 14-1 |
| Kap Fred Atilano | Frederick N. Atilano | 2 | 15-1 |
| Rey Bayoging | Rey B. Bayoging | 2 | 16-1 |

The city URLs use September 2025 upload paths except for Edding (October 2025). The upload paths do not establish when the photographer took the photos. Redistribution rights for these 17 photographs remain unconfirmed. Confirm permission to publish cropped copies before distributing them.

## Local WebP portraits

Each record in [portraits.json](portraits.json) pairs the city JPEG (`sourceUrl`, `sourceSha256`) with the local WebP (`photoUrl`, `sha256`). The election record receives only the local path. The portal keeps the original mayor JPEG at `/images/officials/khymer-olaso.jpg` for saved links. The 17 original City Council JPEGs stay outside the public directory.

To reproduce the card framing, use Sharp 0.35.6. Extract a square from the original JPEG using these pixel offsets from the top left. Resize to 256 × 256 and encode as WebP with quality 84 and effort 6. The process applies no retouching.

| Office | Left | Top | Side |
| --- | ---: | ---: | ---: |
| Mayor | 0 | 0 | 288 |
| Vice mayor | 504 | 310 | 1552 |
| Councilor | 128 | 36 | 512 |

The [directory check](../../../tests/officials.mjs) verifies the local file digests, names, image dimensions and fallback icons. It flags requests to the city host. Check the source captions and framing again when replacing photos.
