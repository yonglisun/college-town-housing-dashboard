import { prepareTable } from "./responsive-table.mjs";
import { chartDetail, chartScale, priceTick } from "./chart-details.mjs";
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

function legend(items) {
  const list = node("ul", undefined, "chart-legend");
  for (const [style, label] of items) {
    const entry = node("li", label);
    entry.className = style;
    list.append(entry);
  }
  return list;
}

function bars(title, axis, rows, { fields, format, scaleFormat = format, highlights = [], detail,
  signed = false, series = [], annotation = () => null, subline }) {
  const el = figure(title, axis);
  el.classList.add("bar-figure");
  if (series.length) el.append(legend(series.map((label, index) => [`key-series-${index}`, label])));
  if (signed) el.append(legend([["key-decrease", "− Decrease"], ["key-increase", "+ Increase"]]));
  const maximum = Math.max(0, ...rows.flatMap(row => fields.map(field => Math.abs(row[field] ?? 0))));
  const max = maximum || 1;
  const tickLabels = signed ? [`−${scaleFormat(max)}`, "0%", `+${scaleFormat(max)}`] :
    maximum ? [scaleFormat(0), scaleFormat(max / 2), scaleFormat(max)] : [scaleFormat(0)];
  el.append(chartScale(tickLabels, signed));
  const rowList = node("div", undefined, "analysis-bar-list");
  el.append(rowList);
  for (const row of rows) {
    const line = node("div", undefined, "analysis-bar-row");
    line.dataset.region = row.region;
    if (highlights.includes(row.region)) line.classList.add("is-highlight");
    const label = node("div", undefined, "analysis-bar-label");
    label.append(node("span", row.region));
    const marker = annotation(row);
    if (marker) label.append(node("span", marker, "chart-badge"));
    const metrics = node("div", undefined, "analysis-bar-metrics");
    for (const [index, field] of fields.entries()) {
      const value = row[field];
      const metric = node("div", undefined, "analysis-bar-metric");
      const track = node("div", undefined, "analysis-track");
      track.setAttribute("aria-hidden", "true");
      if (signed) track.classList.add("signed-track");
      const bar = node("span", undefined, `analysis-fill series-${index}`);
      if (value !== null) {
        bar.style.width = `${Math.abs(value) / max * (signed ? 50 : 100)}%`;
        if (signed) bar.style.left = `${value < 0 ? 50 - Math.abs(value) / max * 50 : 50}%`;
        if (value < 0) bar.classList.add("negative");
        track.append(bar);
      }
      const formatted = value === null ? "N/A" : `${signed && value > 0 ? "+" : ""}${format(value)}`;
      const valueLabel = node("span", undefined, "analysis-value");
      if (series[index]) valueLabel.append(node("span", series[index], "series-label"));
      valueLabel.append(formatted);
      metric.append(track, valueLabel);
      metrics.append(metric);
    }
    const meta = node("div", undefined, "analysis-bar-meta");
    if ("count" in row) meta.append(node("small", `${count(row.count)} sales`));
    if ("gapPct" in row) meta.append(node("small", `${pct(row.gapPct)} gap`));
    if (subline) meta.append(node("small", subline(row)));
    meta.append(chartDetail(row.region, detail(row)));
    metrics.append(meta);
    line.append(label, metrics);
    rowList.append(line);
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
  wrap.setAttribute("role", "region");
  wrap.setAttribute("aria-label", label);
  const el = node("table", undefined, "analysis-table");
  el.setAttribute("aria-label", label);
  const head = el.createTHead().insertRow();
  for (const header of headers) {
    const th = node("th", header);
    th.scope = "col";
    head.append(th);
  }
  const body = el.createTBody();
  const markRow = prepareTable(el, label.toLowerCase().replaceAll(" ", "-"), headers);
  rows.forEach(([name, ...values], index) => {
    const row = body.insertRow();
    row.append(node("th", name));
    values.forEach(value => row.insertCell().textContent = value);
    markRow(row, index);
  });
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
  return svg("svg", { viewBox: `0 0 ${width} ${height}`, role: "group", "aria-label": label, class: "analysis-svg" });
}

function mark(el, description) {
  el.append(svg("title", {}, description));
  return el;
}

const plotObservers = new WeakMap();

function responsivePlot(chart, draw) {
  const viewport = node("div", undefined, "chart-viewport");
  chart.append(viewport);
  let lastWidth = 0;
  const observer = new ResizeObserver(([entry]) => {
    const width = Math.floor(entry.contentRect.width);
    if (width <= 0 || width === lastWidth) return;
    lastWidth = width;
    viewport.replaceChildren(draw(width));
  });
  observer.observe(viewport);
  plotObservers.set(chart, observer);
  return chart;
}

function replaceResponsivePlot(parent, chart) {
  for (const child of parent.children) plotObservers.get(child)?.disconnect();
  parent.replaceChildren(...(chart ? [chart] : []));
}

function pointInspector(chart, initial) {
  const readout = node("output", initial, "chart-inspector");
  readout.setAttribute("aria-live", "off");
  chart.append(readout);
  return (target, description) => {
    target.setAttribute("role", "button");
    target.setAttribute("tabindex", "0");
    target.setAttribute("focusable", "true");
    target.setAttribute("aria-label", description);
    const show = () => {
      chart.querySelector(".point-active")?.classList.remove("point-active");
      target.classList.add("point-active");
      readout.textContent = description;
    };
    for (const event of ["focus", "pointerenter", "click"]) target.addEventListener(event, show);
    target.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        show();
      } else if (event.key === "Escape") {
        target.classList.remove("point-active");
        readout.textContent = initial;
      }
    });
  };
}

