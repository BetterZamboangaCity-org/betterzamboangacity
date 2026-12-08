#!/usr/bin/env python3
"""Clean DepEd basic-education and CHED higher-education school sources into
API-ready JSON datasets for issue #36 (Zamboanga City school directory).

Usage:
  python3 -I scripts/build-schools-data.py <deped_tsv> <ched_csv> <out_dir>

- Preserves raw source snapshots as-is; this script only produces the cleaned
  derived JSON. Missing/unknown fields become null (never guessed).
- Merges the confirmed typo-only duplicate pairs (maintainer-approved), keeping
  the canonical name and recording both source names in `data_quality`.
"""
import csv
import json
import re
import sys
import unicodedata

MISSING = {"", "n/a", "na", "not listed", "none", "-", "--"}

# Maintainer-approved merges: {duplicate source name -> canonical source name}
# Only obvious typo/variant pairs with matching level + location are merged.
DEPED_MERGES = {
    "Lumbangan Ingtegrated School": "Lumbangan Integrated School",
    "Tuan Datu Hj. Abdulla Nuño Integrated School": "Tuan Datu Hadji Abdullah Nuño Memorial Integrated School",
    "Bethany Child Development": "Bethany Child Development Center",
    "Creche Integrated Study Centre": "Creche Integrated Studies Centre",
    "Talisayan Little Lamb Learning Center": "Talisayan Little Lamb Learning Center, Inc.",
}

# Per-record source attribution (resolvable), carried through the API and UI so
# each exported row is self-describing, not only the dataset-level manifest.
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

# DepEd School IDs are absent from the EBEIS directory extract. These few are
# backfilled from a second official source — the DepEd ESC Participating Schools
# list — matched by exact canonical name; every other record keeps a null ID.
# The ESC list's "Ateneo" (ID 404925) is intentionally NOT applied: two source
# rows could match it, so assigning it would be a guess (preserved as null).
ESC_SOURCE_URL = "https://www.deped.gov.ph/wp-content/uploads/ESC-Participating-School.pdf"
VERIFIED_DEPED_IDS = {
    "Arturo Eustaquio Memorial Science High School": "404923",
    "Bethany Child Development Center": "404926",
}

