#!/usr/bin/env python3
"""Clean DepEd basic-education and CHED higher-education school sources into
API-ready JSON datasets for issue #36 (Zamboanga City school directory).

Usage:
  python3 -I src/content/schools/build-schools-data.py <deped_tsv> <ched_csv> <out_dir> [barangay_reconciliation_json]

- Preserves raw source snapshots as-is; this script only produces the cleaned
  derived JSON. Missing/unknown fields become null (never guessed).
- Validates configured typo-duplicate pairs (both rows present, same sector and
  levels) before folding; unmatched entries are preserved with a stderr warning.
- Stages and validates both JSON outputs in temporary files before atomically
  replacing target files, rolling back if either destination cannot be written.
"""
import csv
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile
import unicodedata

MISSING = {"", "n/a", "na", "not listed", "none", "-", "--"}

# Maintainer-approved merges: {duplicate source name -> canonical source name}
# Only obvious typo/variant pairs with matching sector + level are merged.
DEPED_MERGES = {
    "Lumbangan Ingtegrated School": "Lumbangan Integrated School",
    "Tuan Datu Hj. Abdulla Nuño Integrated School": "Tuan Datu Hadji Abdullah Nuño Memorial Integrated School",
    "Bethany Child Development": "Bethany Child Development Center",
    "Creche Integrated Study Centre": "Creche Integrated Studies Centre",
    "Talisayan Little Lamb Learning Center": "Talisayan Little Lamb Learning Center, Inc.",
}

# Per-record primary source attribution carried through the API and UI.
DEPED_SOURCE = {
    "dataset": "basic-education",
    "publisher": "Department of Education (DepEd), Division of Zamboanga City",
    "name": "DepEd EBEIS Masterlist of Schools",
    "url": "https://ebeis.deped.gov.ph/beis/reports_info/masterlist",
    "retrievedAt": "2026-12-06",
}
CHED_SOURCE = {
    "dataset": "higher-education",
    "publisher": "Commission on Higher Education (CHED), Regional Office IX (Zamboanga Peninsula)",
    "name": "CHED List of Higher Education Institutions",
    "url": "https://heida.ched.gov.ph/hei-directory",
    "retrievedAt": "2026-12-06",
}

RECONCILED_AT = "2026-12-08"

# DepEd School IDs backfilled from DepEd's official ESC Participating Schools list
# (Region IX, Zamboanga City, page 60) where the row identity is exact or the
# sole unambiguous JHS-offering school in the Division snapshot.
ESC_SOURCE_NAME = "DepEd ESC Participating Schools List (Region IX, p. 60)"
ESC_SOURCE_URL = "https://www.deped.gov.ph/wp-content/uploads/ESC-Participating-School.pdf#page=60"
VERIFIED_DEPED_IDS = {
    "Arturo Eustaquio Memorial Science High School": "404923",
    "Ateneo de Zamboanga University": "404925",
    "Bethany Child Development Center": "404926",
    "Caldwell Adventist Academy": "404965",
    "Claret School of Zamboanga City": "404927",
    "Creche Integrated Studies Centre": "404928",
    "Ferndale International School": "459013",
    "Good Shepherd Mission School": "404935",
    "HMIJ-Foundation Philippine Islamic College Inc.": "404937",
    "Immaculate Conception Archdiocesan School de Calarian": "404960",
    "Pilar College": "404948",
    "St. Joseph School Foundation, Inc.": "404951",
    "Victorian Community International School, INC": "410598",
    "Zamboanga Chong Hua High School": "404966",
}

