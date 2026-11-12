"""
Build public/data/blood_banks.json from the enriched CSV.

Reads:
  C:\\Users\\DELL\\Downloads\\blood_banks_verified_enriched.csv
  (produced by scripts/enrich_blood_banks.py)

Writes:
  D:\\CEP\\CEP\\lifelink-app\\public\\data\\blood_banks.json

Shape produced (matches the existing JSON the app already consumes):
  {
    "metadata": {
      totalRecords, totalStates, totalDistricts, totalCities,
      generatedAt, validCoordinatesCount, unplottableCoordinatesCount,
      verifiedMatches, sourceDataset
    },
    "stateStats": {
      "<State>": { name, totalBanks, districtCount, districts[],
                   cityCount, cities[], componentCount, apheresisCount,
                   validCoordsCount }
    },
    "bloodBanks": [
      { id, name, state, district, city, address, pincode,
        contactNo, mobile, helpline, fax, email, website,
        nodalOfficer, contactNodal, mobileNodal, emailNodal, qualNodal,
        category, hasComponent, hasApheresis, serviceTime, licenseNum,
        lat, lng, isValidCoord,
        inventory: { aPos, aNeg, bPos, bNeg, abPos, abNeg, oPos, oNeg,
                     lastUpdated, availabilityStatus, sourceText },
        matchStatus, matchScore
      },
      ...
    ]
  }

For verified-matched records, the legacy-derived fields (state, district,
city, address, pincode, contactNo, mobile, helpline, email, website,
nodalOfficer, licenseNum, serviceTime, hasComponent, hasApheresis,
category, lat, lng) are populated. For unmatched records those fields are
left blank except where we can derive them directly from the new CSV
(category normalization, address kept as `Full Address`).
"""

from __future__ import annotations

import csv
import json
import re
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

# -----------------------------------------------------------------------------
# Paths
# -----------------------------------------------------------------------------
ENRICHED_CSV = Path(r"C:\Users\DELL\Downloads\blood_banks_verified_enriched.csv")
OUTPUT_JSON = Path(r"D:\CEP\CEP\lifelink-app\public\data\blood_banks.json")

# -----------------------------------------------------------------------------
# Category normalization (new -> legacy values)
# -----------------------------------------------------------------------------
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


# -----------------------------------------------------------------------------
# Helpers
# -----------------------------------------------------------------------------
def to_bool(raw: str) -> bool:
    if not raw:
        return False
    return str(raw).strip().lower() in ("true", "yes", "y", "1")


def to_int_or_none(raw: str):
    if not raw:
        return None
    s = str(raw).strip()
    if not s:
        return None
    try:
        return int(s)
    except ValueError:
        try:
            return int(float(s))
        except ValueError:
            return None


def to_float_or_none(raw: str):
    if not raw:
        return None
    s = str(raw).strip()
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def is_real_coord(lat, lng) -> bool:
    """True if both are non-None and non-zero."""
    if lat is None or lng is None:
        return False
    if lat == 0 or lng == 0:
        return False
    if not (-90 <= lat <= 90) or not (-180 <= lng <= 180):
        return False
    return True


def extract_city_district_from_address(address: str, state: str) -> tuple[str, str]:
    """Best-effort city+district extraction from a comma-separated address.

    The legacy dataset already has explicit city/district columns, so this
    helper is only used for the rows that the enricher couldn't match to
    legacy (notably the 504 new rows from the 3-state merge). For those
    rows we only have a `Full Address` string like:
        "Piduguralla DR NO 16-..., GUNTUR ROAD, ..., PIDU, Piduguralla, Palnadu, Andhra Pradesh"
    We return (city, district). The state token in the address matches the
    row's state column; the city is two tokens before the state and the
    district is one token before the state.

    Returns ("", "") for the city when the parsed "city" looks suspicious
    (too long, contains digits, or doesn't look like a place name). This
    prevents the state-stats panel from filling with garbage like
    "1 Town" or "(A Unit of ...)" which the comma splitter sometimes produces
    when the address has only 2-3 tokens.
    """
    if not address:
        return ("", "")
    parts = [p.strip() for p in address.split(",") if p.strip()]
    if len(parts) < 2:
        return ("", "")
    state_norm = (state or "").strip().lower()
    # Find the position of the state token. Allow multi-word state names.
    state_idx = -1
    for end_idx in (len(parts) - 1, len(parts) - 2):
        if end_idx < 0:
            continue
        tail = " ".join(parts[end_idx:end_idx + 1]).strip().lower()
        if state_norm and (state_norm == tail or state_norm in tail or tail in state_norm):
            state_idx = end_idx
            break
    if state_idx == -1 or state_idx < 1:
        return ("", "")

    district = parts[state_idx - 1].strip()
    # Only trust the city when the address has enough tokens. The typical
    # shape is "name, street, street, city, district, state" -- 6 tokens.
    # With only 5 tokens the city is ambiguous (could be the second of
    # two street tokens), so we leave it blank rather than pollute stats.
    if state_idx >= 3:
        city = parts[state_idx - 2].strip()
    else:
        city = ""

    # Filter suspicious "city" values: too long, looks like a sentence,
    # contains parens or "unit of" / "a unit of", or is purely digits.
    if city:
        city_low = city.lower()
        if (len(city) > 40
            or "unit of" in city_low
            or "a unit" in city_low
            or city.startswith("(")
            or city.endswith(")")
            or (any(c.isdigit() for c in city) and " " not in city)
            or city_low == state_norm
            or city_low in ("assam", "andhra pradesh", "arunachal pradesh")
            or city_low.startswith("hospital")
            or city_low.startswith("building")
            or city_low.startswith("beside")
            or city_low.startswith("near ")
            or city_low.startswith("opp")
            or city_low.startswith("behind")
            or city_low.startswith("opposite")
            or "floor" in city_low
            or "complex" in city_low
            or "colony" in city_low
            or "tower" in city_low
            or "premises" in city_low
            or "blood bank" in city_low
            or "blood centre" in city_low
            or "blood center" in city_low
            or "and dist-" in city_low
            or "p.o" in city_low
            or "vill" in city_low
            or city_low == "amc roa"
            or "theater" in city_low
            or "theatre" in city_low
            or "town" == city_low.split()[-1] and any(c.isdigit() for c in city)):
            city = ""

    # Same filter for district
    if district:
        d_low = district.lower()
        if (len(district) > 40
            or d_low == state_norm
            or "hospital" in d_low
            or "complex" in d_low):
            district = ""

    return (city, district)


