import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function checkRelease({ send, evaluate, ready, viewport, origin }) {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const output = process.env.RELEASE_SCREENSHOTS;
  async function capture(name, selector) {
    if (!output) return;
    const clip = await evaluate(selector => {
      const box = document.querySelector(selector).getBoundingClientRect();
      const y = Math.max(0, Math.floor(box.top + scrollY - 8));
      return { x: 0, y, width: innerWidth, height: Math.ceil(box.bottom + scrollY - y + 8), scale: 1 };
    }, selector);
    const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip });
    await writeFile(join(output, `${name}-after.png`), Buffer.from(shot.data, "base64"));
  }

  await viewport(390, 844, true);
  const key = async (value, code, virtual) => {
    const params = { key: value, code, windowsVirtualKeyCode: virtual };
    await send("Input.dispatchKeyEvent", { ...params, type: "keyDown" });
    await send("Input.dispatchKeyEvent", { ...params, type: "keyUp" });
  };

  // A new document tests actual sequential focus, including the skip link.
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await send("Page.navigate", { url: origin + "/" });
  await ready();
  await key("Tab", "Tab", 9);
  const focus = await evaluate(() => ({
    text: document.activeElement.textContent,
    visible: document.activeElement.matches(":focus-visible"),
    motion: getComputedStyle(document.documentElement).scrollBehavior,
    transition: getComputedStyle(document.querySelector(".bar-fill")).transitionDuration,
  }));
  assert.deepEqual(focus, { text: "Skip to main content", visible: true, motion: "auto", transition: "0s" });
  await key("Enter", "Enter", 13);
  assert.equal(await evaluate(() => document.activeElement.id), "top");

  const tap = async selector => {
    const { x, y } = await evaluate(async selector => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const target = document.querySelector(selector);
      target.scrollIntoView({ block: "center", behavior: "instant" });
      const box = target.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    }, selector);
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await tap(".primary-action");
  assert.equal(await evaluate(() => location.hash), "#market-explorer");
  await tap("#explorer-advanced summary");
  assert.equal(await evaluate(() => document.getElementById("explorer-advanced").open), true);
  const set = values => evaluate(values => {
    for (const [id, value] of Object.entries(values)) {
      const control = document.getElementById(id);
      control.value = value;
      control.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }, values);
  await set({ "ex-market": "Madison, WI", "ex-year": 2025, "ex-bedrooms": 3,
    "ex-minPrice": 200000, "ex-maxPrice": 500000, "ex-minDistance": 2, "ex-maxDistance": 6.5 });
  assert.match(await evaluate(() => document.querySelector("#explorer-overview [role=status]").textContent), /matching sales/);
  const slider = await evaluate(() => {
    const el = document.getElementById("ex-minSlider");
    el.scrollIntoView({ block: "center", behavior: "instant" });
    const bounds = el.getBoundingClientRect();
    const fraction = (el.valueAsNumber - Number(el.min)) / (Number(el.max) - Number(el.min));
    return { x: Math.round(bounds.left + 14 + (bounds.width - 28) * fraction),
      y: Math.round(bounds.top + bounds.height / 2), before: el.valueAsNumber };
  });
  const point = { x: slider.x, y: slider.y };
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
  for (const distance of [8, 16, 24]) {
    await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...point, x: point.x + distance }] });
  }
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const distance = await evaluate(() => ["ex-minSlider", "ex-minDistance"].map(id => document.getElementById(id).valueAsNumber));
  assert(distance[0] > slider.before);
  assert.equal(distance[0], distance[1]);
  await tap(".mobile-results-link");
  assert.equal(await evaluate(() => location.hash), "#explorer-overview");
  await tap('[data-city="Davis, CA"]');
  assert.equal(await evaluate(() => document.getElementById("ex-market").value), "Davis, CA");
  await set({ "ex-marketA": "Davis, CA", "ex-marketB": "Madison, WI" });
  assert.match(await evaluate(() => document.querySelector('[data-market="b"] h4').textContent), /Madison/);
  await tap(".explorer-actions button:nth-child(2)");
  let copyFeedback = "";
  for (let attempt = 0; attempt < 40 && !copyFeedback; attempt++) {
    copyFeedback = await evaluate(() => document.querySelector(".explorer-actions + p").textContent);
    if (!copyFeedback) await sleep(50);
  }
  assert.match(copyFeedback, /Link copied|Copy this link/);
  await tap(".explorer-actions button:first-child");
  await set({ "ex-sortField": "medianPrice", "ex-sortDirection": "descending" });
  const sortSnapshot = () => evaluate(() => ({
    first: document.querySelector(".explorer-table tbody th").dataset.value,
    sort: document.querySelector(".explorer-table [aria-sort]").getAttribute("aria-sort"),
    field: document.getElementById("ex-sortField").value,
  }));
  assert.deepEqual(await sortSnapshot(), { first: "Davis, CA", sort: "descending", field: "medianPrice" });
  await viewport(1440, 1000, false);
  assert.deepEqual(await sortSnapshot(), { first: "Davis, CA", sort: "descending", field: "medianPrice" });
  await viewport(390, 844, true);
  await tap("#q7 .analysis-bar-row.is-highlight summary");
  assert.equal(await evaluate(() => document.querySelector("#q7 .analysis-bar-row.is-highlight details").open), true);
  await set({ "q9-year": 2026 });
  await tap("#q9 .month-data summary");
  const monthly = await evaluate(() => {
    const panel = document.querySelector("#q9 .month-data");
    return { open: panel.open, months: panel.querySelectorAll("dt").length,
      outside: [...panel.querySelectorAll("[data-outside]")].map(el => [el.querySelector("dt").textContent, Number(el.dataset.monthCount)]),
      last: [...panel.querySelectorAll("dt")].at(-1)?.textContent };
  });
  assert.equal(monthly.open, true);
  assert.equal(monthly.months, 12);
  assert.equal(monthly.last, "December");
  assert.deepEqual(monthly.outside.map(([name]) => name),
    ["April", "May", "June", "July", "August", "September", "October", "November", "December"]);
  assert(monthly.outside.every(([, value]) => value === 0));
  await set({ "q9-year": 2023 });
  assert.deepEqual(await evaluate(() => Array.from(document.querySelectorAll("#q9 [data-outside] dt"), el => el.textContent)),
    ["January", "February"]);
  await set({ "q7-beds": 4, "q8-low": 10000, "q8-high": 250000,
    "q10-university": "University of Michigan", "q10-budget": 700000, "q10-beds": 4 });
  for (const [id, result] of [["q7", "Urbana, IL"], ["q8", "Savoy, IL"], ["q10", "822 matching sales"]]) {
    assert.match(await evaluate(id => document.querySelector(`#${id} .question-answer`).textContent, id), new RegExp(result));
  }
  await tap("#theme-toggle");

  const labels = await evaluate(() => {
    const fields = [...document.querySelectorAll("main :is(select,input)")];
    return { count: fields.length, unlabeled: fields.filter(el =>
      !el.labels?.length && !el.getAttribute("aria-label")).map(el => el.id) };
  });
  assert.deepEqual(labels.unlabeled, []);

  const axeChecks = {};
  if (process.env.AXE_PATH) {
    const source = await readFile(process.env.AXE_PATH, "utf8");
    const injection = await send("Runtime.evaluate", { expression: source });
    assert(!injection.exceptionDetails);
    for (const theme of ["light", "dark"]) {
      await evaluate(theme => {
        if (document.documentElement.dataset.theme !== theme) document.getElementById("theme-toggle").click();
      }, theme);
      axeChecks[theme] = await evaluate(async () => {
        const result = await window.axe.run({
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
        });
        return { passes: result.passes.length, incomplete: result.incomplete.map(rule => rule.id),
          violations: result.violations.map(rule => ({ id: rule.id, impact: rule.impact,
            nodes: rule.nodes.slice(0, 8).map(node => ({ target: node.target, summary: node.failureSummary })) })) };
      });
    }
  }

  await send("Network.setBlockedURLs", { urls: ["*part2_transactions.json*"] });
  await send("Page.navigate", { url: origin + "/?year=2024#market-explorer" });
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await evaluate(() => document.querySelector("#analysis-status")?.dataset.state === "error")) break;
    await sleep(100);
  }
  assert.equal(await evaluate(() => !document.querySelector("#analysis-retry").hidden), true);
  assert.equal(await evaluate(() => Number(document.querySelectorAll("#explorer-content [data-metric]").length)), 0);
  assert.equal(await evaluate(() => document.querySelector("#number-sales").textContent.includes("35,442")), true);
  await evaluate(() => document.getElementById("analysis-retry").focus({ preventScroll: true }));
  await capture("mobile-error", "#market-explorer");
  await send("Network.setBlockedURLs", { urls: [] });
  await tap("#analysis-retry");
  await ready();
  assert.equal(await evaluate(() => document.querySelector("#analysis-status").hidden), true);

  // An explicit bandwidth floor keeps the slow path reproducible against an uncompressed localhost server.
  await send("Network.emulateNetworkConditions", {
    offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750, connectionType: "cellular3g",
  });
  await send("Page.navigate", { url: origin + "/?year=2025#market-explorer" });
  for (let attempt = 0; attempt < 80; attempt++) {
    if (await evaluate(() => document.querySelector("#part2")?.getAttribute("aria-busy") === "true")) break;
    await sleep(100);
  }
  assert.match(await evaluate(() => document.getElementById("analysis-status-message").textContent), /Loading/);
  assert.equal(await evaluate(() => document.querySelectorAll("#explorer-content [data-metric]").length), 0);
  await capture("mobile-loading", "#market-explorer");
  let throttled;
  for (let attempt = 0; attempt < 290 && !throttled; attempt++) {
    await sleep(250);
    throttled = await evaluate(() => {
      const at = key => performance.getEntriesByName(key).at(-1)?.startTime;
      if (at("part2-painted") == null) return null;
      const start = at("part2-start");
      return {
        firstContentfulPaint: at("first-contentful-paint"),
        jsonDownloadMs: at("part2-downloaded") - start,
        parseDecodeMs: at("part2-decoded") - at("part2-downloaded"),
        part2PaintFromNavigationMs: at("part2-painted"),
        part2ReadyFromNavigationMs: at("part2-interactive"),
        bytes: performance.getEntriesByType("resource").find(entry => entry.name.endsWith("part2_transactions.json")).encodedBodySize,
      };
    });
  }
  assert(throttled, "Timed out waiting for the throttled transaction response");
  assert.equal(await evaluate(() => document.getElementById("ex-year").value), "2025");
  assert.equal(await evaluate(() => document.querySelector("#analysis-status").hidden), true);
  await send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  const viewportInteractions = await evaluate(async () => {
    const observations = {};
    for (const [id, value] of [["ex-bedrooms", "3"], ["q7-beds", "4"], ["q8-high", "700000"],
      ["q9-year", "2026"], ["q10-budget", "300000"]]) {
      const input = document.getElementById(id);
      const start = performance.now();
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      observations[id] = +(performance.now() - start).toFixed(1);
    }
    return observations;
  });
  return { labels, axeChecks, throttled, viewportInteractions,
    profile: "150 ms latency, 1.6 Mbps down, 0.75 Mbps up" };
}