# Verified official institution websites for basic-education rows (confirmed
# against PHNet .edu.ph institutional domains, live HTTP titles, and CHED's
# online HEI directory on 2026-12-08). Unverified rows remain null.
VERIFIED_BASIC_WEBSITES = {
    "AMA Computer College-Zamboanga City": ("https://www.ama.edu.ph", "AMA Education System Official Campus Directory", "https://www.ama.edu.ph/contact-us.html"),
    "Arturo Eustaquio Memorial Science High School": ("https://uz.edu.ph", "Universidad de Zamboanga Official Website", "https://uz.edu.ph"),
    "Ateneo De Zamboanga": ("https://www.adzu.edu.ph", "Ateneo de Zamboanga University Official Website", "https://www.adzu.edu.ph"),
    "Ateneo de Zamboanga University": ("https://adzu.edu.ph/academics/junior-high-school/", "Ateneo de Zamboanga University Junior High School", "https://adzu.edu.ph/academics/junior-high-school/"),
    "Ferndale International School": ("https://ferndalecolleges.com", "CHED HEI Directory (Region IX, Code 9100) & Ferndale Official Site", "https://heida.ched.gov.ph/hei-directory/9?page=3"),
    "Ferndale International School - Mercedes Campus": ("https://ferndalecolleges.com", "CHED HEI Directory (Region IX, Code 9100) & Ferndale Official Site", "https://heida.ched.gov.ph/hei-directory/9?page=3"),
    "Pilar College": ("https://www.pczc.edu.ph", "Pilar College of Zamboanga City Official Website", "https://www.pczc.edu.ph"),
    "Southern City Colleges": ("https://scci.edu.ph", "Southern City Colleges Official Website", "https://scci.edu.ph"),
    "Southern City Colleges (Divisoria Campus)": ("https://scci.edu.ph", "Southern City Colleges Official Website", "https://scci.edu.ph"),
    "Southern City Colleges Night High School": ("https://scci.edu.ph", "Southern City Colleges Official Website", "https://scci.edu.ph"),
    "Southern City Colleges, Inc.-West Campus": ("https://scci.edu.ph", "Southern City Colleges Official Website", "https://scci.edu.ph"),
    "Southern City Colleges,Inc.,-West (Sunday High School)": ("https://scci.edu.ph", "Southern City Colleges Official Website", "https://scci.edu.ph"),
    "Universidad de Zamboanga": ("https://uz.edu.ph", "Universidad de Zamboanga Official Website", "https://uz.edu.ph"),
    "Universidad de Zamboanga Technical High School": ("https://uz.edu.ph", "Universidad de Zamboanga Official Website", "https://uz.edu.ph"),
    "Western Mindanao State University": ("https://wmsu.edu.ph", "Western Mindanao State University Official Website", "https://wmsu.edu.ph"),
    "Zamboanga City State Polytechnic College": ("https://zppsu.edu.ph", "Zamboanga Peninsula Polytechnic State University Official Website", "https://zppsu.edu.ph"),
    "Zamboanga State College of Marine Sciences and Technology": ("https://zscmst.edu.ph", "ZSCMST Official Website", "https://zscmst.edu.ph"),
}

# Explicit roster reconciliation dispositions for conflicted or renamed basic-ed rows.
BASIC_ROSTER_DISPOSITIONS = {
    "STI College - Zamboanga": (
        "conflicting_closure_evidence",
        "Roster conflict: STI Education Services Group's Definitive Information Statement (21 Nov 2022, p. 57) records cessation of STI Zamboanga operations in 2021 and sti.edu/campuses.asp omits Zamboanga, whereas this undated DepEd EBEIS extract and CHED's online HEI directory (code 9039) still list it. Retained as an unverified historical/snapshot entry.",
        "STI Education Services Group Definitive Information Statement (21 Nov 2022, p. 57)",
        "https://www.sti.edu/ASM2022/STI%20Education%20Services%20Group%2C%20Inc._Definitive%20Information%20Statement_21November2022.pdf#page=57",
    ),
    "AMA Computer College-Zamboanga City": (
        "source_omission_conflict",
        "Roster note: Listed in this DepEd SHS extract, AMA's official campus directory (AMACC - Zamboanga), and CHED's online HEI directory (code 9055), but omitted from the retained 20-row CHED Region IX CSV extract.",
        "CHED Online HEI Directory (Region IX, Code 9055)",
        "https://heida.ched.gov.ph/hei-directory/9?page=1",
    ),
    "Western Mindanao Cooperative College": (
        "renamed_institution",
        "Roster note: CHED's online HEI directory (code 9069) identifies Western Mindanao Foundation College as formerly Western Mindanao Cooperative College. Retained separately from the SHS row pending DepEd School ID verification.",
        "CHED Online HEI Directory (Region IX, Code 9069)",
        "https://heida.ched.gov.ph/hei-directory/9?page=9",
    ),
    "Western Mindanao Foundation College Inc": (
        "source_omission_conflict",
        "Roster note: Listed in this DepEd SHS extract and in CHED's online HEI directory (code 9069, 'Western Mindanao Foundation College formerly Western Mindanao Cooperative College'), but omitted from the retained 20-row CHED Region IX CSV extract.",
        "CHED Online HEI Directory (Region IX, Code 9069)",
        "https://heida.ched.gov.ph/hei-directory/9?page=9",
    ),
    "Zamboanga City State Polytechnic College": (
        "renamed_institution",
        "Roster note: Converted and renamed to Zamboanga Peninsula Polytechnic State University (ZPPSU) under RA 11321; retained under the name listed in the DepEd EBEIS snapshot.",
        "CHED Online HEI Directory (Region IX, Code 9032)",
        "https://heida.ched.gov.ph/hei-directory/9?page=11",
    ),
}

