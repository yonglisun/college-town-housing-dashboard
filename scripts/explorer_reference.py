"""Calculate independent Market Explorer expectations straight from the source CSV."""
import csv
import json
import statistics
import sys
from datetime import date
from pathlib import Path

with (Path(__file__).resolve().parents[1] / "data/college_town_home_sales.csv").open(newline="", encoding="utf-8") as file:
    records = list(csv.DictReader(file))
    for row in records:
        for key in ("sale_price", "beds"):
            row[key] = int(row[key])
        row["miles_to_campus"] = float(row["miles_to_campus"])


def summarize(filters):
    matches = []
    for row in records:
        if not max(10000, filters.get("minPrice", 10000)) <= row["sale_price"] <= min(5000000, filters.get("maxPrice", 5000000)):
            continue
        city = row["city"] + ", " + row["state"]
        if filters.get("market") and filters["market"] != (row["university"] if filters.get("mode") == "university" else city):
            continue
        if filters.get("year") and row["sale_date"][:4] != str(filters["year"]):
            continue
        if filters.get("bedrooms") is not None and row["beds"] != filters["bedrooms"]:
            continue
        if not filters.get("minDistance", 0) <= row["miles_to_campus"] <= filters.get("maxDistance", float("inf")):
            continue
        basement = {"1": "Yes", "0": "No", "": "Unknown"}[row["has_basement"]]
        if filters.get("basement", "Any") not in ("Any", basement):
            continue
        matches.append(row)
    dom = [(date.fromisoformat(row["contract_date"]) - date.fromisoformat(row["list_date"])).days
           for row in matches if row["list_date"] and row["contract_date"]]
    return {
        "medianPrice": statistics.median(row["sale_price"] for row in matches) if matches else None,
        "sales": len(matches),
        "medianDom": statistics.median(dom) if dom else None,
        "medianDistance": statistics.median(row["miles_to_campus"] for row in matches) if matches else None,
        "domCount": len(dom),
    }


if __name__ == "__main__":
    print(json.dumps([summarize(case) for case in json.load(sys.stdin)]))
