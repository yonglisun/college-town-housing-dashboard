export const MIN_PRICE = 10_000;
export const MAX_PRICE = 5_000_000;

export function decodeTransactions(data) {
  if (data.version !== 1) throw new Error("Unsupported transaction schema");
  return data.rows.map(row => Object.fromEntries(data.columns.map((key, i) => [key, row[i]])));
}

export const cityKey = row => `${row.city}, ${row.state}`;
export const validPrice = row => row.sale_price !== null &&
  row.sale_price >= MIN_PRICE && row.sale_price <= MAX_PRICE;
export const saleYear = row => row.sale_date === null ? null : Number(row.sale_date.slice(0, 4));
export function daysOnMarket(row) {
  if (!row.contract_date || !row.list_date) return null;
  return (Date.parse(row.contract_date) - Date.parse(row.list_date)) / 86_400_000;
}

const sum = values => values.reduce((total, value) => total + value, 0);
const mean = values => values.length ? sum(values) / values.length : null;
export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function groups(rows, key) {
  const result = new Map();
  for (const row of rows) {
    const name = key(row);
    if (!result.has(name)) result.set(name, []);
    result.get(name).push(row);
  }
  return [...result].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
}

export function extrema(rows, field, direction) {
  const available = rows.filter(row => row[field] !== null);
  if (!available.length) return [];
  const value = Math[direction](...available.map(row => row[field]));
  return available.filter(row => row[field] === value).map(row => row.region);
}

const prices = rows => rows.map(row => row.sale_price).filter(value => value !== null);
const dom = rows => rows.map(daysOnMarket).filter(value => value !== null);
export const q6Eligible = row => validPrice(row) && row.tax_annual_amount > 0 &&
  row.tax_annual_amount < row.sale_price / 10;

function ranks(rows, field) {
  const ordered = rows.filter(row => row[field] !== null).sort((a, b) => b[field] - a[field]);
  const result = new Map();
  let rank = 0;
  ordered.forEach((row, index) => {
    if (index === 0 || row[field] !== ordered[index - 1][field]) rank = index + 1;
    result.set(row.region, rank);
  });
  return result;
}

export function fixedAnswers(rows) {
  const cities = groups(rows, cityKey);
  const universities = groups(rows, row => row.university);
  const q1 = cities.map(([region, sample]) => {
    const values = prices(sample.filter(validPrice));
    return { region, count: values.length, median: median(values) };
  });
  const q2 = cities.map(([region, sample]) => {
    const values = prices(sample);
    const average = mean(values);
    const middle = median(values);
    return { region, count: values.length, mean: average, median: middle,
      gapPct: middle ? (average - middle) / middle * 100 : null,
      lowCount: values.filter(value => value < MIN_PRICE).length,
      highCount: values.filter(value => value > MAX_PRICE).length,
      maxPrice: values.length ? Math.max(...values) : null,
      validMean: mean(prices(sample.filter(validPrice))) };
  });
  const rawRanks = ranks(q2, "mean");
  const validRanks = ranks(q2, "validMean");
  const q3 = q2.map(({ region, mean: rawMean, validMean }) => {
    const rawRank = rawRanks.get(region) ?? null;
    const validRank = validRanks.get(region) ?? null;
    return { region, rawMean, validMean, rawRank, validRank,
      change: rawRank === null || validRank === null ? null : rawRank - validRank };
  });
  const q4 = universities.map(([region, sample]) => {
    const valid = sample.filter(validPrice);
    const before = prices(valid.filter(row => saleYear(row) === 2024));
    const after = prices(valid.filter(row => saleYear(row) === 2025));
    const median2024 = median(before);
    const median2025 = median(after);
    return { region, count2024: before.length, count2025: after.length, median2024, median2025,
      changePct: median2024 && median2025 !== null ? (median2025 - median2024) / median2024 * 100 : null };
  });
  const q5 = universities.map(([region, sample]) => {
    const values = dom(sample.filter(validPrice));
    return { region, count: values.length, median: median(values) };
  });
  const q6 = universities.map(([region, sample]) => {
    const eligible = sample.filter(q6Eligible);
    const taxTotal = sum(eligible.map(row => row.tax_annual_amount));
    const priceTotal = sum(prices(eligible));
    return { region, count: eligible.length, taxTotal, priceTotal,
      ratePct: priceTotal ? taxTotal / priceTotal * 100 : null };
  });
  const increases = q4.filter(row => row.changePct > 0);
  return {
    q1: { rows: q1, highest: extrema(q1, "median", "max") },
    q2: { rows: q2, largestGap: extrema(q2, "gapPct", "max") },
    q3: { rows: q3 },
    q4: { rows: q4, largestIncrease: extrema(increases, "changePct", "max"),
      declines: q4.filter(row => row.changePct < 0).map(row => row.region) },
    q5: { rows: q5, fastest: extrema(q5, "median", "min"), slowest: extrema(q5, "median", "max") },
    q6: { rows: q6 },
  };
}