function slope(rows) {
  const chart = figure("City ranking before and after price eligibility", "Price sample by mean sale price rank · 1 = highest");
  chart.append(legend([["key-highlight", "Changed rank"], ["key-context", "Unchanged rank"]]));
  const inspect = pointInspector(chart, "Focus, hover, or tap a rank line for the city and exact ranks.");
  return responsivePlot(chart, width => {
    const graphic = canvas(width, 432, "Slope chart of all 18 city ranks with direct labels on changed cities.");
    const x1 = 42;
    const x2 = Math.round(width * (width < 470 ? 0.42 : 0.63));
    const y = rank => 36 + 22 * (rank - 1);
    graphic.append(svg("text", { x: x1, y: 17, "text-anchor": "middle" }, "All prices"),
      svg("text", { x: x2, y: 17, "text-anchor": "middle" }, "Eligible prices"));
    for (let i = 1; i <= rows.length; i++) {
      graphic.append(svg("text", { x: x1 - 8, y: y(i) + 4, "text-anchor": "end" }, i),
        svg("text", { x: x2 + 8, y: y(i) + 4 }, i));
    }
    for (const row of [...rows].sort((a, b) => Boolean(a.change) - Boolean(b.change))) {
      const height = y(row.validRank);
      const description = `${row.region}: rank ${row.rawRank} → ${row.validRank}`;
      const target = svg("g", { class: "chart-point rank-point" });
      const endpoints = { x1, x2, y1: y(row.rawRank), y2: height };
      target.append(svg("line", { ...endpoints, class: "rank-hit" }),
        mark(svg("line", { ...endpoints, class: row.change ? "svg-highlight" : "svg-context",
          "data-region": row.region }), description));
      inspect(target, description);
      graphic.append(target);
      if (row.change) {
        const label = `${row.region.split(",")[0]} ${row.change > 0 ? "↑" : "↓"}${Math.abs(row.change)}`;
        graphic.append(svg("text", { x: x2 + 30, y: height + 4, class: "slope-label", "data-rank-change": row.change }, label));
      }
    }
    return graphic;
  });
}

function salesAxis(graphic, x1, x2, y, peak) {
  for (const value of new Set([0, Math.round(peak / 2), peak])) {
    graphic.append(svg("line", { x1, x2, y1: y(value), y2: y(value), class: value ? "svg-grid" : "svg-baseline" }),
      svg("text", { x: x1 - 6, y: y(value) + 4, "text-anchor": "end" }, count(value)));
  }
}

