"""
Merge the 3 missing-state scrape into the current blood-bank dataset.

Reads:
  D:\\CEP\\results_missing_states_polished.csv     (3-state National Blood Registry scrape)

Appends to:
  D:\\CEP\\CEP\\lifelink-app\\data\\raw\\blood_banks_cleaned-Blood Banks.csv
  D:\\CEP\\CEP\\lifelink-app\\data\\raw\\blood_banks_cleaned-Source Data.csv

The new file has a different schema (single `Blood_Center` blob) so we
parse each row into the 20-column shape the rest of the pipeline expects.

The new file's columns are:
  Selected_State_UT, SNo, Blood_Center, Category, Availability,
  Last_Updated, Type

Target schema (current CSV):
  State/UT, Record No., Blood Center Name, Full Address, Phone, Fax, Email,
  Category, Facility Type, Last Updated, Availability Status, A+ Units,
  A- Units, B+ Units, B- Units, AB+ Units, AB- Units, O+ Units, O- Units,
  Availability Source Text

Run:
  python scripts/merge_missing_states.py
"""

from __future__ import annotations

import csv
import re
import sys
from pathlib import Path
from datetime import datetime, timezone

# -----------------------------------------------------------------------------
# Paths
# -----------------------------------------------------------------------------
NEW_CSV = Path(r"D:\CEP\results_missing_states_polished.csv")
CURRENT_CSV = Path(r"D:\CEP\CEP\lifelink-app\data\raw\blood_banks_cleaned-Blood Banks.csv")
SOURCE_CSV = Path(r"D:\CEP\CEP\lifelink-app\data\raw\blood_banks_cleaned-Source Data.csv")

# -----------------------------------------------------------------------------
# Parsing helpers
# -----------------------------------------------------------------------------
PHONE_RE = re.compile(r"phone\s*[:\s]+([^,\n]+?)(?=,\s*fax|,\s*email|,\s*-\s*$|\n|$)", re.I)
FAX_RE = re.compile(r"fax\s*[:\s]+([^,\n]+?)(?=,\s*email|,\s*-\s*$|\n|$)", re.I)
EMAIL_RE = re.compile(r"email\s*[:\s]+([A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,})", re.I)
PIN_RE = re.compile(r"(?<!\d)\d{6}(?!\d)")

# Inventory token: e.g. "A+Ve : 5", "B-Ve : 12", "A +ve : 7" (with space), or "A+: 5"
INV_RE = re.compile(r"([ABO])\s*([+-])\s*V?e?\s*[:\s]+(\d+)", re.I)

# Label normalization for the new Category column
CATEGORY_MAP: dict[str, str] = {
    "Government": "Government",
    "Govt.": "Government",
    "GOVT": "Government",
    "GOVT.": "Government",
    "Charity": "Charity",
    "Charitable": "Charity",
    "Charitable/Vol": "Charity",
    "Private": "Private",
    "Red Cross": "Charity",
}


def normalize_category(raw: str) -> str:
    if not raw:
        return ""
    return CATEGORY_MAP.get(raw.strip(), raw.strip() or "")


def parse_phone(raw: str) -> str:
    """Take the raw Phone: blob and return a clean phone string.

    Many entries contain multiple numbers separated by '/'. We return the
    full string (preserves landline STD codes like '0361-2347700/01/02/03'),
    then extract a 10-digit mobile for downstream code if needed.
    """
    if not raw:
        return ""
    return raw.strip().rstrip(",").strip()


def parse_inventory(avail: str) -> dict[str, str]:
    """Return dict of {'A+ Units': '5', ...} for the 8 blood-group columns."""
    out = {
        "A+ Units": "",
        "A- Units": "",
        "B+ Units": "",
        "B- Units": "",
        "AB+ Units": "",
        "AB- Units": "",
        "O+ Units": "",
        "O- Units": "",
    }
    if not avail or avail.strip().lower() == "not available":
        return out
    # Match the blood-group tokens; case-insensitive but preserve group
    matches = INV_RE.findall(avail)
    for group, sign, count in matches:
        key = f"{group.upper()}{sign} Units"
        if key in out:
            out[key] = str(count)
    return out


# Known district -> state pairs for Andhra Pradesh where the new scraper
# has the district name but our state lookup needs the city/town as fallback.
# We don't need this for state extraction (state is the first column).
# We use the comma-trailer convention: "... City, District, State, Phone:..., ..."
# Sometimes the address omits the state, but our row has Selected_State_UT.
# So we just need: name, address (everything before "City, District, State"),
# city (the token before district), district (the token before state).