BASIC_DISAMBIGUATION_NOTES = {
    "Ateneo De Zamboanga": "DepEd ESC ID 404925 ('Ateneo de Zamboanga University') is assigned to the exact-match JHS row; this K–12 Tumaga entry retains a null DepEd ID pending primary EBEIS ID verification.",
    "Immaculate Concepcion Archdiosean School": "DepEd ESC list records ID 404939 for 'Immaculate Conception Archdiocesan School', left unassigned because both day (K–12) and Night (Grades 7–10) Fr. Barua St. rows exist in this extract.",
    "Immaculate Concepcion Archdiocesan School Night": "DepEd ESC list records ID 404939 for 'Immaculate Conception Archdiocesan School', left unassigned because both day (K–12) and Night (Grades 7–10) Fr. Barua St. rows exist in this extract.",
}

# Verified website ownership checks and corrections for the CHED CSV extract.
# Every published link was checked on 2026-12-08; non-institution or unreachable
# destinations are published as null while preserving raw values in data_quality.
CHED_WEBSITE_DISPOSITIONS = {
    "http://www.icas.com": (
        None,
        "Source website 'http://www.icas.com' resolves to the Institute of Chartered Accountants of Scotland, not this school; shown as unavailable.",
        None,
    ),
    "http://www.ferndale.colleges.com": (
        "https://ferndalecolleges.com",
        "Source website 'http://www.ferndale.colleges.com' corrected to 'https://ferndalecolleges.com' per the CHED HEI directory (code 9100) and live site verification.",
        ("website", "CHED Online HEI Directory (Region IX, Code 9100)", "https://heida.ched.gov.ph/hei-directory/9?page=3"),
    ),
    "https://ebcs.edu.ph": (
        None,
        "Source website 'https://ebcs.edu.ph' (and CHED HEI directory 'http://www.myebenezerschool.org') failed TLS/HTTP verification on 2026-12-08; shown as unavailable rather than linking an unreachable endpoint.",
        None,
    ),
    "http://www.adzu.edu.ph": ("https://www.adzu.edu.ph", None, None),
    "http://www.emmauscollegeoftheology.com/": ("https://www.emmauscollegeoftheology.com/", None, None),
    "http://www.pczc.edu.ph": ("https://www.pczc.edu.ph", None, None),
    "http://www.scci.edu.ph": ("https://scci.edu.ph", None, None),
    "http://www.uz.edu.ph": ("https://uz.edu.ph", None, None),
    "http://www.wmsu.edu.ph": ("https://wmsu.edu.ph", None, None),
    "http://www.zppsu.edu.ph": ("https://zppsu.edu.ph", None, None),
    "http://www.zscmst.edu.ph": ("https://zscmst.edu.ph", None, None),
}

CHED_ROSTER_DISPOSITIONS = {
    "Southern City Colleges-West Campus": (
        "renamed_institution",
        "CHED Online HEI Directory (code 9094) records this campus as formerly MEIN College Inc.",
        "CHED Online HEI Directory (Region IX, Code 9094)",
        "https://heida.ched.gov.ph/hei-directory/9?page=7",
    ),
}

