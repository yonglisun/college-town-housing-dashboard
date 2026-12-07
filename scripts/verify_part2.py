"""Independently calculate reference answers from CSV and compare with JavaScript."""
import argparse
import csv
import json
import math
import subprocess
from datetime import date
from decimal import Decimal
from pathlib import Path
from statistics import mean, median

ROOT = Path(__file__).resolve().parents[1]
CASES = {
    "q7": [[2], [3], [4], [99]],
    "q8": [[10000, 250000], [250000, 500000], [500000, 9000000], [0, 9999]],
    "q9": [["Ann Arbor, MI", 2024], ["Madison, WI", 2025], ["Gainesville, FL", 2026]],
    "q10": [["Purdue University", 250000, 3], ["University of Michigan", 700000, 4],
            ["University of Wisconsin-Madison", 9000000, 2], ["University of Florida", 9999, 2]],
}
EXPECTED = dict(rows=35442, uniqueIds=35442, cities=18, universities=11, validPrice=35371,
                dom=28042, validDom=28028, q6=34683, saleDate=35436)


def city(r):
    return r["city"] + ", " + r["state"]


def price(r):
    return int(r["sale_price"])


def in_range(r):
    return 10_000 <= price(r) <= 5_000_000


def dom(r):
    return (date.fromisoformat(r["contract_date"]) - date.fromisoformat(r["list_date"])).days


def has_dates(r):
    return bool(r["contract_date"] and r["list_date"])


def tax(r):
    return Decimal(r["tax_annual_amount"]) if r["tax_annual_amount"] else None


def tax_ok(r):
    amount = tax(r)
    return in_range(r) and amount is not None and 0 < amount * 10 < price(r)


def middle(values):
    return median(values) if values else None


def extremes(rows, field, select):
    values = [r[field] for r in rows if r[field] is not None]
    return [r["region"] for r in rows if r[field] == select(values)] if values else []