def parse_blob(state: str, blob: str) -> dict[str, str]:
    """Split a Blood_Center blob into name, address, city, district, phone, fax, email.

    Blob shape (typical):
      "<name>, <addr details>, <city>, <district>, <state>, Phone: <p>, Fax: <f>, Email: <e>"
    Or, when no contact:
      "<name>, <addr details>, <city>, <district>, <state>, -"

    Sometimes the city is glued into the name (no separate city token):
      "<name Rajahmundry>, <district>, <state>"
    """
    if not blob:
        return {
            "name": "", "address": "", "city": "", "district": "",
            "phone": "", "fax": "", "email": "",
        }

    # Pull out the contact triplet first; everything before "Phone:" is the address blob.
    phone_m = PHONE_RE.search(blob)
    fax_m = FAX_RE.search(blob)
    email_m = EMAIL_RE.search(blob)

    phone = parse_phone(phone_m.group(1)) if phone_m else ""
    fax = fax_m.group(1).strip().rstrip(",").strip() if fax_m else ""
    email = email_m.group(1).strip() if email_m else ""

    # Strip out the contact fields and trailing ",-" markers.
    addr_blob = blob
    cut = re.search(r"phone\s*[:\s]", addr_blob, re.I)
    if cut:
        addr_blob = addr_blob[: cut.start()].rstrip(" ,")
    addr_blob = re.sub(r"[,\s]*-\s*$", "", addr_blob).strip()

    # Tokenize on commas.
    parts = [p.strip() for p in addr_blob.split(",") if p.strip()]
    if len(parts) < 2:
        return {
            "name": addr_blob, "address": addr_blob, "city": "", "district": "",
            "phone": phone, "fax": fax, "email": email,
        }

    # Strategy: use the row's state column to locate the state token in `parts`.
    # The state can appear as the last token, or as a substring of the last 1-2
    # tokens (e.g. "Andaman and Nicobar Islands" or "Jammu and Kashmir").
    state_norm = state.strip().lower()
    state_idx = -1
    for end_idx in (len(parts) - 1, len(parts) - 2):
        if end_idx < 0:
            continue
        tail = " ".join(parts[end_idx:end_idx + 1]).strip().lower()
        if state_norm == tail or state_norm in tail or tail in state_norm:
            state_idx = end_idx
            break

    if state_idx == -1:
        # State not found -- use last token as fallback state placeholder, treat
        # second-to-last as district, third-to-last as city.
        if len(parts) >= 3:
            city = parts[-3]
            district = parts[-2]
            addr_parts = parts[:-3]
        elif len(parts) == 2:
            city = ""
            district = parts[-2]
            addr_parts = parts[:-2]
        else:
            city = district = ""
            addr_parts = parts
    else:
        if state_idx == 0:
            # state is the first token -- pathological, just treat whole thing as name
            return {
                "name": addr_blob, "address": addr_blob, "city": "", "district": "",
                "phone": phone, "fax": fax, "email": email,
            }
        # District = parts[state_idx - 1]
        district = parts[state_idx - 1]
        if state_idx <= 2:
            # Only 1-2 parts before state. The first part is the name; the city
            # is either parts[1] (when state_idx==2) or embedded in parts[0]
            # (when state_idx==1). In both cases the address blob has no
            # separate street token, so we just rebuild the address as
            # "<name>, <district>, <state>". The geocoder can pull the city
            # out from the name if it's a known city name.
            name = parts[0]
            city = parts[state_idx - 1] if state_idx == 2 else ""
            address = ", ".join([p for p in [name, district, state] if p])
            return {
                "name": name,
                "address": address,
                "city": city,
                "district": district,
                "phone": phone, "fax": fax, "email": email,
            }
        # state_idx >= 3: normal 5+-token case
        city = parts[state_idx - 2]
        addr_parts = parts[:state_idx - 2]

    # The first token of addr_parts is the name. The rest is street/address.
    if addr_parts:
        name = addr_parts[0].strip()
        street = ", ".join(addr_parts[1:]).strip() if len(addr_parts) > 1 else ""
    else:
        name = ""
        street = ""

    # If the name token ends with the city name (city glued in), strip it.
    # Example: "Dhanwantani Voluntary Blood Bank Rajahmundry" + city="Rajahmundry"
    if name and city and name.lower().endswith(city.lower()):
        # Don't strip -- the city is genuinely part of the name in some cases.
        # Leave the name as-is; the geocoder will use the Full Address which
        # still has the city appended.
        pass

    # Build the Full Address in the same shape as the existing dataset:
    #   "<street/landmark>, <city>, <district>, <state>"
    address_parts: list[str] = []
    if street:
        address_parts.append(street)
    if city:
        address_parts.append(city)
    if district and district != city:
        address_parts.append(district)
    if state:
        address_parts.append(state)
    address = ", ".join(address_parts)

    return {
        "name": name,
        "address": address,
        "city": city,
        "district": district,
        "phone": phone,
        "fax": fax,
        "email": email,
    }