AMBIGUOUS_BARANGAY_TOKENS = {
    "dulian",
    "san jose",
    "zone i",
    "zone ii",
    "zone iii",
    "zone iv",
    "poblacion",
}


def clean_text(value):
    """Trim, collapse inner whitespace, strip a stray leading dash."""
    if value is None:
        return None
    text = unicodedata.normalize("NFC", value).strip()
    text = text.lstrip("-").strip()
    text = re.sub(r"\s+", " ", text)
    return text


def clean_optional(value):
    text = clean_text(value)
    if text is None or text.lower() in MISSING:
        return None
    return text


def slugify(name):
    text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    text = text.lower()
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-")


def classify_levels(raw):
    """Map a source level string to DepEd Modified Curricular Offering
    Classification plus explicit grade-band offer flags.

    Uses "ES and JHS" (without appending "K to 10") so Grades 1-10 schools
    with offers.kindergarten == False are never mislabelled as offering Kinder.
    """
    text = raw.lower().replace("–", "-").replace("—", "-")
    kinder = ("kinder" in text) or text.startswith("k-") or ("k to 12" in text)
    nums = [int(n) for n in re.findall(r"\d+", text)]

    low = 0 if kinder else (min(nums) if nums else None)
    high = max(nums) if nums else (0 if kinder else None)

    overlaps = lambda a, b: low is not None and high is not None and low <= b and high >= a
    offers = {
        "kindergarten": bool(kinder),
        "elementary": overlaps(1, 6),
        "junior_high": overlaps(7, 10),
        "senior_high": high is not None and high >= 11,
    }

    if kinder and not nums:
        return "Purely Kindergarten", offers

    if offers["elementary"] and offers["junior_high"] and offers["senior_high"]:
        classification = "All Offering (K to 12)" if offers["kindergarten"] else None
    elif offers["elementary"] and offers["junior_high"]:
        classification = "ES and JHS"
    elif offers["junior_high"] and offers["senior_high"]:
        classification = "JHS with SHS"
    elif offers["elementary"]:
        classification = "Purely ES"
    elif offers["senior_high"] and not offers["junior_high"]:
        classification = "Purely SHS"
    elif offers["junior_high"]:
        classification = "Purely JHS"
    else:
        classification = None
    return classification, offers


def norm_levels(text):
    """Normalized form for comparing two level strings (dashes/whitespace)."""
    return re.sub(r"\s+", "", text.lower().replace("–", "-").replace("—", "-"))


def load_barangay_crosswalk(path):
    if not path or not os.path.exists(path):
        return {}, None, None
    payload = json.load(open(path, encoding="utf-8"))
    lookup = {}
    for rec in payload.get("records", []):
        name = rec["sourceName"]
        district = f"District {rec['district']}"
        lookup[name.lower()] = (name, district, rec.get("psgcUrl"))
    # Include the standard hyphenated spelling for Talon-talon and Sinunoc/Sinunuc
    if "talon-talon" in lookup:
        lookup["talon-talon"] = lookup["talon-talon"]
    if "sinunoc" in lookup:
        lookup["sinunuc"] = lookup["sinunoc"]
    return lookup, payload.get("verifiedAt", "2026-11-30"), payload.get("districtSource")