def reference(rows):
    cities = {city(r) for r in rows}
    areas = {r["university"] for r in rows}
    valid = [r for r in rows if in_range(r)]
    dated = [r for r in rows if has_dates(r)]
    eligible = [r for r in rows if tax_ok(r)]
    baseline = dict(rows=len(rows), uniqueIds=len({r["listing_id"] for r in rows}),
                    cities=len(cities), universities=len(areas), validPrice=len(valid),
                    dom=len(dated), validDom=sum(map(in_range, dated)), q6=len(eligible),
                    saleDate=sum(bool(r["sale_date"]) for r in rows))
    assert baseline == EXPECTED, baseline
    assert all(r["listing_id"].strip() for r in rows)
    q1, q2, q3, q4, q5, q6, centers = [], [], [], [], [], [], []
    for name in sorted(cities):
        sample = [r for r in rows if city(r) == name]
        raw = list(map(price, sample))
        clean = [price(r) for r in sample if in_range(r)]
        q1.append(dict(region=name, count=len(clean), median=median(clean)))
        q2.append(dict(region=name, count=len(raw), mean=mean(raw), median=median(raw),
                       gapPct=(mean(raw) - median(raw)) * 100 / median(raw),
                       lowCount=sum(p < 10000 for p in raw), highCount=sum(p > 5000000 for p in raw),
                       maxPrice=max(raw), validMean=mean(clean)))
        centers.append(dict(region=name, **{k: median(float(r[k]) for r in sample)
                                            for k in ("latitude", "longitude")}))
    for r in q2:
        raw_rank = 1 + sum(other["mean"] > r["mean"] for other in q2)
        valid_rank = 1 + sum(other["validMean"] > r["validMean"] for other in q2)
        q3.append(dict(region=r["region"], rawMean=r["mean"], validMean=r["validMean"],
                       rawRank=raw_rank, validRank=valid_rank, change=raw_rank - valid_rank))
    for name in sorted(areas):
        sample = [r for r in valid if r["university"] == name]
        first, second = ([price(r) for r in sample if r["sale_date"][:4] == y] for y in ("2024", "2025"))
        m1, m2 = median(first), median(second)
        q4.append(dict(region=name, count2024=len(first), count2025=len(second),
                       median2024=m1, median2025=m2, changePct=(m2 - m1) * 100 / m1))
        days = [dom(r) for r in sample if has_dates(r)]
        q5.append(dict(region=name, count=len(days), median=middle(days)))
        taxes = [r for r in eligible if r["university"] == name]
        numerator = sum(map(tax, taxes))
        denominator = sum(map(price, taxes))
        q6.append(dict(region=name, count=len(taxes), taxTotal=float(numerator),
                       priceTotal=denominator, ratePct=float(numerator * 100 / denominator)))
    fixed = {
        "q1": dict(rows=q1, highest=extremes(q1, "median", max)),
        "q2": dict(rows=q2, largestGap=extremes(q2, "gapPct", max)),
        "q3": dict(rows=q3),
        "q4": dict(rows=q4, largestIncrease=extremes([r for r in q4 if r["changePct"] > 0], "changePct", max),
                   declines=[r["region"] for r in q4 if r["changePct"] < 0]),
        "q5": dict(rows=q5, fastest=extremes(q5, "median", min), slowest=extremes(q5, "median", max)),
        "q6": dict(rows=q6),
    }
    dynamic = {key: [] for key in CASES}
    for (beds,) in CASES["q7"]:
        out = []
        for name in sorted(cities):
            match = [price(r) for r in valid if city(r) == name and int(r["beds"]) == beds]
            out.append(dict(region=name, count=len(match), median=middle(match)))
        dynamic["q7"].append(dict(rows=out, cheapest=extremes(out, "median", min)))
    for low, high in CASES["q8"]:
        out = []
        for name in sorted(cities):
            match = [dom(r) for r in valid if city(r) == name and low <= price(r) <= high and has_dates(r)]
            out.append(dict(region=name, count=len(match), median=middle(match)))
        dynamic["q8"].append(dict(rows=out, fastest=extremes(out, "median", min)))
    for name, year in CASES["q9"]:
        sales = [date.fromisoformat(r["sale_date"]) for r in rows if city(r) == name and r["sale_date"]]
        counts = [sum(s.year == year and s.month == month for s in sales) for month in range(1, 13)]
        dynamic["q9"].append(dict(counts=counts, peakMonths=[i for i, count in enumerate(counts, 1)
                                                            if count and count == max(counts)]))
    for name, budget, min_beds in CASES["q10"]:
        sample = [r for r in valid if r["university"] == name and price(r) <= budget and int(r["beds"]) >= min_beds]
        distances = [Decimal(r["miles_to_campus"]) for r in sample if r["miles_to_campus"]]
        dynamic["q10"].append(dict(count=len(sample), distanceCount=len(distances),
                                   median=float(median(distances)) if distances else None))
    return dict(baseline=baseline, fixed=fixed, dynamic=dynamic, centers=centers)


def compare(expected, actual, path="result"):
    if isinstance(expected, dict):
        assert expected.keys() == actual.keys(), path
        for key in expected:
            compare(expected[key], actual[key], f"{path}.{key}")
    elif isinstance(expected, list):
        assert len(expected) == len(actual), path
        for i, (left, right) in enumerate(zip(expected, actual)):
            compare(left, right, f"{path}[{i}]")
    elif isinstance(expected, float):
        assert isinstance(actual, (int, float)) and math.isclose(expected, actual, rel_tol=1e-12, abs_tol=1e-10), (path, expected, actual)
    else:
        assert expected == actual, (path, expected, actual)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write-reference", action="store_true")
    args = parser.parse_args()
    with (ROOT / "data/college_town_home_sales.csv").open(newline="", encoding="utf-8") as file:
        expected = reference(list(csv.DictReader(file)))
    js = subprocess.run(["node", str(ROOT / "scripts/check_part2.mjs")],
                        input=json.dumps(CASES), text=True, capture_output=True)
    if js.returncode:
        raise SystemExit(js.stderr)
    compare(expected, json.loads(js.stdout))
    report = dict(cases=CASES, **expected)
    target = ROOT / "docs/part2-reference.json"
    serialized = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
    if args.write_reference:
        target.write_text(serialized, encoding="utf-8")
    else:
        assert target.read_text(encoding="utf-8") == serialized, "Saved reference is stale"
    print("Python and JavaScript agree on 9 baselines, Q1–Q6, 15 dynamic cases, and all city centers.")
    print("JavaScript edge assertions and fixed-answer isolation passed.")


if __name__ == "__main__":
    main()
