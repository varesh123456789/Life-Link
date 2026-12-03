
import json
import hashlib
import math
import time
import urllib.parse
import urllib.request
import ssl
import sys
import re
from pathlib import Path

# -----------------------------------------------------------------------------
# Configuration
# -----------------------------------------------------------------------------
INPUT_FILE = Path("missing_coordinates_blood_banks.json")
OUTPUT_FILE = Path("resolved_coordinates_blood_banks.json")
CACHE_FILE = Path("scripts/cache/pincode_cache_1077.json")
JITTER_BASE = 0.01  # ~1.1km
RATE_LIMIT = 1.1    # seconds per call

# Bounding Box for India
LAT_MIN, LAT_MAX = 6.5, 37.5
LNG_MIN, LNG_MAX = 68.0, 97.5

HEADERS = {
    "User-Agent": "LifeLinkGeocoding/1.0 (contact: support@lifelink.app)",
    "Accept": "application/json",
}

_SSL_CTX = ssl.create_default_context()

# -----------------------------------------------------------------------------
# State / District Fallback Centroids (Approximate center of Indian States/UTs)
# -----------------------------------------------------------------------------
STATE_CENTROIDS = {
    "andaman and nicobar islands": {"lat": 11.7401, "lng": 92.6586},
    "andhra pradesh": {"lat": 15.9129, "lng": 79.7400},
    "arunachal pradesh": {"lat": 28.2180, "lng": 94.7278},
    "assam": {"lat": 26.2006, "lng": 92.9376},
    "bihar": {"lat": 25.0961, "lng": 85.3131},
    "chandigarh": {"lat": 30.7333, "lng": 76.7794},
    "chhattisgarh": {"lat": 21.2787, "lng": 81.8661},
    "dadra and nagar haveli and daman and diu": {"lat": 20.1809, "lng": 73.0169},
    "delhi": {"lat": 28.7041, "lng": 77.1025},
    "goa": {"lat": 15.2993, "lng": 74.1240},
    "gujarat": {"lat": 22.2587, "lng": 71.1924},
    "haryana": {"lat": 29.0588, "lng": 76.0856},
    "himachal pradesh": {"lat": 31.1048, "lng": 77.1734},
    "jammu and kashmir": {"lat": 33.7782, "lng": 76.5762},
    "jharkhand": {"lat": 23.6101, "lng": 85.2799},
    "karnataka": {"lat": 15.3173, "lng": 75.7139},
    "kerala": {"lat": 10.8505, "lng": 76.2711},
    "ladakh": {"lat": 34.1526, "lng": 77.5771},
    "lakshadweep": {"lat": 10.5667, "lng": 72.6417},
    "madhya pradesh": {"lat": 22.9734, "lng": 78.6569},
    "maharashtra": {"lat": 19.7515, "lng": 75.7139},
    "manipur": {"lat": 24.6637, "lng": 93.9063},
    "meghalaya": {"lat": 25.4670, "lng": 91.3662},
    "mizoram": {"lat": 23.1645, "lng": 92.9376},
    "nagaland": {"lat": 26.1584, "lng": 94.5624},
    "odisha": {"lat": 20.9517, "lng": 85.0985},
    "puducherry": {"lat": 11.9416, "lng": 79.8083},
    "punjab": {"lat": 31.1471, "lng": 75.3412},
    "rajasthan": {"lat": 27.0238, "lng": 74.2179},
    "sikkim": {"lat": 27.5330, "lng": 88.5122},
    "tamil nadu": {"lat": 11.1271, "lng": 78.6569},
    "telangana": {"lat": 18.1124, "lng": 79.0193},
    "tripura": {"lat": 23.9408, "lng": 91.9882},
    "uttar pradesh": {"lat": 26.8467, "lng": 80.9462},
    "uttarakhand": {"lat": 30.0668, "lng": 79.0193},
    "west bengal": {"lat": 22.9868, "lng": 87.8550}
}

# -----------------------------------------------------------------------------
# Helpers
# -----------------------------------------------------------------------------

def clean_facility_name(name):
    prefixes = ["BSU", "CHC", "SDH", "RH", "THQH", "FRU", "MS", "DISTRICT", "HOSPITAL", "Blood Storage Unit"]
    cleaned = name
    for p in prefixes:
        cleaned = re.sub(r'\b' + p + r'\b', '', cleaned, flags=re.IGNORECASE)
    return cleaned.strip(" -,")

def extract_pincode(addr):
    if not addr:
        return ""
    m = re.search(r'\b\d{6}\b', addr)
    return m.group(0) if m else ""

