import { prepareTable } from "./responsive-table.mjs";
import { chartDetail, chartScale, priceTick } from "./chart-details.mjs";
import { cityKey, daysOnMarket, filterTransactions, MAX_PRICE, median, MIN_PRICE, saleYear, validPrice }
  from "./part2-analysis.mjs";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });
const metrics = [
  ["medianPrice", "Median Sale Price", value => currency.format(value).replace(/\.00$/, "")],
  ["sales", "Matching Sales", value => decimal.format(value)],
  ["medianDom", "Median Days on Market", value => `${decimal.format(value)} days`],
  ["medianDistance", "Median Distance to Campus", value => `${decimal.format(value)} mi`],
];
const numberValue = value => value?.trim() ? Number(value) : NaN;
const display = (value, format) => value === null ? "N/A" : format(value);

function summarize(rows) {
  const dom = rows.map(daysOnMarket).filter(value => value !== null);
  return {
    sales: rows.length,
    medianPrice: median(rows.map(row => row.sale_price)),
    medianDom: median(dom),
    domCount: dom.length,
    medianDistance: median(rows.map(row => row.miles_to_campus).filter(value => value !== null)),
  };
}

export function createExplorer(rows, centers) {
  const eligible = rows.filter(validPrice);
  const cities = centers.map(row => row.region);
  const universities = [...new Set(rows.map(row => row.university))].sort();
  const years = [...new Set(rows.map(saleYear).filter(value => value !== null))].sort();
  const bedrooms = [...new Set(rows.map(row => row.beds).filter(value => value !== null))].sort((a, b) => a - b);
  const distances = rows.map(row => row.miles_to_campus).filter(value => value !== null);
  const minimum = Math.min(...distances);
  const maximum = Math.max(...distances);
  const options = { cities, universities, years, bedrooms, minimum, maximum };
  const defaults = { mode: "city", market: "", year: null, bedrooms: null, minPrice: MIN_PRICE,
    maxPrice: MAX_PRICE, minDistance: minimum, maxDistance: maximum, basement: "Any",
    compareMode: "city", marketA: cities[0], marketB: cities[1] };
  const markets = mode => mode === "university" ? universities : cities;
  const bounds = (value, min, max, fallback) => value >= min && value <= max ? value : fallback;

  function fromURL(url) {
    const p = url.searchParams;
    const mode = p.get("mode") === "university" ? "university" : "city";
    const market = p.get("market");
    const year = numberValue(p.get("year"));
    const beds = numberValue(p.get("beds"));
    const basement = p.get("basement");
    let minPrice = bounds(numberValue(p.get("minPrice")), MIN_PRICE, MAX_PRICE, MIN_PRICE);
    let maxPrice = bounds(numberValue(p.get("maxPrice")), MIN_PRICE, MAX_PRICE, MAX_PRICE);
    let minDistance = bounds(numberValue(p.get("minDistance")), minimum, maximum, minimum);
    let maxDistance = bounds(numberValue(p.get("maxDistance")), minimum, maximum, maximum);
    if (minPrice > maxPrice) [minPrice, maxPrice] = [MIN_PRICE, MAX_PRICE];
    if (minDistance > maxDistance) [minDistance, maxDistance] = [minimum, maximum];
    const compareMode = p.get("compare") === "university" ? "university" : "city";
    const comparison = markets(compareMode);
    return { mode, market: markets(mode).includes(market) ? market : "",
      year: years.includes(year) ? year : null, bedrooms: bedrooms.includes(beds) ? beds : null,
      minPrice, maxPrice, minDistance, maxDistance, basement: ["Yes", "No", "Unknown"].includes(basement) ? basement : "Any",
      compareMode, marketA: comparison.includes(p.get("a")) ? p.get("a") : comparison[0],
      marketB: comparison.includes(p.get("b")) ? p.get("b") : comparison[1] };
  }

  function writeURL(url, state) {
    const map = { mode: "mode", market: "market", year: "year", bedrooms: "beds", minPrice: "minPrice",
      maxPrice: "maxPrice", minDistance: "minDistance", maxDistance: "maxDistance", basement: "basement",
      compareMode: "compare", marketA: "a", marketB: "b" };
    for (const [key, param] of Object.entries(map)) {
      const initial = key === "marketA" ? markets(state.compareMode)[0] :
        key === "marketB" ? markets(state.compareMode)[1] : defaults[key];
      if (state[key] === initial) url.searchParams.delete(param);
      else url.searchParams.set(param, state[key]);
    }
    return url;
  }

  function calculate(state) {
    const { year, bedrooms: beds, minPrice, maxPrice, minDistance, maxDistance, basement } = state;
    const shared = filterTransactions(eligible, { year, bedrooms: beds, minPrice, maxPrice, minDistance, maxDistance, basement });
    const cityGroups = new Map();
    const universityGroups = new Map();
    for (const row of shared) {
      for (const [map, name] of [[cityGroups, cityKey(row)], [universityGroups, row.university]]) {
        if (!map.has(name)) map.set(name, []);
        map.get(name).push(row);
      }
    }
    const groups = mode => mode === "university" ? universityGroups : cityGroups;
    const cache = new Map();
    function stats(name, mode) {
      const key = `${mode}:${name}`;
      if (!cache.has(key)) cache.set(key, summarize(groups(mode).get(name) ?? []));
      return cache.get(key);
    }
    const matching = state.market ? stats(state.market, state.mode) : summarize(shared);
    const names = state.market ? [state.market] : markets(state.mode);
    return { matching, groups: names.map(market => ({ market, ...stats(market, state.mode) })),
      comparison: [state.marketA, state.marketB].map(market => ({ market, ...stats(market, state.compareMode) })),
      cityStats: city => stats(city, "city") };
  }
  return { options, defaults, markets, fromURL, writeURL, calculate };
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function labeled(parent, name, text, type) {
  const label = element("label", text);
  const control = element(type === "select" ? "select" : "input");
  control.id = `ex-${name}`;
  if (type !== "select") {
    control.type = type;
    control.step = "any";
    if (type === "number") control.inputMode = "decimal";
  }
  label.append(control);
  parent.append(label);
  return control;
}

function choices(control, values, selected) {
  const previous = control.dataset.options;
  const key = JSON.stringify(values);
  if (previous !== key) {
    control.replaceChildren(...values.map(value => Array.isArray(value)
      ? new Option(value[1], value[0]) : new Option(value, value)));
    control.dataset.options = key;
  }
  control.value = selected ?? "";
}

function panel(root, text) {
  const section = element("section", undefined, "explorer-panel");
  section.append(element("h3", text));
  root.append(section);
  return section;
}

function metricList(parent, summary, showDomCount = true) {
  const list = element("dl", undefined, "explorer-metrics");
  for (const [key, label, format] of metrics) {
    const card = element("div");
    const value = element("dd", display(summary[key], format));
    value.dataset.metric = key;
    value.dataset.value = summary[key] ?? "";
    card.append(element("dt", label), value);
    if (key === "medianDom" && showDomCount) value.append(element("small", `${decimal.format(summary.domCount)} sales with both dates`));
    list.append(card);
  }
  parent.replaceChildren(list);
}

function svg(tag, attrs = {}) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function buildMap(root, centers, selectCity) {
  const stage = element("div", undefined, "explorer-map");
  stage.setAttribute("role", "group");
  stage.setAttribute("aria-label", "Map of college town markets");
  const graphic = svg("svg", { viewBox: "0 0 700 392", preserveAspectRatio: "none", "aria-hidden": "true" });
  const land = svg("g", { class: "map-land" });
  const leaders = svg("g", { class: "map-leaders" });
  graphic.append(land, leaders);
  const hint = element("span", "", "map-city-hint");
  hint.setAttribute("aria-hidden", "true");
  stage.append(graphic, hint);
  const popup = element("div", "Select a city on the map to see its matching sales.", "map-popup");
  popup.setAttribute("role", "status");
  const status = element("p", "", "explorer-note");
  const attribution = element("p", "Basemap: ", "explorer-note");
  const credit = element("a", "Made with Natural Earth");
  credit.href = "https://www.naturalearthdata.com/";
  attribution.append(credit, ". City markers use the median latitude and longitude of each city’s recorded sales. Popup values use the current non-geographic filters.");
  const mapKey = element("ul", undefined, "chart-legend map-key");
  for (const [className, label] of [["key-city", "City"],
    ["key-selected-city", "Selected city"], ["key-leader", "Line to actual city position"]]) {
    mapKey.append(element("li", label, className));
  }
  root.append(stage, mapKey, popup, status, attribution);

  const markers = centers.map(({ region, longitude, latitude }) => {
    const button = element("button", undefined, "map-marker");
    button.type = "button";
    button.dataset.city = region;
    button.setAttribute("aria-label", `Select ${region}`);
    button.setAttribute("aria-pressed", "false");
    for (const event of ["pointerenter", "focus"]) button.addEventListener(event, () => { hint.textContent = region; });
    for (const event of ["pointerleave", "blur"]) button.addEventListener(event, () => { hint.textContent = ""; });
    button.addEventListener("click", () => selectCity(region));
    stage.append(button);
    return { button, region, x: (longitude + 128) * 10, y: (51 - latitude) * 14 };
  });

  function place() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const used = [];
    const lines = [];
    const gap = width < 390 ? 34 : 37;
    for (const marker of markers) {
      const x = marker.x * width / 700;
      const y = marker.y * height / 392;
      let position;
      for (let radius = 0; radius <= 168 && !position; radius += 7) {
        for (let i = 0; i < (radius === 0 ? 1 : 16); i++) {
          const a = i * Math.PI / 8;
          const candidate = [x + Math.cos(a) * radius, y + Math.sin(a) * radius];
          if (candidate[0] < 17 || candidate[0] > width - 17 || candidate[1] < 17 || candidate[1] > height - 17) continue;
          if (used.every(([mx, my]) => Math.hypot(mx - candidate[0], my - candidate[1]) >= gap)) {
            position = candidate;
            break;
          }
        }
      }
      const [px, py] = position ?? [x, y];
      used.push([px, py]);
      marker.button.style.left = `${px / width * 100}%`;
      marker.button.style.top = `${py / height * 100}%`;
      if (px !== x || py !== y) lines.push(svg("line", { x1: marker.x, y1: marker.y,
        x2: px * 700 / width, y2: py * 392 / height }));
    }
    leaders.replaceChildren(...lines.flatMap(line => [line, svg("circle", {
      cx: line.getAttribute("x1"), cy: line.getAttribute("y1"), r: 1.7,
    })]));
  }
  const resize = new ResizeObserver(place);
  resize.observe(stage);

  fetch("./data/explorer-basemap.json").then(response => {
    if (!response.ok) throw new Error("Basemap unavailable");
    return response.json();
  }).then(paths => land.replaceChildren(...paths.map(d => svg("path", { d }))))
    .catch(() => { status.textContent = "Basemap unavailable. City markers and all other analysis remain usable."; });

  return (state, result) => {
    for (const { button, region } of markers) button.setAttribute("aria-pressed", String(state.mode === "city" && state.market === region));
    if (state.mode === "city" && state.market) {
      const summary = result.cityStats(state.market);
      popup.textContent = `${state.market} · ${decimal.format(summary.sales)} matching sales · Median price: ${display(summary.medianPrice, metrics[0][2])}`;
    } else popup.textContent = "Select a city on the map to see its matching sales.";
  };
}