# Verified website corrections for the CHED source. The raw WEBSITE ADDRESS
# column links to destinations that are not the named institution. A confirmed
# corrected destination is used; otherwise the website is published as
# unavailable (null). The raw source value is always recorded in data_quality.
WEBSITE_CORRECTIONS = {
    "http://www.icas.com": None,  # icas.com = Institute of Chartered Accountants of Scotland, not this school
    "http://www.ferndale.colleges.com": "https://ferndalecolleges.com",  # CHED HEI directory lists ferndalecolleges.com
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

    Grades are scored with Kindergarten = 0 and Grades 1..12. The band runs
    from `low` to `high`; "K-12" implies the full K-to-12 span even though only
    the number 12 is written. `classification` uses DepEd's standard values;
    "Purely Kindergarten" is a documented extension for kinder-only private
    centers (not an official DepEd class).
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
        # Kindergarten-only centers (no numbered grades in the source string).
        return "Purely Kindergarten", offers

    if offers["elementary"] and offers["junior_high"] and offers["senior_high"]:
        classification = "All Offering (K to 12)"
    elif offers["elementary"] and offers["junior_high"]:
        classification = "ES and JHS (K to 10)"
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


def build_deped(path):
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
    # both names must exist in the source and share the same levels. An
    # unvalidated pair is NOT merged (the source row is kept) so a real school
    # is never silently lost to a stale or mistaken merge entry.
    valid_merges = {}
    for dup, canon in DEPED_MERGES.items():
        dup_row, canon_row = by_name.get(dup), by_name.get(canon)
        if dup_row and canon_row and norm_levels(dup_row["levels"]) == norm_levels(canon_row["levels"]):
            valid_merges[dup] = canon
        else:
            why = "canonical missing" if not canon_row else ("duplicate missing" if not dup_row else "levels differ")
            print(f"WARN: not merging '{dup}' -> '{canon}' ({why}); keeping the source row", file=sys.stderr)

    records = []
    for row in rows:
        name = row["name"]
        if name in valid_merges:
            # Skip; folded into its (validated) canonical record below.
            continue
        classification, offers = classify_levels(row["levels"])
        notes = []
        # Was this the canonical target of a validated merge?
        merged_from = [dup for dup, canon in valid_merges.items() if canon == name]
        if merged_from:
            notes.append(
                "Merged duplicate source entries: "
                + "; ".join(f"'{m}'" for m in [name] + merged_from)
            )
        if "tertiary" in row["levels"].lower():
            notes.append("Source marks a tertiary institution attached.")
        deped_id = VERIFIED_DEPED_IDS.get(name)
        if deped_id:
            notes.append(
                f"DepEd School ID {deped_id} verified from the DepEd ESC Participating "
                f"Schools list ({ESC_SOURCE_URL}); absent from the EBEIS directory extract."
            )
        records.append({
            "id": "deped-" + slugify(name),
            "name": name,
            "sector": row["sector"],
            # Null unless verified from an official source; the EBEIS extract omits it.
            "deped_school_id": deped_id,
            "levels_offered_raw": row["levels"],
            "curricular_classification": classification,
            "offers": offers,
            "address": clean_optional(row["address"]),
            "barangay": None,  # source address is free-text; not parsed to avoid guessing
            "district": None,  # not provided by source
            "website": None,   # not provided by source
            "data_quality": " ".join(notes) or None,
            "source": dict(DEPED_SOURCE),
        })

    records.sort(key=lambda r: (r["sector"], r["name"].lower()))
    return records


def normalize_website(value):
    text = clean_text(value)
    if text is None or text.lower() in MISSING:
        return None
    return text  # kept verbatim; schemes/typos not altered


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
        header = next(reader)
        for raw in reader:
            if not any(cell.strip() for cell in raw):
                continue
            region, name, itype, province, city = (raw[0], raw[1], raw[2], raw[3], raw[4])
            website = raw[5] if len(raw) > 5 else ""
            contact = raw[6] if len(raw) > 6 else ""
            if clean_text(city) != "City of Zamboanga":
                continue  # issue #36 scope: Zamboanga City only
            notes = []
            raw_website = clean_text(website)
            if raw_website in WEBSITE_CORRECTIONS:
                corrected = WEBSITE_CORRECTIONS[raw_website]
                if corrected is None:
                    notes.append(
                        f"Source website '{raw_website}' does not resolve to this "
                        "institution; shown as unavailable."
                    )
                else:
                    notes.append(
                        f"Source website '{raw_website}' corrected to '{corrected}' "
                        "per the CHED HEI directory."
                    )
                site = corrected
            else:
                site = normalize_website(website)
            records.append({
                "id": "ched-" + slugify(name),
                "name": name.strip(),
                "institution_type": itype.strip(),  # SUC | LUC | OGS | Private
                "municipality": "City of Zamboanga",
                "province_as_listed": clean_optional(province),
                "website": site,
                "contact_numbers": normalize_contacts(contact),
                "data_quality": " ".join(notes) or None,
                "source": dict(CHED_SOURCE),
            })
    records.sort(key=lambda r: r["name"].lower())
    return records


def main():
    deped_tsv, ched_csv, out_dir = sys.argv[1], sys.argv[2], sys.argv[3]
    basic = build_deped(deped_tsv)
    higher = build_ched(ched_csv)

    with open(f"{out_dir}/schools-basic-education.json", "w", encoding="utf-8") as fh:
        json.dump(basic, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    with open(f"{out_dir}/schools-higher-education.json", "w", encoding="utf-8") as fh:
        json.dump(higher, fh, ensure_ascii=False, indent=2)
        fh.write("\n")

    # Summary to stderr for the build log.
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
        "basic_classifications": classes,
        "higher_total": len(higher),
        "higher_types": types,
    }, indent=2))


if __name__ == "__main__":
    main()
