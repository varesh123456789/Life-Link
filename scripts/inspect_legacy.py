"""Quick inspection of the legacy blood-banks.csv to understand value distributions."""
import csv
from collections import Counter

LEGACY = r"C:\Users\DELL\Downloads\blood-banks.csv"

with open(LEGACY, "r", encoding="utf-8", errors="replace", newline="") as f:
    rdr = csv.DictReader(f)
    print("Columns actually present in legacy CSV:")
    for i, c in enumerate(rdr.fieldnames):
        print(f"  [{i:2d}] {c!r}")

    cats = Counter()
    comps = Counter()
    apher = Counter()
    svc = Counter()
    states = Counter()
    n = 0
    for row in rdr:
        n += 1
        cats[(row.get(" Category") or "").strip()] += 1
        comps[(row.get(" Blood Component Available") or "").strip()] += 1
        apher[(row.get(" Apheresis") or "").strip()] += 1
        svc[(row.get(" Service Time") or "").strip()] += 1
        states[(row.get(" State") or "").strip()] += 1

print(f"\nTotal legacy rows: {n}")
print(f"Distinct states: {len(states)}")

print("\nCategory values:")
for k, v in cats.most_common(15):
    print(f"  {k!r}: {v}")

print("\nBlood Component Available values:")
for k, v in comps.most_common(10):
    print(f"  {k!r}: {v}")

print("\nApheresis values:")
for k, v in apher.most_common(10):
    print(f"  {k!r}: {v}")

print("\nService Time (top 10):")
for k, v in svc.most_common(10):
    print(f"  {k!r}: {v}")

# lat/lng coverage
filled_lat = 0
filled_lng = 0
with open(LEGACY, "r", encoding="utf-8", errors="replace", newline="") as f:
    rdr = csv.DictReader(f)
    for row in rdr:
        if (row.get(" Latitude") or "").strip(): filled_lat += 1
        if (row.get(" Longitude") or "").strip(): filled_lng += 1
print(f"\nlat filled: {filled_lat}/{n} ({100*filled_lat/n:.1f}%)")
print(f"lng filled: {filled_lng}/{n} ({100*filled_lng/n:.1f}%)")