def is_valid_coord(lat, lng):
    return (LAT_MIN <= lat <= LAT_MAX) and (LNG_MIN <= lng <= LNG_MAX)

def load_cache():
    if CACHE_FILE.exists():
        try:
            with CACHE_FILE.open("r", encoding="utf-8") as f:
                return json.load(f)
        except:
            return {}
    return {}

def save_cache(cache):
    CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
    with CACHE_FILE.open("w", encoding="utf-8") as f:
        json.dump(cache, f, indent=2)

def nominatim_search(query):
    params = {"q": query, "format": "json", "limit": "1", "countrycodes": "in"}
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=HEADERS)
    try:
        with urllib.request.urlopen(req, timeout=15, context=_SSL_CTX) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            if data and isinstance(data, list):
                hit = data[0]
                lat, lng = float(hit["lat"]), float(hit["lon"])
                if is_valid_coord(lat, lng):
                    return {"lat": lat, "lng": lng}
    except:
        return None
    return None

# -----------------------------------------------------------------------------
# Main
# -----------------------------------------------------------------------------

def main():
    if not INPUT_FILE.exists():
        print(f"Error: {INPUT_FILE} not found")
        sys.exit(1)

    with INPUT_FILE.open("r", encoding="utf-8") as f:
        data = json.load(f)

    cache = load_cache()
    results = []

    print(f"Processing {len(data)} records...")

    last_call = 0.0

    for i, record in enumerate(data):
        queries = []

        state = (record.get("state") or "").strip().lower()
        district = (record.get("district") or "").strip()
        city = (record.get("city") or "").strip()
        name = record.get("name") or ""
        address = record.get("address") or ""
        pincode = (record.get("pincode") or "").strip() or extract_pincode(address)

        # Clean city / strip noise
        if "mail sent" in city.lower() or "na" in city.lower() or len(city) < 2:
            city = ""

        # 1. Facility query
        clean_name = clean_facility_name(name)
        if clean_name and city and district and state:
            queries.append((f"{clean_name}, {city}, {district}, {state}, India", "facility"))
        elif clean_name and district and state:
            queries.append((f"{clean_name}, {district}, {state}, India", "facility"))

        # 2. Pincode query
        if pincode:
            queries.append((f"{pincode}, India", "pincode"))

        # 3. City query
        if city and district and state:
            queries.append((f"{city}, {district}, {state}, India", "city"))
        elif city and state:
            queries.append((f"{city}, {state}, India", "city"))

        # 4. District query
        if district and state:
            queries.append((f"{district}, {state}, India", "district"))
        elif state:
            queries.append((f"{state}, India", "district"))

        resolved = None
        precision = None

        for q, p in queries:
            if not q.strip():
                continue
            if q in cache:
                res = cache[q]
                if res:
                    resolved = res
                    precision = p
                    break
            else:
                elapsed = time.monotonic() - last_call
                if elapsed < RATE_LIMIT:
                    time.sleep(RATE_LIMIT - elapsed)

                res = nominatim_search(q)
                cache[q] = res
                last_call = time.monotonic()

                if res:
                    resolved = res
                    precision = p
                    break

        # Ultimate fallback if Nominatim didn't return anything
        if not resolved:
            state_key = state.lower()
            if state_key in STATE_CENTROIDS:
                resolved = STATE_CENTROIDS[state_key]
                precision = "district"
            else:
                resolved = {"lat": 20.5937, "lng": 78.9629} # Center of India
                precision = "district"

        # Deterministic jitter
        h = hashlib.md5(record["id"].encode("utf-8")).digest()
        angle = (int.from_bytes(h[0:2], "big") / 65535.0) * 2 * math.pi
        u = int.from_bytes(h[2:4], "big") / 65535.0
        radius = (u ** 0.5) * JITTER_BASE

        lat = round(resolved["lat"] + radius * math.cos(angle), 6)
        lng = round(resolved["lng"] + radius * math.sin(angle), 6)

        # Ensure inside bounds
        lat = max(LAT_MIN, min(LAT_MAX, lat))
        lng = max(LNG_MIN, min(LNG_MAX, lng))

        results.append({
            "id": record["id"],
            "dbId": record["dbId"],
            "lat": lat,
            "lng": lng,
            "isValidCoord": True,
            "precision": precision
        })

        if (i + 1) % 50 == 0:
            save_cache(cache)
            print(f"Processed {i+1}/{len(data)} records...")

    save_cache(cache)

    with OUTPUT_FILE.open("w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)

    print(f"Finished! {len(results)} records saved to {OUTPUT_FILE}.")

if __name__ == "__main__":
    main()