def match_unambiguous_barangay(school_name, cleaned_address, brgy_lookup):
    """Match a school's raw address to a Zamboanga City barangay and district
    ONLY when the address is an exact single barangay name (with optional city
    suffix) or an explicit 'Barangay <Name>' / 'Brgy. <Name>' string. Free-text
    streets, sitios, puroks, zones, and ambiguous stems remain null.
    """
    if not cleaned_address or not brgy_lookup:
        return None, None, None
    # Avoid guessing between Bunguiao and Dulian (Upper Bunguiao) when a school
    # named "Dulian ..." lists "Bunguiao Zamboanga City".
    if school_name.lower().startswith("dulian") and "dulian" not in cleaned_address.lower():
        return None, None, None

    core = re.sub(
        r",?\s*(?:zamboanga\s+city|zamb\.?\s*city|zbga\.?\s*city|zambianga\s+city|zaboanga\s+city|zambonga\s+city|z\.?c\.?)$",
        "",
        cleaned_address,
        flags=re.I,
    ).strip(" ,.")
    if not core:
        return None, None, None

    m = re.match(r"^(?:barangay|brgy\.?)\s+([a-z0-9\-\.\s]+)$", core, flags=re.I)
    cand = m.group(1).strip().lower() if m else core.lower()
    if cand in AMBIGUOUS_BARANGAY_TOKENS:
        return None, None, None
    hit = brgy_lookup.get(cand)
    if not hit:
        return None, None, None
    return hit  # (canonical_barangay, "District 1"|"District 2", psgc_url)


def build_deped(path, brgy_lookup=None, brgy_verified_at=None, district_source_url=None):
    rows = []
    with open(path, newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle, delimiter="\t")
        for row in reader:
            rows.append({
                "name": row["School"].strip(),
                "levels": row["Levels"].strip(),
                "address": row["Address"],
                "sector": row["Sector"].strip(),
            })

    by_name = {}
    for row in rows:
        by_name.setdefault(row["name"], row)

    # Validate each configured alias pair before dropping the duplicate row:
    # both names must exist in the source and share the same sector and levels.
    valid_merges = {}
    for dup, canon in DEPED_MERGES.items():
        dup_row, canon_row = by_name.get(dup), by_name.get(canon)
        if (
            dup_row
            and canon_row
            and dup_row["sector"] == canon_row["sector"]
            and norm_levels(dup_row["levels"]) == norm_levels(canon_row["levels"])
        ):
            valid_merges[dup] = canon
        else:
            if not canon_row:
                why = "canonical missing"
            elif not dup_row:
                why = "duplicate missing"
            elif dup_row["sector"] != canon_row["sector"]:
                why = "sectors differ"
            else:
                why = "levels differ"
            print(f"WARN: not merging '{dup}' -> '{canon}' ({why}); keeping the source row", file=sys.stderr)

    records = []
    for row in rows:
        name = row["name"]
        if name in valid_merges:
            continue
        classification, offers = classify_levels(row["levels"])
        cleaned_addr = clean_optional(row["address"])
        notes = []
        additional_sources = []
        roster_status = "retained_snapshot"

        merged_from = [dup for dup, canon in valid_merges.items() if canon == name]
        if merged_from:
            notes.append(
                "Merged duplicate source entries: "
                + "; ".join(f"'{m}'" for m in [name] + merged_from) + "."
            )
        if "tertiary" in row["levels"].lower():
            notes.append("Source marks a tertiary institution attached.")

        deped_id = VERIFIED_DEPED_IDS.get(name)
        if deped_id:
            notes.append(
                f"DepEd School ID {deped_id} verified from the DepEd ESC Participating Schools list; absent from the EBEIS directory extract."
            )
            additional_sources.append({
                "field": "deped_school_id",
                "name": ESC_SOURCE_NAME,
                "url": ESC_SOURCE_URL,
                "verifiedAt": RECONCILED_AT,
            })

        if name in BASIC_DISAMBIGUATION_NOTES:
            notes.append(BASIC_DISAMBIGUATION_NOTES[name])

        website = None
        if name in VERIFIED_BASIC_WEBSITES:
            website, site_source_name, site_source_url = VERIFIED_BASIC_WEBSITES[name]
            additional_sources.append({
                "field": "website",
                "name": site_source_name,
                "url": site_source_url,
                "verifiedAt": RECONCILED_AT,
            })

        barangay, district, psgc_url = match_unambiguous_barangay(name, cleaned_addr, brgy_lookup)
        if barangay and district:
            additional_sources.append({
                "field": "barangay",
                "name": "PSA PSGC Barangay Directory (City of Zamboanga)",
                "url": psgc_url or "https://psa.gov.ph/classification/psgc/barangays/0931700000",
                "verifiedAt": brgy_verified_at or "2026-11-30",
            })
            additional_sources.append({
                "field": "district",
                "name": "City Government of Zamboanga District Directory",
                "url": district_source_url or "https://zamboangacity.gov.ph/by-district/",
                "verifiedAt": brgy_verified_at or "2026-11-30",
            })

        if name in BASIC_ROSTER_DISPOSITIONS:
            roster_status, disp_note, disp_source_name, disp_source_url = BASIC_ROSTER_DISPOSITIONS[name]
            notes.append(disp_note)
            additional_sources.append({
                "field": "roster_status",
                "name": disp_source_name,
                "url": disp_source_url,
                "verifiedAt": RECONCILED_AT,
            })

        records.append({
            "id": "deped-" + slugify(name),
            "name": name,
            "sector": row["sector"],
            "deped_school_id": deped_id,
            "levels_offered_raw": row["levels"],
            "curricular_classification": classification,
            "offers": offers,
            "address": cleaned_addr,
            "barangay": barangay,
            "district": district,
            "website": website,
            "roster_status": roster_status,
            "data_quality": " ".join(notes) or None,
            "source": dict(DEPED_SOURCE),
            "additional_sources": additional_sources,
        })

    records.sort(key=lambda r: (r["sector"], r["name"].lower()))
    return records