export function mountExplorer(root, rows, centers) {
  const explorer = createExplorer(rows, centers);
  const { options, defaults, markets } = explorer;
  let state = explorer.fromURL(new URL(location.href));
  let result;
  let sort = { key: "market", direction: "ascending" };
  const filters = panel(root, "Filters");
  filters.classList.add("explorer-filters");
  const controls = element("div", undefined, "explorer-controls");
  const extraFields = element("div", undefined, "explorer-controls");
  const advanced = element("details", undefined, "explorer-advanced");
  advanced.id = "explorer-advanced";
  advanced.append(element("summary", "Advanced filters"));
  const inputs = {
    mode: labeled(controls, "mode", "Market type", "select"),
    market: labeled(controls, "market", "Market", "select"),
    year: labeled(controls, "year", "Closing year", "select"),
    bedrooms: labeled(extraFields, "bedrooms", "Exact bedrooms", "select"),
    minPrice: labeled(extraFields, "minPrice", "Minimum price (USD)", "number"),
    maxPrice: labeled(extraFields, "maxPrice", "Maximum price (USD)", "number"),
    basement: labeled(extraFields, "basement", "Basement", "select"),
  };
  const distance = element("fieldset", undefined, "distance-filter");
  distance.append(element("legend", "Campus distance (straight-line miles)"));
  const distanceInputs = element("div", undefined, "explorer-controls");
  inputs.minDistance = labeled(distanceInputs, "minDistance", "Minimum distance (mi)", "number");
  inputs.maxDistance = labeled(distanceInputs, "maxDistance", "Maximum distance (mi)", "number");
  const tracks = element("div", undefined, "distance-tracks");
  const minSlider = labeled(tracks, "minSlider", "Minimum distance slider", "range");
  const maxSlider = labeled(tracks, "maxSlider", "Maximum distance slider", "range");
  distance.append(distanceInputs, tracks);
  for (const slider of [minSlider, maxSlider]) {
    slider.min = options.minimum;
    slider.max = options.maximum;
    // The number fields can represent arbitrary boundary values; the tracks mirror them exactly.
    slider.step = "any";
  }

  const actions = element("div", undefined, "explorer-actions");
  const reset = element("button", "Reset Filters");
  const share = element("button", "Copy Link");
  for (const button of [reset, share]) button.type = "button";
  const feedback = element("p", "", "explorer-note");
  feedback.setAttribute("role", "status");
  actions.append(reset, share);
  const applied = element("p", "", "active-filters");
  applied.id = "explorer-active-filters";
  applied.setAttribute("role", "status");
  advanced.append(extraFields, distance);
  filters.append(controls, advanced, applied, actions, feedback);
  const showMetrics = element("a", "View KPIs", "mobile-results-link");
  showMetrics.setAttribute("aria-label", "View matching sales KPIs");
  showMetrics.href = "#explorer-overview";
  actions.append(showMetrics);
  const compact = matchMedia("(max-width: 760px)");
  const syncDisclosure = () => { advanced.open = !compact.matches; };
  compact.addEventListener("change", syncDisclosure);
  syncDisclosure();
  const summary = panel(root, "Matching sales overview");
  summary.classList.add("explorer-overview");
  summary.id = "explorer-overview";
  const empty = element("p", "", "explorer-note");
  const emptyReset = element("button", "Reset filters", "secondary-action empty-reset");
  emptyReset.type = "button";
  emptyReset.hidden = true;
  emptyReset.addEventListener("click", () => { reset.click(); reset.focus(); });
  const kpiAnnouncement = element("p", "", "visually-hidden");
  kpiAnnouncement.setAttribute("role", "status");
  const cards = element("div");
  summary.append(empty, emptyReset, cards, kpiAnnouncement);
  const mapRoot = panel(root, "Market map");
  mapRoot.id = "explorer-map-panel";
  let updateMap = () => {};
  try {
    updateMap = buildMap(mapRoot, centers, market => {
      state = { ...state, mode: "city", market };
      commit();
    });
  } catch {
    mapRoot.append(element("p", "The map is unavailable. Use the market filter to select a city."));
  }

  const compare = panel(root, "Compare two markets");
  compare.id = "explorer-compare-panel";
  compare.append(element("p", "Market A and Market B use the year, bedrooms, price, distance and basement filters above. Each uses its own geographic selection.", "explorer-note"));
  const compareControls = element("div", undefined, "explorer-controls");
  inputs.compareMode = labeled(compareControls, "compareMode", "Market type for comparison", "select");
  inputs.marketA = labeled(compareControls, "marketA", "Market A", "select");
  inputs.marketB = labeled(compareControls, "marketB", "Market B", "select");
  const compared = element("div", undefined, "comparison-grid");
  compare.append(compareControls, compared);

  const results = panel(root, "Market results");
  results.id = "explorer-results-panel";
  results.append(element("p", "Select a column heading to sort. N/A values always appear last.", "explorer-note"));
  const priceChart = element("figure", undefined, "explorer-price-chart");
  results.append(priceChart);
  const tableWrap = element("div", undefined, "analysis-table-wrap");
  tableWrap.setAttribute("role", "region");
  tableWrap.setAttribute("aria-label", "Sortable market results");
  const table = element("table", undefined, "analysis-table explorer-table");
  table.setAttribute("aria-label", "Market results");
  const headings = table.createTHead().insertRow();
  const body = table.createTBody();
  tableWrap.append(table);
  const fields = [["market", "Market", value => value], ...metrics];
  const sortControls = element("div", undefined, "explorer-controls mobile-sort");
  const sortField = labeled(sortControls, "sortField", "Sort results by", "select");
  const sortDirection = labeled(sortControls, "sortDirection", "Sort direction", "select");
  choices(sortField, fields.map(([key, name]) => [key, name]), sort.key);
  choices(sortDirection, [["ascending", "Ascending"], ["descending", "Descending"]], sort.direction);
  for (const control of [sortField, sortDirection]) {
    control.addEventListener("input", () => {
      sort = { key: sortField.value, direction: sortDirection.value };
      renderTable();
    });
  }
  results.append(sortControls, tableWrap);
  const headers = fields.map(([key, name]) => {
    const header = element("th");
    header.scope = "col";
    const button = element("button", name);
    button.type = "button";
    const icon = svg("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" });
    const path = svg("path");
    icon.append(path);
    button.append(icon);
    button.addEventListener("click", () => {
      sort = { key, direction: sort.key === key && sort.direction === "ascending" ? "descending" : "ascending" };
      renderTable();
    });
    header.append(button);
    headings.append(header);
    return { key, header, path };
  });

  const markResultRow = prepareTable(table, "explorer-results", fields.map(([, name]) => name));

  function renderTable() {
    sortField.value = sort.key;
    sortDirection.value = sort.direction;
    for (const { key, header, path } of headers) {
      if (key === sort.key) header.setAttribute("aria-sort", sort.direction);
      else header.removeAttribute("aria-sort");
      path.setAttribute("d", key !== sort.key ? "M5 6l3-3 3 3M5 10l3 3 3-3" :
        sort.direction === "ascending" ? "M4 10l4-4 4 4" : "M4 6l4 4 4-4");
    }
    const ordered = [...result.groups].sort((a, b) => {
      const left = a[sort.key];
      const right = b[sort.key];
      if (left === null || right === null) return Number(left === null) - Number(right === null);
      const order = typeof left === "string" ? left.localeCompare(right) : left - right;
      return (sort.direction === "ascending" ? order : -order) || a.market.localeCompare(b.market);
    });
    body.replaceChildren(...ordered.map((row, index) => {
      const tr = element("tr");
      for (const [key, , format] of fields) {
        const cell = element(key === "market" ? "th" : "td", display(row[key], format));
        if (key === "market") cell.scope = "row";
        cell.dataset.value = row[key] ?? "";
        tr.append(cell);
      }
      markResultRow(tr, index);
      return tr;
    }));
  }

  function sync() {
    const modes = [["city", "City"], ["university", "University area"]];
    choices(inputs.mode, modes, state.mode);
    choices(inputs.market, [["", state.mode === "city" ? "All cities" : "All university areas"], ...markets(state.mode)], state.market);
    choices(inputs.year, [["", "All years"], ...options.years], state.year);
    choices(inputs.bedrooms, [["", "Any bedroom count"], ...options.bedrooms], state.bedrooms);
    choices(inputs.basement, ["Any", "Yes", "No", "Unknown"], state.basement);
    choices(inputs.compareMode, modes, state.compareMode);
    for (const key of ["marketA", "marketB"]) choices(inputs[key], markets(state.compareMode), state[key]);
    for (const key of ["minPrice", "maxPrice", "minDistance", "maxDistance"]) {
      inputs[key].value = state[key];
      inputs[key].removeAttribute("aria-invalid");
    }
    minSlider.value = state.minDistance;
    maxSlider.value = state.maxDistance;
    const length = options.maximum - options.minimum;
    tracks.style.setProperty("--distance-left", `${100 * (state.minDistance - options.minimum) / length}%`);
    tracks.style.setProperty("--distance-right", `${100 * (state.maxDistance - options.minimum) / length}%`);
  }

  function commit(message = "") {
    const start = performance.now();
    sync();
    history.replaceState(null, "", explorer.writeURL(new URL(location.href), state));
    result = explorer.calculate(state);
    metricList(cards, result.matching);
    const active = [
      state.market || (state.mode === "city" ? "All cities" : "All university areas"),
      state.year || "All years",
      state.bedrooms === null ? null : `${state.bedrooms} beds`,
      `${metrics[0][2](state.minPrice)}–${metrics[0][2](state.maxPrice)}`,
      state.minDistance === defaults.minDistance && state.maxDistance === defaults.maxDistance
        ? null : `${decimal.format(state.minDistance)}–${decimal.format(state.maxDistance)} mi`,
      state.basement === "Any" ? null : `Basement: ${state.basement}`,
    ];
    applied.textContent = active.filter(Boolean).join(" · ");
    empty.textContent = result.matching.sales ? "" :
      "No matching sales. Widen the price or distance range, or reset the filters.";
    emptyReset.hidden = result.matching.sales > 0;
    const metricsText = metrics.filter(([key]) => key !== "sales").map(([key, label, format]) =>
      `${label}: ${display(result.matching[key], format)}`).join(". ");
    const verbal = result.matching.sales ?
      `${decimal.format(result.matching.sales)} matching sales. ${metricsText}.` : empty.textContent;
    if (kpiAnnouncement.textContent !== verbal) kpiAnnouncement.textContent = verbal;
    updateMap(state, result);
    compared.replaceChildren(...result.comparison.map((entry, i) => {
      const card = element("article");
      const stats = element("div");
      card.className = "comparison-card";
      card.dataset.market = ["a", "b"][i];
      const label = element("h4", entry.market);
      label.prepend(element("span", `Market ${["A", "B"][i]}`, "comparison-side"));
      card.append(label, stats);
      metricList(stats, entry);
      return card;
    }));
    renderTable();
    const prices = [...result.groups].sort((a, b) =>
      (b.medianPrice ?? -Infinity) - (a.medianPrice ?? -Infinity));
    const caption = element("figcaption", "Median sale price by market (USD)");
    priceChart.replaceChildren(caption);
    const maximum = prices[0]?.medianPrice;
    const money = metrics[0][2];
    if (maximum) priceChart.append(chartScale([priceTick(0), priceTick(maximum / 2), priceTick(maximum)]));
    const plot = element("div", undefined, "explorer-price-list");
    for (const row of prices) {
      const line = element("div", undefined, "explorer-price-row");
      if (row.medianPrice === maximum && maximum !== null) line.classList.add("is-highlight");
      const label = element("div", row.market);
      if (row.medianPrice === maximum && maximum !== null) label.append(element("span", "Highest", "chart-badge"));
      const track = element("span", undefined, "analysis-track");
      track.setAttribute("aria-hidden", "true");
      if (row.medianPrice !== null && maximum) {
        const fill = element("span", undefined, "analysis-fill");
        fill.style.width = `${100 * row.medianPrice / maximum}%`;
        track.append(fill);
      }
      const value = element("span", display(row.medianPrice, money), "analysis-value");
      const details = chartDetail(row.market, `${display(row.medianPrice, money)} · ${decimal.format(row.sales)} matching sales`);
      line.append(label, track, value, details);
      plot.append(line);
    }
    if (!maximum) priceChart.append(element("p", "No median prices for the current selection.", "explorer-note"));
    priceChart.append(plot);
    feedback.textContent = message;
    performance.clearMeasures("explorer-update");
    performance.measure("explorer-update", { start, end: performance.now() });
  }

  for (const key of ["mode", "market", "year", "bedrooms", "basement", "compareMode", "marketA", "marketB"]) {
    inputs[key].addEventListener("input", () => {
      const value = inputs[key].value;
      state[key] = ["year", "bedrooms"].includes(key) ? value ? Number(value) : null : value;
      if (key === "mode") state.market = "";
      if (key === "compareMode") [state.marketA, state.marketB] = markets(value);
      commit();
    });
  }
  for (const [lower, upper, min, max, label] of [
    ["minPrice", "maxPrice", MIN_PRICE, MAX_PRICE, "Price"],
    ["minDistance", "maxDistance", options.minimum, options.maximum, "Distance"],
  ]) {
    const apply = () => {
      const low = inputs[lower].valueAsNumber;
      const high = inputs[upper].valueAsNumber;
      const valid = Number.isFinite(low) && Number.isFinite(high) && low >= min && high <= max && low <= high;
      if (!valid) {
        for (const key of [lower, upper]) inputs[key].setAttribute("aria-invalid", "true");
        feedback.textContent = `${label}: enter a minimum and maximum between ${decimal.format(min)} and ${decimal.format(max)}, with minimum at or below maximum. Showing the last valid results.`;
        return;
      }
      state[lower] = low;
      state[upper] = high;
      commit();
    };
    for (const key of [lower, upper]) inputs[key].addEventListener("input", apply);
  }
  minSlider.addEventListener("input", () => {
    state.minDistance = Math.min(minSlider.valueAsNumber, state.maxDistance);
    commit();
  });
  maxSlider.addEventListener("input", () => {
    state.maxDistance = Math.max(maxSlider.valueAsNumber, state.minDistance);
    commit();
  });
  reset.addEventListener("click", () => {
    state = { ...defaults };
    commit("Filters reset.");
  });
  share.addEventListener("click", async () => {
    const url = location.href;
    try {
      await navigator.clipboard.writeText(url);
      feedback.textContent = "Link copied.";
    } catch {
      const manual = element("input");
      manual.value = url;
      manual.readOnly = true;
      manual.setAttribute("aria-label", "Shareable view URL");
      feedback.replaceChildren(document.createTextNode("Copy this link: "), manual);
      manual.select();
    }
  });
  window.addEventListener("popstate", () => {
    state = explorer.fromURL(new URL(location.href));
    commit();
  });
  commit();
}