# -----------------------------------------------------------------------------
# Main
# -----------------------------------------------------------------------------
def main() -> int:
    if not NEW_CSV.exists():
        print(f"ERROR: missing new CSV: {NEW_CSV}", file=sys.stderr)
        return 2
    if not CURRENT_CSV.exists():
        print(f"ERROR: missing current CSV: {CURRENT_CSV}", file=sys.stderr)
        return 2

    print(f"[{datetime.now(tz=timezone.utc).isoformat(timespec='seconds')}] "
          f"loading new CSV: {NEW_CSV}")
    with NEW_CSV.open("r", encoding="utf-8-sig", newline="") as f:
        rdr = csv.DictReader(f)
        new_rows = list(rdr)
    print(f"  new rows: {len(new_rows):,}")

    # Read current CSV to determine schema + max record no.
    print(f"  loading current CSV: {CURRENT_CSV}")
    with CURRENT_CSV.open("r", encoding="utf-8-sig", newline="") as f:
        rdr = csv.DictReader(f)
        current_rows = list(rdr)
        fieldnames = rdr.fieldnames or []
    print(f"  current rows: {len(current_rows):,}")

    # Determine starting record number for the new rows
    max_recno = 0
    for r in current_rows:
        try:
            n = int(r.get("Record No.") or 0)
            if n > max_recno:
                max_recno = n
        except (ValueError, TypeError):
            pass
    print(f"  current max Record No.: {max_recno}")

    # Translate each new row
    translated: list[dict] = []
    parse_failures = 0
    for i, nr in enumerate(new_rows, start=1):
        state = (nr.get("Selected_State_UT") or "").strip()
        blob = nr.get("Blood_Center") or ""
        parsed = parse_blob(state, blob)

        inv = parse_inventory(nr.get("Availability") or "")
        category = normalize_category(nr.get("Category") or "")
        facility_type = (nr.get("Type") or "").strip()
        last_updated = (nr.get("Last_Updated") or "").strip()
        avail_status = ""
        avail_text = (nr.get("Availability") or "").strip()
        if avail_text and avail_text.lower() != "not available":
            avail_status = "Available"
        else:
            avail_status = "Not Available"

        # Pull a 6-digit pincode from the address blob if present
        pin = ""
        pin_m = PIN_RE.search(blob)
        if pin_m:
            pin = pin_m.group(0)

        # The merge produces a row in the EXACT 20-column shape of the
        # current CSV. The geocoder and enricher will populate `city`,
        # `district`, `pincode` from the Full Address string downstream,
        # so we don't duplicate them here.
        new_row = {
            "State/UT": state,
            "Record No.": str(max_recno + i),
            "Blood Center Name": parsed["name"],
            "Full Address": parsed["address"],
            "Phone": parsed["phone"],
            "Fax": parsed["fax"],
            "Email": parsed["email"],
            "Category": category,
            "Facility Type": facility_type,
            "Last Updated": last_updated,
            "Availability Status": avail_status,
            "A+ Units": inv["A+ Units"],
            "A- Units": inv["A- Units"],
            "B+ Units": inv["B+ Units"],
            "B- Units": inv["B- Units"],
            "AB+ Units": inv["AB+ Units"],
            "AB- Units": inv["AB- Units"],
            "O+ Units": inv["O+ Units"],
            "O- Units": inv["O- Units"],
            "Availability Source Text": avail_text,
        }

        # Sanity: name must be non-empty
        if not parsed["name"]:
            parse_failures += 1
        translated.append(new_row)

    print(f"  translated: {len(translated):,}")
    print(f"  parse failures (empty name): {parse_failures}")
    by_state: dict[str, int] = {}
    for r in translated:
        by_state[r["State/UT"]] = by_state.get(r["State/UT"], 0) + 1
    for s, c in sorted(by_state.items()):
        print(f"    {s}: {c}")
    inv_populated = sum(1 for r in translated if r["A+ Units"] or r["O+ Units"] or r["B+ Units"])
    print(f"  records with parsed inventory: {inv_populated}")

    # Append to both data/raw/ files
    out_rows = current_rows + translated
    print(f"\n  writing merged CSV: {CURRENT_CSV} ({len(out_rows):,} rows)")
    with CURRENT_CSV.open("w", encoding="utf-8", newline="") as f:
        wr = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        wr.writeheader()
        wr.writerows(out_rows)

    if SOURCE_CSV.exists():
        # Keep the Source Data file in sync (same content) so any consumer
        # reading either path sees the same dataset.
        with SOURCE_CSV.open("w", encoding="utf-8", newline="") as f:
            wr = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
            wr.writeheader()
            wr.writerows(out_rows)
        print(f"  also wrote: {SOURCE_CSV}")

    print(f"\n[ok] merge complete. {len(translated):,} new records, {len(out_rows):,} total.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
