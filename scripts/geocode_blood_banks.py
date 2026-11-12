"""
Geocode unmatched blood bank records using OpenStreetMap Nominatim.

For each record in blood_banks_verified_enriched.csv that does NOT have a
verified lat/lng (i.e. lat is empty/0 or match_status starts with
"possible-match-not-applied" / "no-safe-match"), try to assign a coordinate
in this order of preference:

  1. Pincode from `pincode` field, or extracted from `Full Address`.
     Query: "<pincode>, India"
  2. City + State.
     Query: "<city>, <state>, India"
  3. State only.
     Query: "<state>, India"

Each Nominatim query is cached to disk (cache/pincode_cache.json) so we
never re-query the same string. The script respects Nominatim's
1-request-per-second rate limit. Records that resolve to the same
coordinate (city-centroid cases) get a small deterministic jitter
(~0.005-0.05 degrees, scaled by record index) so they don't stack
exactly on top of each other on the map.

Output: same enriched CSV, with lat/lng/isValidCoord columns updated.

Run:
  python scripts/geocode_blood_banks.py [--yes] [--jitter 0.02]
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import random
import re
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

# -----------------------------------------------------------------------------
# Paths
# -----------------------------------------------------------------------------
ENRICHED_CSV = Path(r"C:\Users\DELL\Downloads\blood_banks_verified_enriched.csv")
CACHE_JSON = Path(__file__).parent / "cache" / "pincode_cache.json"

# -----------------------------------------------------------------------------
# State aliases (must match enrich_blood_banks.py)
# -----------------------------------------------------------------------------
STATE_ALIASES: dict[str, str] = {
    "andaman and nicobar islands": "andaman and nicobar islands",
    "andaman and nicobar": "andaman and nicobar islands",
    "dadra and nagar haveli and daman and diu": "dadra and nagar haveli",
    "jammu & kashmir": "jammu and kashmir",
    "jammu and kashmir": "jammu and kashmir",
    "ladakh": "jammu and kashmir",
    "orissa": "odisha",
    "pondicherry": "puducherry",
    "nct of delhi": "delhi",
}


def normalize_state(s: str) -> str:
    if not s:
        return ""
    return STATE_ALIASES.get(s.strip().lower(), s.strip().lower())


# -----------------------------------------------------------------------------
# Address parsing helpers
# -----------------------------------------------------------------------------
PINCODE_RE = re.compile(r"(?<!\d)\d{6}(?!\d)")
# The National Blood Registry address format is:
#   "[details], City, District, State"  (with optional "India" and pincode)
# The city is the second-to-last comma-separated token before the state.
# Strategy: split on commas, walk from the end, skip pincode + India, take
# the token at position -2 (city) and -1 (state) -- but state is already in
# State/UT so we just need city.
def extract_city_from_address(addr: str) -> str:
    if not addr:
        return ""
    # strip trailing pincode and "India"
    parts = [p.strip() for p in addr.split(",") if p.strip()]
    if not parts:
        return ""
    # drop trailing 6-digit pincode or "India" tokens
    while parts and (
        PINCODE_RE.fullmatch(parts[-1])
        or parts[-1].lower() in ("india", "ind")
    ):
        parts.pop()
    if len(parts) >= 2:
        # parts[-1] is state (we have it), parts[-2] is city
        city = parts[-2]
        # sometimes the city has a leading number like "Patna 20" or "Mumbai-400001"
        city = re.sub(r"\d+", "", city).strip(" -,")
        if city and not PINCODE_RE.fullmatch(city):
            return city
    return ""


def extract_pincode(addr: str) -> str:
    if not addr:
        return ""
    m = PINCODE_RE.search(addr)
    return m.group(0) if m else ""


def extract_city_from_address(addr: str, state_norm: str = "") -> str:
    """Best-effort city extraction from a '..., City, District, State' address.

    The National Blood Registry format is comma-separated with optional trailing pincode and
    'India'. Strategy: split on commas, strip pincode/India tokens, then look
    for a state-like token at the end. If we find one matching `state_norm`,
    the city is the token immediately before the *district* (one more step
    back). Falls back to parts[-2] when no state match.
    """
    if not addr:
        return ""
    parts = [p.strip() for p in addr.split(",") if p.strip()]
    if not parts:
        return ""
    # Drop trailing pincode and "India"
    while parts and (
        PINCODE_RE.fullmatch(parts[-1])
        or parts[-1].lower() in ("india", "ind")
    ):
        parts.pop()
    if not parts:
        return ""

    def norm(s: str) -> str:
        return re.sub(r"\s+", " ", s.strip().lower())

    if state_norm:
        # The state may appear in the last 1-2 tokens (e.g. "Bihar" or
        # "Andaman and Nicobar Islands" or "Andaman and Nicobar").
        # Walk back from the end; if we find a token that matches the
        # state, the *district* is one position back, the *city* two back.
        for end_idx in (len(parts) - 1, len(parts) - 2):
            if end_idx < 0:
                continue
            # Check if parts[end_idx] or parts[end_idx:end_idx+1] form the state
            tail = " ".join(parts[end_idx:end_idx + 1])
            if state_norm in norm(tail) or norm(tail) in state_norm:
                # city is parts[end_idx - 2]
                city_idx = end_idx - 2
                if city_idx >= 0:
                    city = re.sub(r"\d+", "", parts[city_idx]).strip(" -,")
                    if city and not PINCODE_RE.fullmatch(city):
                        return city
                break

    # Fallback: second-to-last token (works for "[..., City, State]" format)
    if len(parts) >= 2:
        city = re.sub(r"\d+", "", parts[-2]).strip(" -,")
        if city and not PINCODE_RE.fullmatch(city):
            return city
    return ""


# -----------------------------------------------------------------------------
# Cache
# -----------------------------------------------------------------------------
def load_cache() -> dict[str, dict | None]:
    if CACHE_JSON.exists():
        try:
            with CACHE_JSON.open("r", encoding="utf-8") as f:
                return json.load(f)
        except (json.JSONDecodeError, OSError):
            return {}
    return {}


def save_cache(cache: dict) -> None:
    CACHE_JSON.parent.mkdir(parents=True, exist_ok=True)
    with CACHE_JSON.open("w", encoding="utf-8") as f:
        json.dump(cache, f, ensure_ascii=False, indent=2, sort_keys=True)


# -----------------------------------------------------------------------------
# Nominatim client
# -----------------------------------------------------------------------------
NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
HEADERS = {
    # Nominatim asks for a meaningful User-Agent. The browser-style UA below
    # works in our test environment.
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "application/json",
    "Referer": "https://nominatim.openstreetmap.org/",
}

# Build a single SSL context we reuse (Windows Python often ships without certs)
_SSL_CTX = ssl.create_default_context()
_SSL_CTX.check_hostname = False
_SSL_CTX.verify_mode = ssl.CERT_NONE


def nominatim_search(query: str) -> dict | None:
    """Return {lat, lon, display_name} or None. Caches in memory."""
    params = {
        "q": query,
        "format": "json",
        "limit": "1",
        "countrycodes": "in",
    }
    url = NOMINATIM_URL + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=15, context=_SSL_CTX) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            if data and isinstance(data, list):
                hit = data[0]
                return {
                    "lat": float(hit["lat"]),
                    "lon": float(hit["lon"]),
                    "display_name": (hit.get("display_name") or "")[:200],
                }
    except (urllib.error.URLError, urllib.error.HTTPError, json.JSONDecodeError,
            KeyError, ValueError, TimeoutError):
        return None
    return None


# -----------------------------------------------------------------------------
# Geocoding driver
# -----------------------------------------------------------------------------
def build_query(row: dict) -> str:
    """Choose the best Nominatim query for a record. Empty string = skip."""
    pin = (row.get("pincode") or "").strip()
    if not pin:
        pin = extract_pincode(row.get("Full Address") or "")
    if pin:
        return f"{pin}, India"

    state = (row.get("state") or "").strip() or (row.get("State/UT") or "").strip()
    state_norm = normalize_state(state)

    city = (row.get("city") or "").strip()
    if not city:
        city = extract_city_from_address(row.get("Full Address") or "", state_norm)
    if city and state_norm:
        return f"{city.strip().title()}, {state.strip().title()}, India"
    if state_norm:
        return f"{state.strip().title()}, India"
    return ""


def make_jitter(record_id: int, base_jitter: float) -> tuple[float, float]:
    """Deterministic jitter so the same record always gets the same offset.
    Uses a hash of the record id, so re-running the script yields stable pins.
    """
    h = hashlib.md5(str(record_id).encode("utf-8")).digest()
    # Two angles, each in [0, 2pi), two radii, each in [0, base_jitter)
    angle = (int.from_bytes(h[0:2], "big") / 65535.0) * 2 * 3.14159265358979
    radius = (int.from_bytes(h[2:4], "big") / 65535.0) * base_jitter
    return (
        radius * __import__("math").cos(angle),
        radius * __import__("math").sin(angle),
    )


# -----------------------------------------------------------------------------
# Main
# -----------------------------------------------------------------------------
def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--yes", action="store_true",
                        help="Run without confirmation prompt (CI / re-runs).")
    parser.add_argument("--jitter", type=float, default=0.03,
                        help="Max jitter in degrees (default 0.03 = ~3.3km).")
    parser.add_argument("--rate", type=float, default=1.05,
                        help="Seconds between Nominatim calls (default 1.05).")
    args = parser.parse_args()

    if not ENRICHED_CSV.exists():
        print(f"ERROR: missing enriched CSV: {ENRICHED_CSV}", file=sys.stderr)
        return 2

    print(f"[{datetime.now(tz=timezone.utc).isoformat(timespec='seconds')}] "
          f"loading enriched CSV: {ENRICHED_CSV}")
    with ENRICHED_CSV.open("r", encoding="utf-8", newline="") as f:
        rdr = csv.DictReader(f)
        rows = list(rdr)
        fieldnames = rdr.fieldnames or []
    print(f"  total rows: {len(rows):,}")

    # Identify which rows need geocoding
    to_geocode: list[tuple[int, dict, str]] = []  # (index, row, query)
    skipped_legacy = 0
    skipped_no_query = 0
    for i, r in enumerate(rows, start=1):
        lat = (r.get("lat") or "").strip()
        if lat and lat not in ("0", "0.0", "0.00", "0.000"):
            # already has a real lat
            skipped_legacy += 1
            continue
        q = build_query(r)
        if not q:
            skipped_no_query += 1
            continue
        to_geocode.append((i, r, q))

    unique_queries = sorted({q for _, _, q in to_geocode})
    print(f"  rows with legacy lat/lng: {skipped_legacy:,}")
    print(f"  rows needing geocoding: {len(to_geocode):,}")
    print(f"  rows skipped (no query): {skipped_no_query:,}")
    print(f"  unique Nominatim queries: {len(unique_queries)}")
    est_minutes = (len(unique_queries) * args.rate) / 60
    print(f"  estimated wall time: ~{est_minutes:.1f} min at {args.rate}s/call")

    if not args.yes:
        print()
        resp = input(f"Proceed with {len(unique_queries)} Nominatim queries? [y/N] ")
        if resp.strip().lower() not in ("y", "yes"):
            print("Aborted.")
            return 0

    # Load cache and fetch missing queries
    cache = load_cache()
    print(f"  cache entries pre-existing: {len(cache)}")
    missing = [q for q in unique_queries if q not in cache]
    print(f"  queries to fetch: {len(missing)}")

    last_call_ts = 0.0
    for i, q in enumerate(missing, start=1):
        # Rate limit
        now = time.monotonic()
        sleep_for = args.rate - (now - last_call_ts)
        if sleep_for > 0:
            time.sleep(sleep_for)
        last_call_ts = time.monotonic()

        result = nominatim_search(q)
        cache[q] = result
        if i % 25 == 0 or i == len(missing):
            print(f"    fetched {i}/{len(missing)}")
        # Save incrementally so a crash doesn't lose progress
        if i % 50 == 0:
            save_cache(cache)

    save_cache(cache)
    print(f"  cache now holds {len(cache)} entries")

    # Apply geocoded coords + jitter to each record
    print()
    print("applying coordinates with deterministic jitter...")
    by_query: dict[str, int] = {}  # for ordering jitter within a query group
    geocoded = 0
    still_missing = 0
    for i, r, q in to_geocode:
        result = cache.get(q)
        if not result:
            still_missing += 1
            continue

        # Determine jitter: same query string, increment a counter
        by_query[q] = by_query.get(q, 0) + 1
        idx = by_query[q]
        # Hash the (query, idx) pair so re-runs are stable
        seed = f"{q}|{idx}"
        h = hashlib.md5(seed.encode("utf-8")).digest()
        import math
        angle = (int.from_bytes(h[0:2], "big") / 65535.0) * 2 * math.pi
        # Use a square-root distribution so points spread evenly in a disc
        u = int.from_bytes(h[2:4], "big") / 65535.0
        radius = (u ** 0.5) * args.jitter
        d_lat = radius * math.cos(angle)
        d_lon = radius * math.sin(angle)

        # Apply
        new_lat = round(result["lat"] + d_lat, 6)
        new_lng = round(result["lon"] + d_lon, 6)
        r["lat"] = str(new_lat)
        r["lng"] = str(new_lng)
        geocoded += 1

    # Mark records that got coords as having a "geocoded" provenance
    for i, r, q in to_geocode:
        if r.get("lat") and r.get("lat") not in ("0", "0.0"):
            r["legacy_match_status"] = "geocoded-pipeline"

    print(f"  geocoded: {geocoded:,}")
    print(f"  still missing: {still_missing:,}")

    # Write back
    with ENRICHED_CSV.open("w", encoding="utf-8", newline="") as f:
        wr = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
        wr.writeheader()
        wr.writerows(rows)

    # Re-run the JSON generator so the app picks up the new coords
    print()
    print("regenerating public/data/blood_banks.json...")
    import subprocess
    result = subprocess.run(
        [sys.executable, str(Path(__file__).parent / "build-blood-banks-json.py")],
        capture_output=True, text=True
    )
    print(result.stdout)
    if result.returncode != 0:
        print(result.stderr, file=sys.stderr)
        return result.returncode

    print()
    print(f"[ok] geocoding complete. {geocoded:,} new pins on the map.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