def normalize_website(value):
    text = clean_text(value)
    if text is None or text.lower() in MISSING:
        return None
    return text


def normalize_contacts(value):
    text = clean_text(value)
    if text is None or text.lower() in MISSING:
        return None
    parts = re.split(r"[;/]|\s{2,}", value)
    numbers = []
    for part in parts:
        part = re.sub(r"\s+", " ", part).strip()
        if part and part.lower() not in MISSING:
            numbers.append(part)
    return numbers or None


def build_ched(path):
    records = []
    with open(path, newline="", encoding="utf-8") as handle:
        reader = csv.reader(handle)
        next(reader)  # header
        for raw in reader:
            if not any(cell.strip() for cell in raw):
                continue
            name, itype, province, city = (raw[1].strip(), raw[2].strip(), raw[3], raw[4])
            website = raw[5] if len(raw) > 5 else ""
            contact = raw[6] if len(raw) > 6 else ""
            if clean_text(city) != "City of Zamboanga":
                continue
            notes = []
            additional_sources = []
            roster_status = "retained_snapshot"
            raw_website = clean_text(website)

            if raw_website in CHED_WEBSITE_DISPOSITIONS:
                site, web_note, src_tuple = CHED_WEBSITE_DISPOSITIONS[raw_website]
                if web_note:
                    notes.append(web_note)
                if src_tuple:
                    additional_sources.append({
                        "field": src_tuple[0],
                        "name": src_tuple[1],
                        "url": src_tuple[2],
                        "verifiedAt": RECONCILED_AT,
                    })
            else:
                site = normalize_website(website)

            if name in CHED_ROSTER_DISPOSITIONS:
                roster_status, disp_note, disp_source_name, disp_source_url = CHED_ROSTER_DISPOSITIONS[name]
                notes.append(disp_note)
                additional_sources.append({
                    "field": "roster_status",
                    "name": disp_source_name,
                    "url": disp_source_url,
                    "verifiedAt": RECONCILED_AT,
                })

            records.append({
                "id": "ched-" + slugify(name),
                "name": name,
                "institution_type": itype,
                "municipality": "City of Zamboanga",
                "province_as_listed": clean_optional(province),
                "website": site,
                "contact_numbers": normalize_contacts(contact),
                "roster_status": roster_status,
                "data_quality": " ".join(notes) or None,
                "source": dict(CHED_SOURCE),
                "additional_sources": additional_sources,
            })
    records.sort(key=lambda r: r["name"].lower())
    return records