function monthlyChart(result, first, last) {
  const chart = figure("Monthly completed sales", "Y: Number of sales · X: Closing month");
  const keys = result.peakMonths.length ? [["key-diamond", "Peak month"]] : [];
  if (first !== 1 || last !== 12) keys.push(["key-outside", "Outside collection window"]);
  if (keys.length) chart.append(legend(keys));
  const inspect = pointInspector(chart, "Focus, hover, or tap a month for its sales count.");
  return responsivePlot(chart, width => {
    const compact = width < 465;
    const baseline = compact ? 187 : 235;
    const graphic = canvas(width, baseline + (compact ? 55 : 40), "Monthly sales by closing month.");
    const left = 42;
    const right = width - 22;
    const dx = (right - left) / 11;
    const x = i => left + i * dx;
    const peak = Math.max(1, ...result.counts);
    const y = value => baseline - value / peak * (baseline - 28);
    for (let i = 0; i < 12; i++) {
      if (i + 1 < first || i + 1 > last) graphic.append(svg("rect", { x: x(i) - dx / 2,
        y: 18, width: dx, height: baseline - 18, class: "outside-window" }));
    }
    salesAxis(graphic, left, right, y, peak);
    const observed = result.counts.flatMap((value, i) => i + 1 >= first && i + 1 <= last ? [`${x(i)},${y(value)}`] : []);
    graphic.append(svg("polyline", { points: observed.join(" "), class: "svg-line" }));
    result.counts.forEach((value, i) => {
      const isPeak = result.peakMonths.includes(i + 1);
      const outside = i + 1 < first || i + 1 > last;
      const description = `${months[i]}: ${count(value)} recorded sales${outside ? " (outside collection window)" : isPeak ? " (peak month)" : ""}`;
      const target = svg("g", { class: "chart-point", "data-month": i + 1, "data-count": value });
      target.append(svg("circle", { cx: x(i), cy: y(value), r: compact ? 10 : 13, class: "point-hit" }));
      if (isPeak) {
        const r = 6;
        target.append(svg("path", { d: `M${x(i)},${y(value) - r} l${r},${r} l-${r},${r} l-${r},-${r}z`, class: "peak-dot" }));
      } else target.append(svg("circle", { cx: x(i), cy: y(value), r: 4, class: outside ? "outside-dot" : "regular-dot" }));
      inspect(target, description);
      graphic.append(target, svg("text", { x: x(i), y: baseline + 22 + (compact && i % 2 ? 18 : 0),
        "text-anchor": "middle" }, months[i].slice(0, 3)));
    });
    return graphic;
  });
}

function monthData(result, first, last) {
  const details = node("details", undefined, "month-data");
  details.append(node("summary", "View January–December sales counts"));
  const list = node("dl");
  result.counts.forEach((value, i) => {
    const outside = i + 1 < first || i + 1 > last;
    const group = node("div");
    group.dataset.monthCount = String(value);
    if (outside) group.dataset.outside = "true";
    group.append(node("dt", months[i]), node("dd", outside
      ? `${count(value)} recorded · outside collection window`
      : `${count(value)} sales${result.peakMonths.includes(i + 1) ? " · peak" : ""}`));
    list.append(group);
  });
  details.append(list);
  return details;
}