# -----------------------------------------------------------------------------
# Main builder
# -----------------------------------------------------------------------------
def main() -> int:
    if not ENRICHED_CSV.exists():
        print(f"ERROR: missing enriched CSV: {ENRICHED_CSV}", file=sys.stderr)
        return 2

    print(f"[{datetime.now(tz=timezone.utc).isoformat(timespec='seconds')}] "
          f"loading enriched CSV: {ENRICHED_CSV}")
    with ENRICHED_CSV.open("r", encoding="utf-8", newline="") as f:
        rdr = csv.DictReader(f)
        rows = list(rdr)
    print(f"  rows: {len(rows):,}")

    blood_banks: list[dict] = []
    state_agg: dict[str, dict] = defaultdict(lambda: {
        "name": "",
        "_districts": set(),
        "_cities": set(),
        "_total": 0,
        "_component": 0,
        "_apheresis": 0,
        "_validCoords": 0,
    })

    valid_coords = 0
    unplottable = 0
    verified_count = 0

    for i, r in enumerate(rows, start=1):
        # Coordinates (only if legacy-verified, otherwise 0)
        lat = to_float_or_none(r.get("lat", ""))
        lng = to_float_or_none(r.get("lng", ""))
        valid = is_real_coord(lat, lng)
        if valid:
            valid_coords += 1
        else:
            # treat as unplottable; ensure the JSON carries 0/0
            lat = None
            lng = None
            unplottable += 1

        # Match status (informational)
        match_status = (r.get("legacy_match_status") or "").strip()
        if match_status.startswith("verified"):
            verified_count += 1

        # Inventory: live blood-group unit counts from the new CSV
        inventory = {
            "aPos": to_int_or_none(r.get("A+ Units", "")),
            "aNeg": to_int_or_none(r.get("A- Units", "")),
            "bPos": to_int_or_none(r.get("B+ Units", "")),
            "bNeg": to_int_or_none(r.get("B- Units", "")),
            "abPos": to_int_or_none(r.get("AB+ Units", "")),
            "abNeg": to_int_or_none(r.get("AB- Units", "")),
            "oPos": to_int_or_none(r.get("O+ Units", "")),
            "oNeg": to_int_or_none(r.get("O- Units", "")),
            "lastUpdated": (r.get("Last Updated") or "").strip(),
            "availabilityStatus": (r.get("Availability Status") or "").strip(),
            "sourceText": (r.get("Availability Source Text") or "").strip(),
        }

        # Category: prefer legacy value (cleaner), fall back to new CSV normalized
        legacy_cat = (r.get("category") or "").strip()
        new_cat = (r.get("Category") or "").strip()
        category = legacy_cat or normalize_category(new_cat)

        # State: prefer legacy (cleaner), fall back to current
        legacy_state = (r.get("state") or "").strip()
        cur_state = (r.get("State/UT") or "").strip()
        state = legacy_state or cur_state

        # Address: prefer legacy structured address, fall back to current Full Address
        legacy_address = (r.get("address") or "").strip()
        cur_address = (r.get("Full Address") or "").strip()
        address = legacy_address or cur_address

        # Build bank record in the EXACT shape the app expects
        # For records that weren't matched to legacy, fall back to parsing
        # city/district from the Full Address string.
        district_legacy = (r.get("district") or "").strip()
        city_legacy = (r.get("city") or "").strip()
        if not (district_legacy and city_legacy):
            addr_fallback = (r.get("Full Address") or "").strip()
            city_from_addr, district_from_addr = extract_city_district_from_address(addr_fallback, state)
            if not city_legacy:
                city_legacy = city_from_addr
            if not district_legacy:
                district_legacy = district_from_addr

        bank = {
            "id": i,
            "name": (r.get("Blood Center Name") or "").strip(),
            "state": state,
            "district": district_legacy,
            "city": city_legacy,
            "address": address,
            "pincode": (r.get("pincode") or "").strip(),
            "contactNo": (r.get("contactNo") or r.get("Phone") or "").strip(),
            "mobile": (r.get("mobile") or "").strip(),
            "helpline": (r.get("helpline") or "").strip(),
            "fax": (r.get("Fax") or "").strip(),
            "email": (r.get("Email") or "").strip(),
            "website": (r.get("website") or "").strip(),
            "nodalOfficer": (r.get("nodalOfficer") or "").strip(),
            "contactNodal": "",
            "mobileNodal": "",
            "emailNodal": "",
            "qualNodal": "",
            "category": category,
            "hasComponent": to_bool(r.get("hasComponent", "")),
            "hasApheresis": to_bool(r.get("hasApheresis", "")),
            "serviceTime": (r.get("serviceTime") or "").strip(),
            "licenseNum": (r.get("licenseNum") or "").strip(),
            "lat": lat if lat is not None else 0,
            "lng": lng if lng is not None else 0,
            "isValidCoord": valid,
            "facilityType": (r.get("Facility Type") or "").strip(),
            "inventory": inventory,
            "matchStatus": match_status,
            "matchScore": to_float_or_none(r.get("legacy_match_score", "")) or 0,
        }
        blood_banks.append(bank)

        # State aggregation: use a title-cased key for dedup so "CHITTOOR" and
        # "Chittoor" don't get counted as two separate districts.
        sa = state_agg[state]
        sa["name"] = state
        sa["_total"] += 1
        if bank["district"]:
            sa["_districts"].add(bank["district"].strip().title())
        if bank["city"]:
            sa["_cities"].add(bank["city"].strip().title())
        if bank["hasComponent"]:
            sa["_component"] += 1
        if bank["hasApheresis"]:
            sa["_apheresis"] += 1
        if valid:
            sa["_validCoords"] += 1

    # Finalize stateStats (drop leading-underscore keys, sort the lists)
    state_stats: dict[str, dict] = {}
    total_districts: set[str] = set()
    total_cities: set[str] = set()
    for sname, sa in state_agg.items():
        districts = sorted(sa["_districts"])
        cities = sorted(sa["_cities"])
        total_districts.update(districts)
        total_cities.update(cities)
        state_stats[sname] = {
            "name": sname,
            "totalBanks": sa["_total"],
            "districtCount": len(districts),
            "districts": districts,
            "cityCount": len(cities),
            "cities": cities,
            "componentCount": sa["_component"],
            "apheresisCount": sa["_apheresis"],
            "validCoordsCount": sa["_validCoords"],
        }

    metadata = {
        "totalRecords": len(blood_banks),
        "totalStates": len(state_stats),
        "totalDistricts": len(total_districts),
        "totalCities": len(total_cities),
        "generatedAt": datetime.now(tz=timezone.utc).isoformat(timespec="seconds"),
        "validCoordinatesCount": valid_coords,
        "unplottableCoordinatesCount": unplottable,
        "verifiedMatches": verified_count,
        "sourceDataset": "National Blood Registry 2026-09 (current) + 2025 (legacy enrichment)",
    }

    payload = {
        "metadata": metadata,
        "stateStats": state_stats,
        "bloodBanks": blood_banks,
    }

    # Write
    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT_JSON.open("w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    # Report
    size_mb = OUTPUT_JSON.stat().st_size / (1024 * 1024)
    print()
    print(f"[ok] wrote {OUTPUT_JSON}")
    print(f"  size: {size_mb:.2f} MB")
    print(f"  total records: {metadata['totalRecords']:,}")
    print(f"  states: {metadata['totalStates']}")
    print(f"  districts: {metadata['totalDistricts']}")
    print(f"  cities: {metadata['totalCities']}")
    print(f"  with real coordinates: {metadata['validCoordinatesCount']:,} "
          f"({100*metadata['validCoordinatesCount']/metadata['totalRecords']:.1f}%)")
    print(f"  unplottable: {metadata['unplottableCoordinatesCount']:,}")
    print(f"  verified legacy matches: {metadata['verifiedMatches']:,}")
    print()
    print("  top 5 states by total banks:")
    top5 = sorted(state_stats.values(), key=lambda s: -s["totalBanks"])[:5]
    for s in top5:
        print(f"    {s['name']:30s} total={s['totalBanks']:>4d}  "
              f"mappable={s['validCoordsCount']:>4d}  "
              f"cities={s['cityCount']:>3d}  "
              f"districts={s['districtCount']:>3d}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
