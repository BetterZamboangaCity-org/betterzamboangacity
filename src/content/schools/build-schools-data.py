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

    records = []
    for row in rows:
        name = row["name"]
        if name in DEPED_MERGES:
            # Skip; folded into its canonical record below.
            continue
        classification, offers = classify_levels(row["levels"])
        notes = []
        # Was this the canonical target of a merge?
        merged_from = [dup for dup, canon in DEPED_MERGES.items() if canon == name]
        if merged_from:
            notes.append(
                "Merged duplicate source entries: "
                + "; ".join(f"'{m}'" for m in [name] + merged_from)
            )
        if "tertiary" in row["levels"].lower():
            notes.append("Source marks a tertiary institution attached.")
        records.append({
            "id": "deped-" + slugify(name),
            "name": name,
            "sector": row["sector"],
            "deped_school_id": None,  # not present in the provided EBEIS extract
            "levels_offered_raw": row["levels"],
            "curricular_classification": classification,
            "offers": offers,
            "address": clean_optional(row["address"]),
            "barangay": None,  # source address is free-text; not parsed to avoid guessing
            "district": None,  # not provided by source
            "website": None,   # not provided by source
            "data_quality": " ".join(notes) or None,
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
            records.append({
                "id": "ched-" + slugify(name),
                "name": name.strip(),
                "institution_type": itype.strip(),  # SUC | LUC | OGS | Private
                "municipality": "City of Zamboanga",
                "province_as_listed": clean_optional(province),
                "website": normalize_website(website),
                "contact_numbers": normalize_contacts(contact),
                "data_quality": None,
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