function histogram(values, median) {
  const chart = figure("Campus distance distribution", "Y: Number of sales · X: Miles from campus (straight line)");
  chart.append(legend([["key-median", `Median ${miles(median)}`], ["key-context", `${count(values.length)} sales with a distance`]]));
  const inspect = pointInspector(chart, "Focus, hover, or tap a bar for its range and sales count.");
  const binWidth = 2;
  const bins = Array(Math.max(1, Math.floor(Math.max(...values) / binWidth) + 1)).fill(0);
  for (const value of values) bins[Math.floor(value / binWidth)]++;
  return responsivePlot(chart, width => {
    const baseline = width < 465 ? 188 : 242;
    const graphic = canvas(width, baseline + 37, "Distance histogram with a dashed line marking the median.");
    const left = 51;
    const right = width - 16;
    const x = value => left + value / (bins.length * binWidth) * (right - left);
    const unit = x(binWidth) - left;
    const peak = Math.max(...bins);
    const y = value => baseline - value / peak * (baseline - 31);
    salesAxis(graphic, left, right, y, peak);
    bins.forEach((value, i) => {
      const description = `${i * binWidth} to under ${(i + 1) * binWidth} mi: ${count(value)} sales`;
      const target = svg("g", { class: "chart-point", "data-count": value });
      target.append(svg("rect", { x: x(i * binWidth) + 1, y: Math.min(y(value), baseline - 16),
        width: unit - 2, height: Math.max(16, baseline - y(value)), class: "point-hit" }),
      svg("rect", { x: x(i * binWidth) + 3, y: y(value), width: Math.max(1, unit - 6),
        height: baseline - y(value), class: "histogram-bar" }));
      inspect(target, description);
      graphic.append(target);
    });
    for (let i = 0; i <= bins.length; i++) {
      graphic.append(svg("text", { x: x(i * binWidth), y: baseline + 22, "text-anchor": "middle" }, i * binWidth));
    }
    graphic.append(mark(svg("line", { x1: x(median), x2: x(median), y1: 20, y2: baseline,
      class: "histogram-median" }), `Median: ${miles(median)}`));
    return graphic;
  });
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
    fields: ["median"], format: money, scaleFormat: priceTick, highlights: q1.highest,
    annotation: row => q1.highest.includes(row.region) ? "Highest" : null, detail: row => `${money(row.median)} · ${count(row.count)} eligible sales`,
  }));

  const two = question("q2", "Mean versus median sale price", "Where do average prices differ most from typical prices?",
    "All original prices are included. Gap = (mean − median) ÷ median × 100.");
  const leaders = q2.rows.filter(row => q2.largestGap.includes(row.region));
  two.answer.textContent = leaders.map(row => `${row.region} has the largest gap (${pct(row.gapPct)}). It has ${count(row.highCount)} sales above ${money(MAX_PRICE)}, including one at ${money(row.maxPrice)}; applying the eligible price range moves its mean from ${money(row.mean)} to ${money(row.validMean)}.`).join(" ");
  two.plot.append(bars("Mean and median original sale prices by city",
    "Horizontal axis: sale price (USD) · Vertical axis: city", sorted(q2.rows, "gapPct"), {
      fields: ["mean", "median"], format: money, scaleFormat: priceTick, highlights: q2.largestGap, series: ["Mean", "Median"],
      annotation: row => q2.largestGap.includes(row.region) ? "Largest gap" : null,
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
      fields: ["changePct"], format: pct, signed: true, highlights: [...q4.largestIncrease, ...q4.declines],
      annotation: row => q4.largestIncrease.includes(row.region) ? "Largest increase" :
        q4.declines.includes(row.region) ? "Decrease" : null,
      subline: row => `2024: ${money(row.median2024)} · n=${count(row.count2024)}   /   2025: ${money(row.median2025)} · n=${count(row.count2025)}`,
      detail: row => `2024: ${money(row.median2024)} (${count(row.count2024)} sales) · 2025: ${money(row.median2025)} (${count(row.count2025)} sales) · Change: ${pct(row.changePct)}`,
    }));

  const five = question("q5", "Time from listing to contract", "Which university markets go under contract fastest and slowest?",
    `Days on market is contract date minus listing date. Both dates are required. ${priceRule}`);
  const describe = (names, rows, field, format) => `${names.join(", ")} (${format(rows.find(row => names.includes(row.region))[field])})`;
  five.answer.textContent = `Fastest: ${describe(q5.fastest, q5.rows, "median", days)}. Slowest: ${describe(q5.slowest, q5.rows, "median", days)}.`;
  five.plot.append(bars("Median days on market by university",
    "Horizontal axis: days from listing to contract · Vertical axis: university", sorted(q5.rows, "median", true), {
      fields: ["median"], format: days, highlights: [...q5.fastest, ...q5.slowest],
      annotation: row => q5.fastest.includes(row.region) ? "Fastest" : q5.slowest.includes(row.region) ? "Slowest" : null,
      detail: row => `${days(row.median)} · ${count(row.count)} sales with both dates`,
    }));

  const six = question("q6", "Property tax relative to sale price", "Which university markets have the highest and lowest aggregate tax ratios?",
    `Sum of annual tax ÷ sum of sale price for the same sales. Tax must be positive and under 10% of sale price. ${priceRule}`);
  const high = extrema(q6.rows, "ratePct", "max");
  const low = extrema(q6.rows, "ratePct", "min");
  const taxPct = value => pct(value, 4);
  six.answer.textContent = `Highest: ${describe(high, q6.rows, "ratePct", taxPct)}. Lowest: ${describe(low, q6.rows, "ratePct", taxPct)}.`;
  const taxRows = sorted(q6.rows, "ratePct");
  six.plot.append(bars("Annual property tax total ÷ sale price total",
    "Horizontal axis: tax-to-price ratio (%) · Vertical axis: university", taxRows, {
      fields: ["ratePct"], format: taxPct, scaleFormat: pct, highlights: [...high, ...low],
      annotation: row => high.includes(row.region) ? "Highest" : low.includes(row.region) ? "Lowest" : null,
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
  const medianBars = (title, axis, result, names, format, badge) => bars(title,
    `Horizontal axis: ${axis} · Vertical axis: city`, sorted(result.rows, "median", true), {
      fields: ["median"], format, scaleFormat: format === money ? priceTick : format, highlights: names,
      annotation: row => names.includes(row.region) ? badge : null,
      detail: row => `${row.median === null ? "N/A" : format(row.median)} · ${count(row.count)} sales`,
    });

  const seven = question("q7", "Most affordable cities by bedroom count", "Which cities are most affordable for the exact number of bedrooms you need?", priceRule, true);
  const beds = field(seven.controls, "q7-beds", "Exact bedrooms", bedrooms, 3);
  connect([beds], () => {
    const result = analysis.q7(Number(beds.value));
    seven.answer.textContent = minimum(result, result.cheapest, money, "No eligible sales match this bedroom count.");
    seven.plot.replaceChildren(medianBars("Median price for the selected bedroom count", "median sale price (USD)", result, result.cheapest, money, "Lowest"));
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
    eight.plot.replaceChildren(medianBars("Median days on market within the selected range", "days from listing to contract", result, result.fastest, days, "Fastest"));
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
    const monthListOpen = nine.plot.querySelector(".month-data")?.open ?? false;
    replaceResponsivePlot(nine.plot, monthlyChart(result, first, last));
    const monthList = monthData(result, first, last);
    monthList.open = monthListOpen;
    nine.plot.append(monthList);
  });

  const ten = question("q10", "Campus distance within budget", "How close to campus are homes within your budget that have enough bedrooms?",
    `Distance is straight-line mileage, not driving distance. ${priceRule}`, true);
  const university = field(ten.controls, "q10-university", "University area", universities, universities[0]);
  const budget = field(ten.controls, "q10-budget", "Maximum budget (USD)", null, 250000);
  const minimumBeds = field(ten.controls, "q10-beds", "Minimum bedrooms", bedrooms, 3);
  connect([university, budget, minimumBeds], () => {
    const max = budget.valueAsNumber;
    budget.setAttribute("aria-invalid", !Number.isFinite(max));
    replaceResponsivePlot(ten.plot);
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
    replaceResponsivePlot(ten.plot, histogram(values, result.median));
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
  const markInsightRow = prepareTable(comparison, "athens-insight", ["Measure", "All prices", "Eligible prices"]);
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
    markInsightRow(row, row.sectionRowIndex);
  }
  document.querySelector("#insight-price-table").replaceChildren(comparison);
  document.querySelector("#p1-body").hidden = false;
  document.querySelector("#insight-data-status").hidden = true;
}

async function initialize() {
  performance.mark("part2-start");
  const status = document.querySelector("#analysis-status");
  const message = document.querySelector("#analysis-status-message");
  const announcement = document.querySelector("#analysis-announcement");
  const pendingAnchor = location.hash && !document.getElementById(location.hash.slice(1));
  document.getElementById("analysis-retry").addEventListener("click", () => location.reload());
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
      document.querySelector(".explorer-jumps").hidden = false;
    } catch (error) {
      document.querySelector("#explorer-content").textContent = "Market Explorer is temporarily unavailable.";
      console.error(error);
    }
    status.hidden = true;
    announcement.textContent = "Transaction analysis is ready.";
    performance.mark("part2-interactive");
    if (pendingAnchor && location.hash) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
  } catch (error) {
    document.querySelector("#insight-data-status").textContent = "The price comparison is unavailable.";
    message.textContent = "Transaction data could not load. Retry to open Market Explorer and the analysis questions. The original overview remains available above.";
    status.dataset.state = "error";
    announcement.textContent = "Transaction data could not load. A retry button is available in Market Explorer.";
    document.getElementById("analysis-retry").hidden = false;
    console.error(error);
  } finally {
    document.querySelector("#part2").setAttribute("aria-busy", "false");
  }
  requestAnimationFrame(() => requestAnimationFrame(() => performance.mark("part2-painted")));
}

initialize();
