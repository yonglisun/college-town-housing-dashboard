import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const combined = { mode: "university", market: "Purdue University", year: 2025, bedrooms: 3,
  minPrice: 200000, maxPrice: 500000, minDistance: 2, maxDistance: 6.5, basement: "Yes" };
const fallback = { mode: "city", market: "" };
const scenarios = [
  {}, { mode: "city", market: "Madison, WI" }, { mode: "university", market: "Purdue University" },
  { year: 2025 }, { bedrooms: 3 }, { minPrice: 200000, maxPrice: 500000 },
  { minDistance: 2, maxDistance: 6.5 }, { basement: "Yes" }, { basement: "No" },
  { basement: "Unknown" }, combined, { ...combined, maxDistance: 2.5 },
  { ...combined, market: "University of Michigan" },
  { ...combined, mode: "city", market: "Ann Arbor, MI" },
  { ...combined, mode: "city", market: "Lafayette, IN" },
  { minPrice: 10000, maxPrice: 10000, market: "Madison, WI" },
  { ...fallback, market: "Davis, CA" },
];
const expected = JSON.parse(execFileSync("python3", [fileURLToPath(new URL("./explorer_reference.py", import.meta.url))],
  { input: JSON.stringify(scenarios), encoding: "utf8" }));

export async function checkExplorer({ send, evaluate, ready, viewport, origin }) {
  const fixed = () => evaluate(() => document.getElementById("market-results").innerText);
  const original = await fixed();
  const capture = (scope = null) => evaluate(scope => {
    const panel = scope ? document.querySelector(scope) : document.querySelector("#explorer-content > section:nth-child(2)");
    const result = Object.fromEntries([...panel.querySelectorAll("[data-metric]")].map(el =>
      [el.dataset.metric, el.dataset.value === "" ? null : Number(el.dataset.value)]));
    result.domCount = Number(panel.querySelector(".explorer-metrics small").textContent.split(" ")[0].replaceAll(",", ""));
    return result;
  }, scope);
  const reset = () => evaluate(() => document.querySelector(".explorer-actions button").click());
  const set = (fields) => evaluate(fields => {
    for (const [key, value] of Object.entries(fields)) {
      const input = document.getElementById(`ex-${key}`);
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }, fields);
  const latency = [];
  const assertStats = async (index, scope) => {
    assert.deepEqual(await capture(scope), expected[index], JSON.stringify(scenarios[index]));
    latency.push(await evaluate(() => performance.getEntriesByName("explorer-update").at(-1).duration));
  };
  await viewport(1440, 1000, false);
  for (let i = 0; i <= 10; i++) {
    await reset();
    await set(scenarios[i]);
    await assertStats(i);
  }
  assert.notEqual(expected[8].sales, expected[9].sales);
  await set({ maxSlider: 2.5 });
  assert.equal(await evaluate(() => document.getElementById("ex-maxDistance").value), "2.5");
  await assertStats(11);
  await set({ maxDistance: 6.5 });
  assert.equal(await evaluate(() => document.getElementById("ex-maxSlider").value), "6.5");
  await set({ minSlider: 2.1 });
  assert.equal(await evaluate(() => document.getElementById("ex-minDistance").value), "2.1");
  await set({ minDistance: 2 });
  assert.equal(await evaluate(() => document.getElementById("ex-minSlider").value), "2");
  await set({ minDistance: -1 });
  assert.equal(await evaluate(() => document.getElementById("ex-minDistance").getAttribute("aria-invalid")), "true");
  await assertStats(10);
  await set({ minDistance: 7 });
  assert.match(await evaluate(() => document.querySelector(".explorer-actions + p").textContent), /last valid/);
  await set({ minDistance: 2 });
  await set({ marketB: "Lafayette, IN", marketA: "Ann Arbor, MI" });
  await assertStats(13, "[data-market=a]");
  await assertStats(14, "[data-market=b]");
  await set({ compareMode: "university", marketA: "University of Michigan", marketB: "Purdue University" });
  await assertStats(12, "[data-market=a]");
  await assertStats(10, "[data-market=b]");
  assert.equal(expected[12].sales > 0, true);

  await evaluate(() => {
    const url = new URL(location.href);
    url.hash = "market-explorer";
    history.replaceState(null, "", url);
  });
  const shared = await evaluate(() => location.href);
  await send("Page.bringToFront");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Browser.grantPermissions", { origin, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await evaluate(() => document.querySelector(".explorer-actions button:nth-child(2)").click());
  assert.equal(await evaluate(() => navigator.clipboard.readText()), shared);
  await send("Page.reload", { ignoreCache: true });
  await ready();
  await assertStats(10);
  assert.equal(await evaluate(() => location.href), shared);
  assert.match(await evaluate(() => document.getElementById("explorer-active-filters").textContent),
    /Purdue University.*2025.*3 beds.*2–6.5 mi.*Basement: Yes/);
  await assertStats(12, "[data-market=a]");
  // Opening the copied URL in a separate browser page must reconstruct the view.
  const { targetId } = await send("Target.createTarget", { url: shared });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  let newView;
  try {
    for (let attempt = 0; attempt < 80 && !newView; attempt++) {
      const data = await send("Runtime.evaluate", {
        expression: `(() => {
          const entries = document.querySelectorAll("#explorer-content > section:nth-child(2) [data-metric]");
          return entries.length ? { href: location.href, metrics: [...entries].map(entry => entry.dataset.value) } : null;
        })()`, returnByValue: true,
      }, sessionId);
      newView = data.result?.value;
      if (!newView) await new Promise(resolve => setTimeout(resolve, 50));
    }
  } finally {
    await send("Target.closeTarget", { targetId });
  }
  assert.equal(newView?.href, shared);
  assert.deepEqual(newView.metrics.map(Number), [expected[10].medianPrice, expected[10].sales,
    expected[10].medianDom, expected[10].medianDistance]);

  await reset();
  assert.equal(await evaluate(() => location.search), "");
  assert.equal(await evaluate(() => location.hash), "#market-explorer");
  await evaluate(() => document.querySelector('[data-city="Davis, CA"]').click());
  assert.equal(await evaluate(() => document.getElementById("ex-market").value), "Davis, CA");
  await assertStats(16);
  assert.match(await evaluate(() => document.querySelector(".map-popup").textContent), /Davis, CA.*941.*889,000/);
  await set({ market: "Madison, WI" });
  assert.equal(await evaluate(() => document.querySelector(".map-marker[aria-pressed=true]").dataset.city), "Madison, WI");
  await set({ minPrice: 10000, maxPrice: 10000 });
  await assertStats(15);
  assert.match(await evaluate(() => document.querySelector("#explorer-content > section:nth-child(2) p").textContent), /No matching sales/);

  await reset();
  const track = await evaluate(async () => {
    const input = document.getElementById("ex-minSlider");
    input.scrollIntoView({ block: "center", behavior: "instant" });
    await new Promise(resolve => requestAnimationFrame(resolve));
    const r = input.getBoundingClientRect();
    return { left: r.left, right: r.right, y: r.top + r.height / 2 };
  });
  for (const [start, end, key, initial, compare] of [
    [track.left + 12, track.left + 65, "minDistance", 0.2, (a, b) => a > b],
    [track.right - 12, track.right - 65, "maxDistance", 15.1, (a, b) => a < b],
  ]) {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: start, y: track.y });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: start, y: track.y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: end, y: track.y, button: "left", buttons: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: end, y: track.y, button: "left", clickCount: 1 });
    const actual = await evaluate(key => Number(document.getElementById(`ex-${key}`).value), key);
    assert(compare(actual, initial), `Pointer drag did not update ${key}: ${actual}`);
  }
  await reset();
  const tableState = (label = null) => evaluate(label => {
    const headers = [...document.querySelectorAll(".explorer-table thead th")];
    if (label) headers.find(th => th.querySelector("button").textContent === label).querySelector("button").click();
    const active = headers.findIndex(th => th.hasAttribute("aria-sort"));
    return { direction: headers[active].getAttribute("aria-sort"),
      values: [...document.querySelectorAll(".explorer-table tbody tr")].map(row => row.children[active].dataset.value) };
  }, label);
  for (const [label, numeric] of [["Market", false], ["Matching Sales", true], ["Median Sale Price", true], ["Median Days on Market", true], ["Median Distance to Campus", true]]) {
    const first = await tableState(label);
    const second = await tableState(label);
    assert.notEqual(first.direction, second.direction);
    for (const { values, direction } of [first, second]) {
      const available = values.filter(Boolean);
      const order = (a, b) => (numeric ? Number(a) - Number(b) : a.localeCompare(b)) * (direction === "ascending" ? 1 : -1);
      assert.deepEqual(values, [...available].sort(order).concat(values.filter(value => !value)));
    }
  }
  const beforeTheme = await capture();
  const currentTheme = await evaluate(() => document.documentElement.dataset.theme);
  await evaluate(() => document.querySelector("#theme-toggle").click());
  const newTheme = await evaluate(() => document.documentElement.dataset.theme);
  assert.notEqual(newTheme, currentTheme);
  assert.deepEqual(await capture(), beforeTheme);
  await send("Page.reload", { ignoreCache: true });
  await ready();
  assert.equal(await evaluate(() => document.documentElement.dataset.theme), newTheme);

  const layouts = [];
  const contrasts = {};
  for (const width of [1440, 768, 390, 320]) {
    await viewport(width, 844, width < 768);
    for (const theme of ["light", "dark"]) {
      const layout = await evaluate(async theme => {
        if (document.documentElement.dataset.theme !== theme) document.getElementById("theme-toggle").click();
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const advanced = document.getElementById("explorer-advanced");
        const collapsed = !advanced.open;
        const menu = document.getElementById("navigation-toggle");
        const mobileMenu = getComputedStyle(menu).display !== "none";
        const menuInitiallyClosed = menu.getAttribute("aria-expanded") === "false";
        if (mobileMenu) {
          menu.click();
          const links = document.querySelectorAll("#site-navigation a");
          if (![...links].every(link => link.getBoundingClientRect().width > 0)) throw new Error("Mobile navigation not discoverable");
          menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        }
        advanced.open = true;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const contrast = (left, right) => {
          const lum = color => {
            const rgb = color.match(/[\d.]+/g).slice(0, 3).map(channel => Number(channel) / 255);
            return rgb.map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
              .reduce((total, x, i) => total + x * [0.2126, 0.7152, 0.0722][i], 0);
          };
          const a = lum(left), b = lum(right);
          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        };
        const styles = selector => getComputedStyle(document.querySelector(selector));
        const panel = styles(".explorer-filters");
        const field = styles("#ex-market");
        const themeContrast = {
          body: contrast(styles("body").color, styles("body").backgroundColor),
          auxiliary: contrast(styles(".explorer-note").color, panel.backgroundColor),
          controlText: contrast(field.color, field.backgroundColor),
          controlBoundary: contrast(field.borderTopColor, panel.backgroundColor),
          primaryAction: contrast(styles(".primary-action").color, styles(".primary-action").backgroundColor),
        };
        const map = document.querySelector(".explorer-map");
        const markerBoxes = [...map.querySelectorAll(".map-marker")].map(marker => marker.getBoundingClientRect());
        const inputsFit = [...document.querySelectorAll("#explorer-content input")].every(input =>
          input.getBoundingClientRect().right <= innerWidth && input.getBoundingClientRect().width > 0);
        const chartGeometry = [...document.querySelectorAll("#part2 .analysis-figure, .explorer-price-chart")].every(chart => {
          if (chart.scrollWidth > chart.clientWidth + 1) return false;
          return [...chart.querySelectorAll(".chart-viewport svg")].every(svg => {
            const width = svg.viewBox.baseVal.width;
            return Math.abs(svg.getBoundingClientRect().width - width) < 2 &&
              [...svg.querySelectorAll("text")].every(label => {
                const box = label.getBBox();
                return box.x >= -1 && box.x + box.width <= width + 1 && parseFloat(getComputedStyle(label).fontSize) >= 12;
              });
          });
        });
        const tables = [...document.querySelectorAll("main table")];
        const noTableScroll = tables.every(table =>
          table.getBoundingClientRect().right <= innerWidth + 1 &&
          table.scrollWidth <= table.clientWidth + 1 &&
          table.parentElement.scrollWidth <= table.parentElement.clientWidth + 1);
        const tableSemantics = tables.every(table => table.tHead && table.tBodies.length &&
          [...table.tBodies[0].rows].every(row => row.cells.length === table.tHead.rows[0].cells.length &&
            row.cells[0].scope === "row" && [...row.cells].every(cell => cell.headers.split(" ").every(id => document.getElementById(id)))));
        const layout = { viewport: innerWidth, theme: document.documentElement.dataset.theme,
          overflow: document.documentElement.scrollWidth > innerWidth, inputsFit, collapsed, mobileMenu,
          menuInitiallyClosed, menuClosedAfterEscape: menu.getAttribute("aria-expanded") === "false", themeContrast, chartGeometry,
          noTableScroll, tableSemantics, tableCount: tables.length,
          mapWidth: Math.round(map.getBoundingClientRect().width), markers: markerBoxes.length,
          chartCount: document.querySelectorAll(".analysis-figure").length,
          insightsFit: [...document.querySelectorAll("#p1-body, #p2-body, .insight-table")].every(el =>
            el.getBoundingClientRect().right <= innerWidth && el.scrollWidth <= el.clientWidth + 1 &&
            getComputedStyle(el).visibility === "visible" && el.getBoundingClientRect().height > 0),
          overlap: markerBoxes.some((a, i) => markerBoxes.slice(i + 1).some(b =>
            Math.hypot(a.x - b.x, a.y - b.y) < 26)) };
        advanced.open = !collapsed;
        return layout;
      }, theme);
      assert.equal(layout.viewport, width);
      assert.equal(layout.mobileMenu, width <= 900);
      assert.equal(layout.menuInitiallyClosed, true);
      assert.equal(layout.menuClosedAfterEscape, true);
      if (theme === "light") assert.equal(layout.collapsed, width <= 760);
      for (const [name, ratio] of Object.entries(layout.themeContrast)) {
        assert(ratio >= (name === "controlBoundary" ? 3 : 4.5), `${theme} ${name}: ${ratio}`);
      }
      contrasts[theme] = Object.fromEntries(Object.entries(layout.themeContrast).map(([name, ratio]) => [name, +ratio.toFixed(2)]));
      assert.equal(layout.theme, theme);
      assert.equal(layout.overflow, false, JSON.stringify(layout));
      assert.equal(layout.inputsFit, true, JSON.stringify(layout));
      assert.equal(layout.chartGeometry, true, JSON.stringify(layout));
      assert.equal(layout.insightsFit, true, JSON.stringify(layout));
      assert.equal(layout.tableCount, 4);
      assert.equal(layout.noTableScroll, true, JSON.stringify(layout));
      assert.equal(layout.tableSemantics, true, JSON.stringify(layout));
      assert.equal(layout.overlap, false, JSON.stringify(layout));
      assert.equal(layout.chartCount, 10);
      assert.equal(layout.markers, 18);
      layouts.push(layout);
    }
  }

  await send("Page.navigate", { url: `${origin}/?mode=university&market=invalid&year=2000&beds=-1&minPrice=9000000&maxDistance=999&basement=maybe#market-explorer` });
  await ready();
  await assertStats(0);
  assert.equal(await evaluate(() => location.search), "?mode=university");
  assert.equal(await fixed(), original);
  await send("Network.setBlockedURLs", { urls: ["*explorer-basemap.json*"] });
  await send("Page.reload", { ignoreCache: true });
  await ready();
  await evaluate(async () => {
    for (let i = 0; i < 40; i++) {
      if (document.getElementById("explorer-content").textContent.includes("Basemap unavailable")) return;
      await new Promise(resolve => setTimeout(resolve, 25));
    }
    throw new Error("Missing basemap fallback");
  });
  await assertStats(0);
  await send("Network.setBlockedURLs", { urls: [] });
  const ordered = latency.sort((a, b) => a - b);
  return { independentCases: scenarios.length, layoutChecks: layouts.length, contrasts,
    updateMs: { median: ordered[Math.floor(ordered.length / 2)], max: ordered.at(-1) } };
}
