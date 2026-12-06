import { mountExplorer } from "./market-explorer.mjs";
import { cityKey, createAnalysis, decodeTransactions, extrema, MAX_PRICE, MIN_PRICE,
  q10Sample, saleYear } from "./part2-analysis.mjs";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });
const money = value => currency.format(value).replace(/\.00$/, "");
const pct = (value, digits = 2) => `${value.toFixed(digits)}%`;
const days = value => `${number.format(value)} days`;
const miles = value => `${number.format(value)} mi`;
const count = value => number.format(value);
const months = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat("en-US", {
  month: "long", timeZone: "UTC",
}).format(new Date(Date.UTC(2024, i, 1))));
const priceRule = `Eligible sale prices: ${money(MIN_PRICE)}–${money(MAX_PRICE)}, inclusive.`;

function node(tag, content, className) {
  const el = document.createElement(tag);
  if (content !== undefined) el.textContent = content;
  if (className) el.className = className;
  return el;
}

function question(id, title, prompt, rule, interactive = false) {
  const group = interactive ? "interactive" : "market";
  const article = node("article", undefined, "question-card");
  article.id = id;
  const heading = node("h3", `${id.toUpperCase()} · ${title}`);
  const answer = node("p", undefined, "question-answer");
  if (interactive) answer.setAttribute("aria-live", "polite");
  const controls = node("div", undefined, "question-controls");
  const plot = node("div", undefined, "question-plot");
  article.append(heading, node("p", prompt), ...(interactive ? [controls] : []),
    answer, plot, node("p", rule, "question-rule"));
  document.querySelector(`#${group}-results`).append(article);
  const anchor = node("a", id.toUpperCase());
  anchor.href = `#${id}`;
  anchor.setAttribute("aria-label", heading.textContent);
  document.querySelector(`#${group}-questions`).append(anchor);
  return { answer, controls, plot };
}

function figure(title, axes) {
  const el = node("figure", undefined, "analysis-figure");
  const caption = node("figcaption", title);
  el.append(caption, node("p", axes, "plot-axis"));
  return el;
}

function bars(title, axis, rows, { fields, format, highlights = [], detail, signed = false }) {
  const el = figure(title, axis);
  const max = Math.max(1e-12, ...rows.flatMap(row => fields.map(field => Math.abs(row[field] ?? 0))));
  for (const row of rows) {
    const line = node("div", undefined, "analysis-bar-row");
    line.dataset.region = row.region;
    if (highlights.includes(row.region)) line.classList.add("is-highlight");
    const metrics = node("div", undefined, "analysis-bar-metrics");
    const tooltip = detail(row);
    line.title = tooltip;
    line.tabIndex = 0;
    line.setAttribute("aria-label", `${row.region}: ${tooltip}`);
    for (const [index, field] of fields.entries()) {
      const value = row[field];
      const metric = node("div", undefined, "analysis-bar-metric");
      const track = node("div", undefined, "analysis-track");
      if (signed) track.classList.add("signed-track");
      const bar = node("span", undefined, `analysis-fill series-${index}`);
      if (value !== null) {
        bar.style.width = `${Math.abs(value) / max * (signed ? 50 : 100)}%`;
        if (signed) bar.style.left = `${value < 0 ? 50 - Math.abs(value) / max * 50 : 50}%`;
        if (value < 0) bar.classList.add("negative");
        track.append(bar);
      }
      metric.append(track, node("span", value === null ? "N/A" : format(value), "analysis-value"));
      metrics.append(metric);
    }
    if ("count" in row) metrics.append(node("small", `${count(row.count)} sales`));
    if ("gapPct" in row) metrics.append(node("small", `${pct(row.gapPct)} gap`));
    line.append(node("span", row.region), metrics);
    el.append(line);
  }
  return el;
}

const sorted = (rows, field, ascending = false) => [...rows].sort((a, b) => {
  if (a[field] === null) return b[field] === null ? 0 : 1;
  if (b[field] === null) return -1;
  return (a[field] - b[field]) * (ascending ? 1 : -1);
});

