"""Generate the Part 2 browser data from the original CSV."""
import csv
import json
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FEATURES = ("has_basement", "has_garage", "has_fireplace", "has_cooling", "has_heating")
FIELDS = (
    "listing_id", "city", "state", "university", "sale_price", "sale_date",
    "list_date", "contract_date", "beds", "miles_to_campus", "tax_annual_amount",
    "latitude", "longitude", "living_area_sqft", "year_built", *FEATURES,
)
INTS = {"sale_price", "beds", "living_area_sqft", "year_built"}
FLOATS = {"miles_to_campus", "tax_annual_amount", "latitude", "longitude"}
DATES = {"sale_date", "list_date", "contract_date"}


def convert(key, value):
    value = value.strip()
    if key in FEATURES:
        return {"1": "Yes", "0": "No", "": "Unknown"}[value]
    if not value:
        return None
    if key in INTS:
        return int(value)
    if key in FLOATS:
        return float(value)
    if key in DATES:
        return date.fromisoformat(value).isoformat()
    return value


def build(source):
    rows, ids = [], set()
    with source.open(newline="", encoding="utf-8") as file:
        reader = csv.DictReader(file)
        for raw in reader:
            row = [convert(key, raw[key]) for key in FIELDS]
            listing_id = row[0]
            if not listing_id or listing_id in ids:
                raise ValueError(f"Missing or duplicate listing_id on CSV line {reader.line_num}")
            ids.add(listing_id)
            rows.append(row)
    if len(rows) != 35_442:
        raise ValueError(f"Expected 35,442 transactions, found {len(rows):,}")
    return {"version": 1, "columns": FIELDS, "rows": rows}


if __name__ == "__main__":
    data = build(ROOT / "data/college_town_home_sales.csv")
    target = ROOT / "data/part2_transactions.json"
    target.write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False, allow_nan=False) + "\n", encoding="utf-8")
    print(f"{len(data['rows']):,} rows, {target.stat().st_size:,} bytes")