def atomic_write_pair(out_dir, pairs):
    """Stage and JSON-validate all outputs in temporary files, verify every
    destination is replaceable, and roll back earlier replacements if a later
    destination fails so existing reviewed files are never partially overwritten.
    """
    out_path = Path(out_dir)
    if not out_path.is_dir():
        raise FileNotFoundError(f"Output directory does not exist: {out_dir}")

    targets = [out_path / filename for filename, _ in pairs]
    for target in targets:
        if target.exists() and target.is_dir():
            raise IsADirectoryError(f"Refusing to overwrite directory target: {target}")
        if target.exists() and not os.access(target, os.W_OK):
            raise PermissionError(f"Target file is not writable: {target}")

    staged = []
    backups = []
    replaced = []
    try:
        for filename, data in pairs:
            payload = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
            # Round-trip validate before touching disk targets
            parsed = json.loads(payload)
            if not isinstance(parsed, list):
                raise ValueError(f"Expected list payload for {filename}")
            fd, tmp_name = tempfile.mkstemp(prefix=f".{filename}.", suffix=".tmp", dir=out_path)
            try:
                with os.fdopen(fd, "w", encoding="utf-8") as handle:
                    handle.write(payload)
                    handle.flush()
                    os.fsync(handle.fileno())
            except Exception:
                if os.path.exists(tmp_name):
                    os.unlink(tmp_name)
                raise
            staged.append((out_path / filename, Path(tmp_name)))

        for target, _ in staged:
            if target.exists():
                fd, bak_name = tempfile.mkstemp(prefix=f".{target.name}.", suffix=".bak", dir=out_path)
                os.close(fd)
                shutil.copy2(target, bak_name)
                backups.append((target, Path(bak_name)))
            else:
                backups.append((target, None))

        for (target, tmp_file), (_, _) in zip(staged, backups):
            os.replace(tmp_file, target)
            replaced.append(target)
    except Exception:
        # Roll back any already-replaced targets to their pre-run state
        for target, bak_file in backups:
            if target in replaced:
                try:
                    if bak_file and bak_file.exists():
                        os.replace(bak_file, target)
                    elif target.exists():
                        target.unlink()
                except OSError:
                    pass
        for _, tmp_file in staged:
            if tmp_file.exists():
                try:
                    tmp_file.unlink()
                except OSError:
                    pass
        raise
    finally:
        for _, bak_file in backups:
            if bak_file and bak_file.exists():
                try:
                    bak_file.unlink()
                except OSError:
                    pass


def main():
    if len(sys.argv) < 4:
        print(
            "Usage: python3 -I src/content/schools/build-schools-data.py <deped_tsv> <ched_csv> <out_dir> [barangay_reconciliation_json]",
            file=sys.stderr,
        )
        sys.exit(2)
    deped_tsv, ched_csv, out_dir = sys.argv[1], sys.argv[2], sys.argv[3]
    default_brgy = Path(__file__).resolve().parents[2] / "data" / "barangay-reconciliation.json"
    brgy_path = Path(sys.argv[4]) if len(sys.argv) > 4 else default_brgy
    brgy_lookup, brgy_verified_at, district_source_url = load_barangay_crosswalk(brgy_path)

    basic = build_deped(deped_tsv, brgy_lookup, brgy_verified_at, district_source_url)
    higher = build_ched(ched_csv)

    atomic_write_pair(
        out_dir,
        [
            ("schools-basic-education.json", basic),
            ("schools-higher-education.json", higher),
        ],
    )

    pub = sum(1 for r in basic if r["sector"] == "Public")
    priv = sum(1 for r in basic if r["sector"] == "Private")
    classes = {}
    for r in basic:
        classes[r["curricular_classification"]] = classes.get(r["curricular_classification"], 0) + 1
    types = {}
    for r in higher:
        types[r["institution_type"]] = types.get(r["institution_type"], 0) + 1
    print(json.dumps({
        "basic_total": len(basic),
        "basic_public": pub,
        "basic_private": priv,
        "basic_verified_ids": sum(1 for r in basic if r["deped_school_id"]),
        "basic_verified_websites": sum(1 for r in basic if r["website"]),
        "basic_reconciled_barangays": sum(1 for r in basic if r["barangay"]),
        "basic_classifications": classes,
        "higher_total": len(higher),
        "higher_verified_websites": sum(1 for r in higher if r["website"]),
        "higher_types": types,
    }, indent=2))


if __name__ == "__main__":
    main()