function table(headers, rows, label) {
  const wrap = node("div", undefined, "analysis-table-wrap");
  wrap.tabIndex = 0;
  wrap.setAttribute("role", "region");
  wrap.setAttribute("aria-label", label);
  const el = node("table", undefined, "analysis-table");
  const head = el.createTHead().insertRow();
  for (const header of headers) {
    const th = node("th", header);
    th.scope = "col";
    head.append(th);
  }
  const body = el.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    values.forEach(value => row.insertCell().textContent = value);
  }
  wrap.append(el);
  return wrap;
}

function svg(tag, attrs = {}, content) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  if (content !== undefined) el.textContent = content;
  return el;
}

function canvas(width, height, label) {
  return svg("svg", { viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": label, class: "analysis-svg" });
}

function mark(el, description) {
  el.append(svg("title", {}, description));
  return el;
}

function slope(rows) {
  const chart = figure("City ranking before and after price eligibility", "Horizontal axis: price sample · Vertical axis: mean sale price rank (1 = highest)");
  const graphic = canvas(520, 390, "Slope chart of all 18 city ranks. Exact ranks and movements follow in the table.");
  const y = rank => 37 + 19 * (rank - 1);
  graphic.append(svg("text", { x: 105, y: 19, "text-anchor": "middle" }, "All prices"),
    svg("text", { x: 415, y: 19, "text-anchor": "middle" }, "Eligible prices"));
  for (let i = 1; i <= rows.length; i++) {
    graphic.append(svg("text", { x: 92, y: y(i) + 4, "text-anchor": "end" }, i),
      svg("text", { x: 428, y: y(i) + 4 }, i));
  }
  for (const row of [...rows].sort((a, b) => Boolean(a.change) - Boolean(b.change))) {
    const description = `${row.region}: rank ${row.rawRank} → ${row.validRank}`;
    graphic.append(mark(svg("line", { x1: 105, x2: 415, y1: y(row.rawRank), y2: y(row.validRank),
      class: row.change ? "svg-highlight" : "svg-context", "data-region": row.region }), description));
  }
  chart.append(graphic);
  return chart;
}

function monthlyChart(result, first, last) {
  const chart = figure("Monthly completed sales", "Horizontal axis: month of closing · Vertical axis: sales (count)");
  const graphic = canvas(560, 230, "Monthly sales. Shaded periods are outside the observed collection window.");
  const x = i => 42 + i * 44;
  const peak = Math.max(1, ...result.counts);
  const y = value => 184 - value / peak * 144;
  for (let i = 0; i < 12; i++) {
    if (i + 1 < first || i + 1 > last) graphic.append(svg("rect", {
      x: x(i) - 17, y: 28, width: 34, height: 157, class: "outside-window",
    }));
  }
  for (const value of new Set([0, Math.round(peak / 2), peak])) {
    graphic.append(svg("line", { x1: 42, x2: 526, y1: y(value), y2: y(value), class: "svg-grid" }),
      svg("text", { x: 34, y: y(value) + 4, "text-anchor": "end" }, value));
  }
  graphic.append(svg("polyline", { points: result.counts.map((value, i) => `${x(i)},${y(value)}`).join(" "),
    class: "svg-line" }));
  result.counts.forEach((value, i) => {
    graphic.append(mark(svg("circle", { cx: x(i), cy: y(value), r: 5,
      class: result.peakMonths.includes(i + 1) ? "peak-dot" : "regular-dot",
      "data-month": i + 1, "data-count": value }), `${months[i]}: ${value} sales${i + 1 < first || i + 1 > last ? " recorded (outside collection window)" : ""}`),
    svg("text", { x: x(i), y: 208, "text-anchor": "middle" }, months[i].slice(0, 3)));
  });
  chart.append(graphic);
  return chart;
}

function histogram(values, median) {
  const chart = figure("Campus distance distribution", "Horizontal axis: straight-line distance (mi) · Vertical axis: sales (count)");
  const width = 2;
  const bins = Array(Math.max(1, Math.floor(Math.max(...values) / width) + 1)).fill(0);
  for (const value of values) bins[Math.floor(value / width)]++;
  const graphic = canvas(560, 230, "Distance histogram with a dashed line at the median.");
  const x = value => 48 + value / (bins.length * width) * 475;
  const unit = x(width) - x(0);
  const peak = Math.max(...bins);
  const y = value => 181 - value / peak * 125;
  for (const value of new Set([0, Math.round(peak / 2), peak])) {
    graphic.append(svg("line", { x1: 48, x2: 523, y1: y(value), y2: y(value), class: "svg-grid" }),
      svg("text", { x: 41, y: y(value) + 4, "text-anchor": "end" }, value));
  }
  bins.forEach((value, i) => graphic.append(mark(svg("rect", { x: x(i * width) + 2, y: y(value),
    width: unit - 4, height: 181 - y(value), class: "histogram-bar", "data-count": value }),
  `${i * width} to under ${(i + 1) * width} mi: ${count(value)} sales`)));
  for (let i = 0; i <= bins.length; i++) {
    graphic.append(svg("text", { x: x(i * width), y: 203, "text-anchor": "middle" }, i * width));
  }
  graphic.append(mark(svg("line", { x1: x(median), x2: x(median), y1: 42, y2: 182,
    class: "histogram-median" }), `Median: ${miles(median)}`),
  svg("text", { x: x(median), y: 29, "text-anchor": median < width ? "start" : median > (bins.length - 1) * width ? "end" : "middle" }, `Median ${miles(median)}`));
  chart.append(graphic);
  return chart;
}

function field(parent, id, label, options, initial) {
  const wrapper = node("label", label);
  const control = node(options ? "select" : "input");
  control.id = id;
  if (options) {
    for (const value of options) control.append(new Option(value, value));
  } else {
    control.type = "number";
    control.step = "any";
    control.inputMode = "decimal";
  }
  control.value = initial;
  wrapper.append(control);
  parent.append(wrapper);
  return control;
}

function connect(controls, render) {
  controls.forEach(control => control.addEventListener("input", render));
  render();
}

function renderFixed({ q1, q2, q3, q4, q5, q6 }) {
  const one = question("q1", "Highest median sale price", "Which city has the highest typical sale price?", priceRule);
  one.answer.textContent = `${q1.highest.join(", ")}: ${money(q1.rows.find(row => q1.highest.includes(row.region)).median)}.`;
  one.plot.append(bars("Median sale price by city", "Horizontal axis: median sale price (USD) · Vertical axis: city", sorted(q1.rows, "median"), {
    fields: ["median"], format: money, highlights: q1.highest, detail: row => `${money(row.median)} · ${count(row.count)} eligible sales`,
  }));

  const two = question("q2", "Mean versus median sale price", "Where do average prices differ most from typical prices?",
    "All original prices are included. Gap = (mean − median) ÷ median × 100.");
  const leaders = q2.rows.filter(row => q2.largestGap.includes(row.region));
  two.answer.textContent = leaders.map(row => `${row.region} has the largest gap (${pct(row.gapPct)}). It has ${count(row.highCount)} sales above ${money(MAX_PRICE)}, including one at ${money(row.maxPrice)}; applying the eligible price range moves its mean from ${money(row.mean)} to ${money(row.validMean)}.`).join(" ");
  two.plot.append(bars("Mean and median original sale prices by city",
    "Horizontal axis: sale price (USD) · Vertical axis: city · Upper bar: mean · Lower bar: median", sorted(q2.rows, "gapPct"), {
      fields: ["mean", "median"], format: money, highlights: q2.largestGap,
      detail: row => `Mean ${money(row.mean)} · Median ${money(row.median)} · Gap ${pct(row.gapPct)} · ${count(row.count)} sales`,
    }));

  const three = question("q3", "Rank changes after price screening", "Which cities move when unusually low and high prices are excluded?",
    `Rank 1 is the highest mean sale price. Ties share a rank. ${priceRule}`);
  const change = row => row.change === 0 ? "Unchanged" : `${row.change > 0 ? "Up" : "Down"} ${Math.abs(row.change)}`;
  three.answer.textContent = q3.rows.filter(row => row.change).map(row =>
    `${row.region}: ${change(row).toLowerCase()} (${row.rawRank} → ${row.validRank})`).join("; ") + ".";
  three.plot.append(slope(q3.rows), table(["City", "Raw rank", "Eligible rank", "Movement"],
    sorted(q3.rows, "rawRank", true).map(row => [row.region, row.rawRank, row.validRank, change(row)]), "City ranking details"));

  const four = question("q4", "Price change from 2024 to 2025", "Which university markets appreciated, and which declined?",
    `Years are based on closing dates. Change is relative to the 2024 median. ${priceRule}`);
  four.answer.textContent = `Largest increase: ${q4.largestIncrease.map(region => `${region} (${pct(q4.rows.find(row => row.region === region).changePct)})`).join(", ")}. Declines: ${q4.declines.map(region => `${region} (${pct(q4.rows.find(row => row.region === region).changePct)})`).join(", ")}.`;
  four.plot.append(bars("Change in median sale price by university",
    "Horizontal axis: percentage change, centered at 0% · Vertical axis: university", sorted(q4.rows, "changePct"), {
      fields: ["changePct"], format: pct, signed: true, highlights: q4.largestIncrease,
      detail: row => `2024: ${money(row.median2024)} (${count(row.count2024)} sales) · 2025: ${money(row.median2025)} (${count(row.count2025)} sales) · Change: ${pct(row.changePct)}`,
    }));

  const five = question("q5", "Time from listing to contract", "Which university markets go under contract fastest and slowest?",
    `Days on market is contract date minus listing date. Both dates are required. ${priceRule}`);
  const describe = (names, rows, field, format) => `${names.join(", ")} (${format(rows.find(row => names.includes(row.region))[field])})`;
  five.answer.textContent = `Fastest: ${describe(q5.fastest, q5.rows, "median", days)}. Slowest: ${describe(q5.slowest, q5.rows, "median", days)}.`;
  five.plot.append(bars("Median days on market by university",
    "Horizontal axis: days from listing to contract · Vertical axis: university", sorted(q5.rows, "median", true), {
      fields: ["median"], format: days, highlights: [...q5.fastest, ...q5.slowest],
      detail: row => `${days(row.median)} · ${count(row.count)} sales with both dates`,
    }));

  const six = question("q6", "Property tax relative to sale price", "Which university markets have the highest and lowest aggregate tax ratios?",
    `Sum of annual tax ÷ sum of sale price for the same sales. Tax must be positive and under 10% of sale price. ${priceRule}`);
  const high = extrema(q6.rows, "ratePct", "max");
  const low = extrema(q6.rows, "ratePct", "min");
  const taxPct = value => pct(value, 4);
  six.answer.textContent = `Highest: ${describe(high, q6.rows, "ratePct", taxPct)}. Lowest: ${describe(low, q6.rows, "ratePct", taxPct)}.`;
  const taxRows = sorted(q6.rows, "ratePct");
  six.plot.append(bars("Annual property tax as a share of sale price",
    "Horizontal axis: tax-to-price ratio (%) · Vertical axis: university", taxRows, {
      fields: ["ratePct"], format: taxPct, highlights: [...high, ...low],
      detail: row => `${count(row.count)} sales · Tax ${money(row.taxTotal)} · Sale price ${money(row.priceTotal)} · Ratio ${taxPct(row.ratePct)}`,
    }), table(["University", "Sales", "Annual tax total", "Sale price total", "Ratio"],
    taxRows.map(row => [row.region, count(row.count), money(row.taxTotal), money(row.priceTotal), taxPct(row.ratePct)]), "Tax ratio details"));
}

function renderInteractive(analysis, rows) {
  const bedrooms = [...new Set(rows.map(row => row.beds).filter(value => value !== null))].sort((a, b) => a - b);
  const cities = analysis.centers.map(row => row.region);
  const universities = analysis.fixed.q6.rows.map(row => row.region);
  const years = [...new Set(rows.map(saleYear).filter(value => value !== null))].sort();
  const dates = rows.map(row => row.sale_date).filter(Boolean).sort();
  const firstDate = dates.at(0);
  const lastDate = dates.at(-1);
  const minimum = (result, names, format, empty) => names.length ? names.map(name => {
    const row = result.rows.find(item => item.region === name);
    return `${name}: ${format(row.median)} (${count(row.count)} sales)`;
  }).join("; ") + "." : empty;
  const medianBars = (title, axis, result, names, format) => bars(title,
    `Horizontal axis: ${axis} · Vertical axis: city`, sorted(result.rows, "median", true), {
      fields: ["median"], format, highlights: names,
      detail: row => `${row.median === null ? "N/A" : format(row.median)} · ${count(row.count)} sales`,
    });

  const seven = question("q7", "Most affordable cities by bedroom count", "Which cities are most affordable for the exact number of bedrooms you need?", priceRule, true);
  const beds = field(seven.controls, "q7-beds", "Exact bedrooms", bedrooms, 3);
  connect([beds], () => {
    const result = analysis.q7(Number(beds.value));
    seven.answer.textContent = minimum(result, result.cheapest, money, "No eligible sales match this bedroom count.");
    seven.plot.replaceChildren(medianBars("Median price for the selected bedroom count", "median sale price (USD)", result, result.cheapest, money));
  });

  const eight = question("q8", "Fastest markets within a price range", "Where do eligible homes in your price range go under contract fastest?",
    `Both limits are inclusive, and both dates are required. ${priceRule}`, true);
  const low = field(eight.controls, "q8-low", "Minimum price (USD)", null, 250000);
  const high = field(eight.controls, "q8-high", "Maximum price (USD)", null, 500000);
  connect([low, high], () => {
    const min = low.valueAsNumber;
    const max = high.valueAsNumber;
    const missing = !Number.isFinite(min) || !Number.isFinite(max);
    const reversed = min > max;
    for (const input of [low, high]) input.setAttribute("aria-invalid", input.value === "" || reversed);
    if (missing || reversed) {
      eight.answer.textContent = missing ? "Enter both a minimum and a maximum price." : "Minimum price must be at or below maximum price.";
      eight.plot.replaceChildren();
      return;
    }
    const result = analysis.q8(min, max);
    eight.answer.textContent = minimum(result, result.fastest, days, "No eligible sales with both dates match this range.");
    eight.plot.replaceChildren(medianBars("Median days on market within the selected range", "days from listing to contract", result, result.fastest, days));
  });

  const nine = question("q9", "Monthly sales by city and year", "Which months recorded the most closings in the selected market?",
    "Includes all prices with a known closing date. Shading marks months outside the collection window.", true);
  const city = field(nine.controls, "q9-city", "City", cities, cities[0]);
  const year = field(nine.controls, "q9-year", "Closing year", years, 2024);
  connect([city, year], () => {
    const result = analysis.q9(city.value, Number(year.value));
    const first = firstDate.startsWith(year.value) ? Number(firstDate.slice(5, 7)) : 1;
    const last = lastDate.startsWith(year.value) ? Number(lastDate.slice(5, 7)) : 12;
    const partial = firstDate.startsWith(year.value) || lastDate.startsWith(year.value);
    const window = partial ? ` Partial year: observed from ${firstDate.startsWith(year.value) ? firstDate : `${year.value}-01-01`} to ${lastDate.startsWith(year.value) ? lastDate : `${year.value}-12-31`}. Zeros outside the window do not describe market activity.` : "";
    const peak = result.peakMonths.length ? `Peak: ${result.peakMonths.map(i => months[i - 1]).join(", ")} (${count(Math.max(...result.counts))} sales${result.peakMonths.length > 1 ? " each" : ""}).` : "No sales were recorded for this city and year.";
    nine.answer.textContent = `${city.value}, ${year.value}. ${peak}${window}`;
    nine.plot.replaceChildren(monthlyChart(result, first, last));
  });

  const ten = question("q10", "Campus distance within budget", "How close to campus are homes within your budget that have enough bedrooms?",
    `Distance is straight-line mileage, not driving distance. ${priceRule}`, true);
  const university = field(ten.controls, "q10-university", "University area", universities, universities[0]);
  const budget = field(ten.controls, "q10-budget", "Maximum budget (USD)", null, 250000);
  const minimumBeds = field(ten.controls, "q10-beds", "Minimum bedrooms", bedrooms, 3);
  connect([university, budget, minimumBeds], () => {
    const max = budget.valueAsNumber;
    budget.setAttribute("aria-invalid", !Number.isFinite(max));
    ten.plot.replaceChildren();
    if (!Number.isFinite(max)) {
      ten.answer.textContent = "Enter a maximum budget.";
      return;
    }
    const args = [university.value, max, Number(minimumBeds.value)];
    const result = analysis.q10(...args);
    if (!result.count) {
      ten.answer.textContent = "No eligible sales match this budget and minimum bedroom count.";
      return;
    }
    if (result.median === null) {
      ten.answer.textContent = `${count(result.count)} matching sales. No campus distances are available.`;
      return;
    }
    const values = q10Sample(rows, ...args).map(row => row.miles_to_campus).filter(value => value !== null);
    ten.answer.textContent = `${count(result.count)} matching sales · Median straight-line distance: ${miles(result.median)} (from ${count(result.distanceCount)} distances).`;
    ten.plot.append(histogram(values, result.median));
  });
}

function renderInsights({ q1, q2, q3 }) {
  const region = "Athens, GA";
  const raw = q2.rows.find(row => row.region === region);
  const screened = q1.rows.find(row => row.region === region);
  const rank = q3.rows.find(row => row.region === region);
  const total = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0);
  const ordinal = value => {
    const suffix = value % 100 >= 11 && value % 100 <= 13 ? "th" :
      { 1: "st", 2: "nd", 3: "rd" }[value % 10] ?? "th";
    return `${value}${suffix}`;
  };
  const values = {
    rawCount: count(total(q2.rows, "count")), lowCount: count(total(q2.rows, "lowCount")),
    highCount: count(total(q2.rows, "highCount")), validCount: count(total(q1.rows, "count")),
    lowerPrice: money(MIN_PRICE), upperPrice: money(MAX_PRICE), maxAthens: money(raw.maxPrice),
    rawMean: money(raw.mean), validMean: money(raw.validMean),
    rawMedian: money(raw.median), rawRank: ordinal(rank.rawRank), validRank: ordinal(rank.validRank),
    riseMarkets: q3.rows.filter(row => row.change === 1).map(row => row.region.split(",")[0]).join(" and "),
    risePlaces: count(q3.rows.find(row => row.region === "Madison, WI").change),
  };
  for (const span of document.querySelectorAll("#p1 [data-insight]")) {
    span.textContent = values[span.dataset.insight];
  }
  const comparison = node("table", undefined, "analysis-table insight-table");
  comparison.createCaption().textContent = "Athens, GA sale prices and city rank";
  const header = comparison.createTHead().insertRow();
  for (const label of ["Measure", "All prices", "Eligible prices"]) {
    const th = node("th", label);
    th.scope = "col";
    header.append(th);
  }
  const body = comparison.createTBody();
  for (const [label, before, after] of [
    ["Mean price", money(raw.mean), money(raw.validMean)],
    ["Median price", money(raw.median), money(screened.median)],
    ["Rank by mean", ordinal(rank.rawRank), ordinal(rank.validRank)],
  ]) {
    const row = body.insertRow();
    const th = node("th", label);
    th.scope = "row";
    row.append(th);
    for (const value of [before, after]) row.insertCell().textContent = value;
  }
  document.querySelector("#insight-price-table").replaceChildren(comparison);
  document.querySelector("#p1-body").hidden = false;
  document.querySelector("#insight-data-status").hidden = true;
}

async function initialize() {
  performance.mark("part2-start");
  const status = document.querySelector("#analysis-status");
  try {
    const response = await fetch("./data/part2_transactions.json");
    if (!response.ok) throw new Error(`Transaction request failed (${response.status})`);
    const source = await response.text();
    performance.mark("part2-downloaded");
    const rows = decodeTransactions(JSON.parse(source));
    performance.mark("part2-decoded");
    const analysis = createAnalysis(rows);
    renderFixed(analysis.fixed);
    renderInteractive(analysis, rows);
    try {
      renderInsights(analysis.fixed);
    } catch (error) {
      document.querySelector("#insight-data-status").textContent = "The price comparison is unavailable.";
      console.error(error);
    }
    try {
      mountExplorer(document.querySelector("#explorer-content"), rows, analysis.centers);
    } catch (error) {
      document.querySelector("#explorer-content").textContent = "Market Explorer is temporarily unavailable.";
      console.error(error);
    }
    status.hidden = true;
  } catch (error) {
    document.querySelector("#insight-data-status").textContent = "The price comparison is unavailable.";
    status.textContent = "Transaction analysis could not load. Open the site over HTTP and refresh to try again.";
    console.error(error);
  } finally {
    document.querySelector("#part2").setAttribute("aria-busy", "false");
  }
  requestAnimationFrame(() => requestAnimationFrame(() => performance.mark("part2-painted")));
}

initialize();