export function q7(rows, bedrooms) {
  const result = groups(rows, cityKey).map(([region, sample]) => {
    const values = prices(sample.filter(row => validPrice(row) && row.beds === bedrooms));
    return { region, count: values.length, median: median(values) };
  });
  return { rows: result, cheapest: extrema(result, "median", "min") };
}

export function q8(rows, low, high) {
  const result = groups(rows, cityKey).map(([region, sample]) => {
    const values = dom(sample.filter(row => validPrice(row) && row.sale_price >= low && row.sale_price <= high));
    return { region, count: values.length, median: median(values) };
  });
  return { rows: result, fastest: extrema(result, "median", "min") };
}

export function q9(rows, city, year) {
  const counts = Array(12).fill(0);
  for (const row of rows) {
    if (cityKey(row) === city && row.sale_date && saleYear(row) === year) {
      counts[Number(row.sale_date.slice(5, 7)) - 1]++;
    }
  }
  const peak = Math.max(...counts);
  return { counts, peakMonths: peak ? counts.flatMap((count, i) => count === peak ? [i + 1] : []) : [] };
}

export function q10Sample(rows, university, budget, minBedrooms) {
  return rows.filter(row => row.university === university && validPrice(row) &&
    row.sale_price <= budget && row.beds !== null && row.beds >= minBedrooms);
}

export function q10(rows, university, budget, minBedrooms) {
  const sample = q10Sample(rows, university, budget, minBedrooms);
  const values = sample.map(row => row.miles_to_campus).filter(value => value !== null);
  return { count: sample.length, distanceCount: values.length, median: median(values) };
}

export function filterTransactions(rows, filters = {}) {
  const { city, university, year, bedrooms, minPrice, maxPrice, minDistance, maxDistance, basement } = filters;
  return rows.filter(row => (
    (city == null || cityKey(row) === city) &&
    (university == null || row.university === university) &&
    (year == null || saleYear(row) === year) &&
    (bedrooms == null || row.beds === bedrooms) &&
    (minPrice == null || (row.sale_price !== null && row.sale_price >= minPrice)) &&
    (maxPrice == null || (row.sale_price !== null && row.sale_price <= maxPrice)) &&
    (minDistance == null || (row.miles_to_campus !== null && row.miles_to_campus >= minDistance)) &&
    (maxDistance == null || (row.miles_to_campus !== null && row.miles_to_campus <= maxDistance)) &&
    (basement == null || basement === "Any" || row.has_basement === basement)
  ));
}

export function cityCenters(rows) {
  return groups(rows, cityKey).map(([region, sample]) => ({
    region,
    latitude: median(sample.map(row => row.latitude).filter(value => value !== null)),
    longitude: median(sample.map(row => row.longitude).filter(value => value !== null)),
  }));
}

// Keep the fixed answers bound to the full dataset, regardless of each view's filters.
export function createAnalysis(rows) {
  return {
    fixed: fixedAnswers(rows),
    filter: filters => filterTransactions(rows, filters),
    centers: cityCenters(rows),
    q7: bedrooms => q7(rows, bedrooms),
    q8: (low, high) => q8(rows, low, high),
    q9: (city, year) => q9(rows, city, year),
    q10: (university, budget, minBedrooms) => q10(rows, university, budget, minBedrooms),
  };
}
