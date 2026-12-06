import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cityKey, createAnalysis, daysOnMarket, decodeTransactions, q6Eligible, validPrice } from "../part2-analysis.mjs";

const rows = decodeTransactions(JSON.parse(readFileSync(new URL("../data/part2_transactions.json", import.meta.url))));
const cases = JSON.parse(readFileSync(0, "utf8"));
const analysis = createAnalysis(rows);
const baseline = {
  rows: rows.length,
  uniqueIds: new Set(rows.map(row => row.listing_id)).size,
  cities: new Set(rows.map(cityKey)).size,
  universities: new Set(rows.map(row => row.university)).size,
  validPrice: rows.filter(validPrice).length,
  dom: rows.filter(row => daysOnMarket(row) !== null).length,
  validDom: rows.filter(row => validPrice(row) && daysOnMarket(row) !== null).length,
  q6: rows.filter(q6Eligible).length,
  saleDate: rows.filter(row => row.sale_date !== null).length,
};
assert(rows.every(row => row.listing_id));
const fixed = JSON.stringify(analysis.fixed);
analysis.filter({ city: "Madison, WI", year: 2025, bedrooms: 3, basement: "Yes" });
assert.equal(JSON.stringify(analysis.fixed), fixed);
assert.deepEqual(createAnalysis(rows).fixed, analysis.fixed);

const fixture = [
  { city: "A", state: "ZZ", university: "U", sale_price: 10000, has_basement: "No" },
  { city: "B", state: "ZZ", university: "U", sale_price: 10000, has_basement: "Unknown" },
  { city: "A", state: "ZZ", university: "U", sale_price: 5000000, has_basement: "Yes" },
  { city: "C", state: "ZZ", university: "U", sale_price: 5000001, has_basement: "No" },
  { city: "C", state: "ZZ", university: "U", sale_price: 9999, has_basement: "Unknown" },
].map((row, i) => ({ ...row, beds: 3, list_date: i === 2 ? null : "2025-01-01",
  contract_date: "2025-01-01", sale_date: i === 1 ? "2025-02-01" : "2025-01-01",
  tax_annual_amount: i === 1 ? 1000 : 999, miles_to_campus: i, latitude: 1, longitude: 2 }));
const edge = createAnalysis(fixture);
assert.equal(fixture.filter(validPrice).length, 3);
assert.equal(edge.q8(10000, 10000).rows[0].median, 0);
assert.deepEqual(edge.q8(10000, 10000).fastest, ["A, ZZ", "B, ZZ"]);
assert.deepEqual(edge.q7(3).cheapest, ["B, ZZ"]);
assert.deepEqual(edge.q8(5000000, 5000000).rows[0], { region: "A, ZZ", count: 0, median: null });
assert.deepEqual(edge.q7(42).cheapest, []);
assert.deepEqual(edge.q10("U", 9000000, 3), { count: 3, distanceCount: 3, median: 1 });
assert.deepEqual(edge.q10("U", 9999, 3), { count: 0, distanceCount: 0, median: null });
assert.equal(edge.filter({ basement: "Unknown" }).length, 2);
assert.equal(edge.filter({ basement: "No" }).length, 2);
assert.equal(edge.filter({ basement: "Any" }).length, 5);
assert.equal(edge.filter({ basement: "Unknown" })[0].city, "B");
assert.equal(edge.filter({ basement: "No" })[0].city, "A");
assert.equal(q6Eligible(fixture[1]), false);
assert.deepEqual(edge.q9("B, ZZ", 2024).peakMonths, []);
const tied = createAnalysis([fixture[0], fixture[1], { ...fixture[0], sale_date: "2025-02-01" }]);
assert.deepEqual(tied.fixed.q1.highest, ["A, ZZ", "B, ZZ"]);
assert.deepEqual(tied.q9("A, ZZ", 2025).peakMonths, [1, 2]);
assert.equal(tied.fixed.q3.rows[1].rawRank, 1);

const dynamic = Object.fromEntries(Object.entries(cases).map(([question, inputs]) =>
  [question, inputs.map(args => analysis[question](...args))]));
console.log(JSON.stringify({ baseline, fixed: analysis.fixed, dynamic, centers: analysis.centers }));
