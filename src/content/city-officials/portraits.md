# City official portraits

For the 2025 election records, the directory matches the election year, position and full name in [portraits.json](portraits.json). The election snapshot stays unchanged.

- **Khymer Olaso, mayor.** Checked on 13 December 2026. The City Government of Zamboanga [Mayor’s Desk](https://zamboangacity.gov.ph/mayors-desk/) identifies Khymer Adan T. Olaso. Its [portrait](https://zamboangacity.gov.ph/wp-content/uploads/2025/07/olaso-k.jpg) matches the [2023 House portrait, 19th Congress](https://commons.wikimedia.org/w/index.php?title=File:Rep._Khymer_Adan_T._Olaso_(19th_Congress).jpg&oldid=1245411207) byte for byte.

- **Beng Climaco, vice mayor.** Checked on 14 December 2026. The [City Council gallery](https://zamboangacity.gov.ph/city-council/) labels [this portrait](https://zamboangacity.gov.ph/wp-content/uploads/2025/09/18-scaled.jpg) as Hon. Maria Isabelle G. Climaco. The upload path does not establish the date of the photograph. The gallery does not identify the photographer or specify reuse terms.

Wikimedia Commons identifies the House portrait of Olaso as public domain in the Philippines. See [Republic Act 8293, sections 171.11 and 176](https://lawphil.net/statutes/repacts/ra1997/ra_8293_1997.html) for government works.

## Local WebP portraits

[portraits.json](portraits.json) pairs each original JPEG (`sourceUrl`, `sourceSha256`) with the local WebP (`photoUrl`, `sha256`). Only the local paths go to the directory.

To reproduce the crops with Sharp 0.35.6, extract a 288 × 288 square at (0, 0) for Olaso and a 1552 × 1552 square at (504, 310) for Climaco. Measure each offset from the top left in pixels. Resize to 256 × 256 and encode as WebP with quality 84 and effort 6. The process applies no retouching.

The [directory check](../../../tests/officials.mjs) verifies file digests, election matches, image dimensions and fallback icons. It flags requests to the city host.
