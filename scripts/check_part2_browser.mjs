/** Exercise the dashboard with desktop Chrome and the saved independent reference. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const reference = JSON.parse(await readFile(new URL("../docs/part2-reference.json", import.meta.url), "utf8"));
const origin = process.env.DASHBOARD_URL ?? "http://127.0.0.1:4173";
const binary = process.env.CHROME_BIN ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const profile = await mkdtemp(join(tmpdir(), "housing-chrome-"));
const browser = spawn(binary, ["--headless=new", "--no-first-run", "--disable-background-networking",
  "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const server = process.env.DASHBOARD_URL ? null : spawn("python3",
  ["-m", "http.server", "4173", "--bind", "127.0.0.1", "--directory", root], { stdio: "ignore" });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function until(get) {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      const result = await get();
      if (result) return result;
    } catch (error) {
      if (attempt === 119) throw error;
    }
    await delay(100);
  }
  throw new Error("Timed out waiting for browser or server");
}

let socket;
try {
  const port = await until(async () => (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]);
  const pages = await until(async () => await (await fetch(`http://127.0.0.1:${port}/json/list`)).json());
  await until(async () => (await fetch(origin)).ok);
  socket = new WebSocket(pages.find(page => page.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  const pending = new Map();
  const errors = [];
  let id = 0;
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(JSON.stringify(message.error)));
      else resolve(message.result);
    } else if (message.method === "Runtime.exceptionThrown" ||
      (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") ||
      (message.method === "Log.entryAdded" && message.params.entry.level === "error")) {
      errors.push(message);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
  const evaluate = async (fn, ...args) => {
    const result = await send("Runtime.evaluate", {
      expression: `(${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true,
    });
    assert(!result.exceptionDetails, JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Network.enable");
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  const viewport = (width, height, mobile) => send("Emulation.setDeviceMetricsOverride",
    { width, height, screenWidth: width, screenHeight: height, deviceScaleFactor: 1, mobile });
  const ready = async () => {
    await send("Page.bringToFront");
    try {
      return await until(() => evaluate(() =>
        document.querySelector("#part2")?.getAttribute("aria-busy") === "false" &&
        Boolean(document.querySelector("#q10")) && Boolean(performance.getEntriesByName("part2-painted").length)));
    } catch (error) {
      const state = await evaluate(() => ({ url: location.href, visibility: document.visibilityState,
        busy: document.querySelector("#part2")?.getAttribute("aria-busy"),
        message: document.querySelector("#analysis-status-message")?.textContent,
        marks: performance.getEntriesByType("mark").map(entry => entry.name) }));
      throw new Error(`${error.message}: ${JSON.stringify({ state, errors })}`);
    }
  };
  await viewport(1440, 1000, false);
  await send("Page.navigate", { url: origin });
  await ready();

  const timings = () => evaluate(() => {
    const at = name => performance.getEntriesByName(`part2-${name}`).at(-1).startTime;
    return {
      firstContentfulPaint: performance.getEntriesByName("first-contentful-paint").at(-1)?.startTime,
      interactiveFromNavigationMs: at("interactive"), part2PaintFromNavigationMs: at("painted"),
      downloadMs: at("downloaded") - at("start"), parseDecodeMs: at("decoded") - at("downloaded"),
      renderToPaintMs: at("painted") - at("decoded"), totalMs: at("painted") - at("start"),
      bytes: performance.getEntriesByType("resource").find(resource => resource.name.endsWith("part2_transactions.json")).encodedBodySize,
      horizontalOverflow: document.documentElement.scrollWidth > innerWidth,
      chartCount: document.querySelectorAll(".analysis-figure").length,
    };
  });
  const desktop = await timings();
  assert.equal(desktop.horizontalOverflow, false);
  assert.equal(desktop.chartCount, 10);
  const insights = await evaluate(() => {
    const words = text => [...new Intl.Segmenter("en", { granularity: "word" }).segment(text)]
      .filter(segment => segment.isWordLike).length;
    const bodies = ["p1", "p2"].map(id => document.getElementById(`${id}-body`).innerText);
    const p1 = document.getElementById("p1");
    return {
      bodies, words: bodies.map(words),
      values: Object.fromEntries([...p1.querySelectorAll("[data-insight]")].map(el => [el.dataset.insight, el.textContent])),
      table: [...p1.querySelectorAll("tbody tr")].map(row => [...row.cells].map(cell => (cell.querySelector(".mobile-cell-value") ?? cell).textContent)),
      links: ["insights", "p1", "p2"].every(id => document.querySelector(`nav a[href="#${id}"]`) && document.getElementById(id)),
      citation: document.querySelector("#methodology .methodology-intro p").textContent,
    };
  });
  assert(insights.links);
  assert(insights.words.every(value => value >= 150 && value <= 300));
  assert(insights.bodies[1].includes("Codex Cloud"));
  assert(insights.citation.startsWith("College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026."));
  const refRaw = reference.fixed.q2.rows.find(row => row.region === "Athens, GA");
  const refClean = reference.fixed.q1.rows.find(row => row.region === "Athens, GA");
  const refRank = reference.fixed.q3.rows.find(row => row.region === "Athens, GA");
  const usd = value => value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).replace(/\.00$/, "");
  const rankNumber = value => Number(value.replace(/[^0-9]/g, ""));
  assert.deepEqual(insights.table.slice(0, 2), [
    ["Mean price", usd(refRaw.mean), usd(refRaw.validMean)], ["Median price", usd(refRaw.median), usd(refClean.median)],
  ]);
  assert.deepEqual(insights.table[2].slice(1).map(rankNumber), [refRank.rawRank, refRank.validRank]);
  for (const [value, expected] of [
    ["rawCount", reference.baseline.rows], ["validCount", reference.baseline.validPrice],
    ["lowCount", reference.fixed.q2.rows.reduce((sum, row) => sum + row.lowCount, 0)],
    ["highCount", reference.fixed.q2.rows.reduce((sum, row) => sum + row.highCount, 0)],
  ]) assert.equal(insights.values[value], expected.toLocaleString("en-US"));
  assert.equal(insights.values.maxAthens, usd(refRaw.maxPrice));
  assert.equal(insights.values.riseMarkets, reference.fixed.q3.rows.filter(row => row.change === 1).map(row => row.region.split(",")[0]).join(" and "));
  await evaluate(() => document.querySelector('nav a[href="#insights"]').click());
  assert.equal(await evaluate(() => location.hash), "#insights");
  await evaluate(() => document.querySelector('nav a[href="#p2"]').click());
  assert.equal(await evaluate(() => location.hash), "#p2");
  await evaluate(() => history.replaceState(null, "", location.pathname + location.search));

  const snapshot = await evaluate(() => Array.from(document.querySelectorAll("#market-results article"), card => card.innerText));
  assert.equal(snapshot.length, 6);
  for (const [i, tokens] of [
    ["Davis, CA", "$889,000"], ["Athens, GA", "32.80%", "$81,510,000"],
    ["Athens, GA: down 2", "Madison, WI: up 1", "State College, PA: up 1"],
    ["7.55%", "-4.63%", "-1.67%"],
    ["Illinois Urbana-Champaign", "Michigan", "Virginia", "Wisconsin-Madison", "7 days", "Georgia (27 days)"],
    ["Illinois Urbana-Champaign (1.9298%)", "Purdue University (0.6301%)"],
  ].entries()) for (const token of tokens) assert(snapshot[i].includes(token), token);

  await send("Page.bringToFront");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  const presentation = await evaluate(() => {
    const q2 = document.querySelector("#q2");
    const q3 = document.querySelector("#q3");
    const q4 = document.querySelector("#q4");
    const q5 = document.querySelector("#q5");
    const q2Trigger = q2.querySelector(".is-highlight summary");
    q2Trigger.focus();
    q2Trigger.click();
    const expanded = q2Trigger.parentElement.open && q2Trigger.parentElement.querySelector("p").textContent;
    q2Trigger.click();
    const month = document.querySelector("#q9 [data-month='8']");
    month.focus();
    const monthValue = document.querySelector("#q9 .chart-inspector").textContent;
    const bin = document.querySelector("#q10 [data-count]");
    bin.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    const binValue = document.querySelector("#q10 .chart-inspector").textContent;
    return {
      q2Legend: [...q2.querySelectorAll(".chart-legend li")].map(node => node.textContent),
      q2Rows: q2.querySelectorAll(".analysis-bar-row").length,
      q3Labels: [...q3.querySelectorAll(".slope-label")].map(node => node.textContent),
      q4Highlights: [...q4.querySelectorAll(".is-highlight .chart-badge")].map(node => node.textContent),
      q4Baseline: q4.querySelector(".bar-scale-ticks").children[1].textContent,
      q5Badges: [...q5.querySelectorAll(".is-highlight .chart-badge")].map(node => node.textContent),
      expanded, monthValue, binValue,
    };
  });
  assert.deepEqual(presentation.q2Legend, ["Mean", "Median"]);
  assert.equal(presentation.q2Rows, 18);
  assert.deepEqual(presentation.q3Labels, ["Athens ↓2", "Madison ↑1", "State College ↑1"]);
  assert.deepEqual(presentation.q4Highlights, ["Largest increase", "Decrease", "Decrease"]);
  assert.equal(presentation.q4Baseline, "0%");
  assert.deepEqual(presentation.q5Badges, ["Fastest", "Fastest", "Fastest", "Fastest", "Slowest"]);
  assert.match(presentation.expanded, /32.80%/);
  assert.match(presentation.monthValue, /August: 109 recorded sales/);
  assert.match(presentation.binValue, /0 to under 2 mi: .* sales/);

  const fixedRows = await evaluate(() => Array.from(document.querySelectorAll("#market-results article"), card => ({
    bars: [...card.querySelectorAll(".analysis-bar-row")].map(row => [row.dataset.region, row.innerText]),
    slopes: [...card.querySelectorAll("line[data-region]")].map(line => line.textContent),
    table: [...card.querySelectorAll("tbody tr")].map(row => row.innerText),
  })));
  const money = value => value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).replace(/\.00$/, "");
  const count = value => value.toLocaleString("en-US");
  for (const [index, f] of [
    [0, row => [money(row.median), count(row.count)]],
    [1, row => [money(row.mean), money(row.median), `${row.gapPct.toFixed(2)}% gap`]],
    [3, row => [`${row.changePct.toFixed(2)}%`]],
    [4, row => [`${row.median} days`, count(row.count)]],
    [5, row => [`${row.ratePct.toFixed(4)}%`]],
  ]) {
    const rows = reference.fixed[`q${index + 1}`].rows;
    assert.equal(fixedRows[index].bars.length, rows.length);
    for (const row of rows) {
      const actual = fixedRows[index].bars.find(([region]) => region === row.region)[1];
      for (const expected of f(row)) assert(actual.includes(expected), `${row.region}: ${actual} / ${expected}`);
    }
  }
  assert.equal(fixedRows[2].slopes.length, 18);
  assert.equal(fixedRows[5].table.length, 11);
  for (const row of reference.fixed.q3.rows) assert(fixedRows[2].slopes.includes(`${row.region}: rank ${row.rawRank} → ${row.validRank}`));
  for (const row of reference.fixed.q6.rows) {
    const actual = fixedRows[5].table.find(line => line.startsWith(row.region + "\t"));
    for (const value of [count(row.count), money(row.taxTotal), money(row.priceTotal)]) assert(actual.includes(value));
  }

  const latency = [];
  async function interact(question, fields) {
    const result = await evaluate(async (question, fields) => {
      const start = performance.now();
      Object.entries(fields).forEach(([id, value]) => {
        const control = document.getElementById(id);
        control.value = value;
        control.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const card = document.getElementById(question);
      return {
        ms: performance.now() - start,
        answer: card.querySelector(".question-answer").textContent,
        bars: [...card.querySelectorAll(".analysis-bar-row")].map(row => [
          row.dataset.region, row.querySelector(".analysis-value").textContent,
          row.querySelector("small").textContent, row.classList.contains("is-highlight"),
        ]),
        counts: [...card.querySelectorAll("[data-count]")].map(mark => Number(mark.dataset.count)),
        median: card.querySelector(".histogram-median")?.textContent,
      };
    }, question, fields);
    latency.push(result.ms);
    return result;
  }

  for (const question of ["q7", "q8", "q9", "q10"]) {
    for (const [i, args] of reference.cases[question].entries()) {
      if (question === "q7" && args[0] === 99) continue; // The UI offers only observed bedroom counts.
      const ids = { q7: ["q7-beds"], q8: ["q8-low", "q8-high"], q9: ["q9-city", "q9-year"],
        q10: ["q10-university", "q10-budget", "q10-beds"] }[question];
      const result = await interact(question, Object.fromEntries(ids.map((key, j) => [key, args[j]])));
      const expected = reference.dynamic[question][i];
      if (question === "q7" || question === "q8") {
        const leaders = expected.cheapest ?? expected.fastest;
        assert.equal(result.bars.length, 18);
        for (const row of expected.rows) {
          assert.deepEqual(result.bars.find(([region]) => region === row.region), [
            row.region, row.median === null ? "N/A" : question === "q7" ? money(row.median) : `${row.median} days`,
            `${count(row.count)} sales`, leaders.includes(row.region),
          ]);
        }
        for (const leader of leaders) {
          const [, value, sample] = result.bars.find(([region]) => region === leader);
          assert(result.answer.includes(`${leader}: ${value} (${sample})`));
        }
        if (!leaders.length) assert.match(result.answer, /No eligible sales/);
      } else if (question === "q9") {
        assert.deepEqual(result.counts, expected.counts);
        for (const m of expected.peakMonths) assert(result.answer.includes(new Date(2024, m - 1, 2).toLocaleString("en-US", { month: "long" })));
        assert(result.answer.includes(`${Math.max(...expected.counts)} sales`));
        if (args[1] === 2026) assert.match(result.answer, /Partial year/);
      } else if (expected.count) {
        assert.equal(result.counts.reduce((a, b) => a + b), expected.distanceCount);
        assert.equal(result.median, `Median: ${expected.median} mi`);
        assert(result.answer.includes(`${count(expected.count)} matching sales`));
        assert(result.answer.includes(`${expected.median} mi`));
      } else assert.match(result.answer, /No eligible sales/);
    }
  }
  assert.match((await interact("q8", { "q8-low": "", "q8-high": 100000 })).answer, /Enter both/);
  assert.match((await interact("q8", { "q8-low": 200000, "q8-high": 100000 })).answer, /at or below/);
  assert.match((await interact("q10", { "q10-budget": "" })).answer, /Enter a maximum budget/);
  assert.match((await interact("q9", { "q9-year": 2023 })).answer, /Partial year/);
  const monthlyTie = await interact("q9", { "q9-city": "Carrboro, NC", "q9-year": 2024 });
  assert.match(monthlyTie.answer, /March, May \(7 sales each\)/);
  assert.equal(monthlyTie.counts[2], 7);
  assert.equal(monthlyTie.counts[4], 7);
  // Exact endpoints, counted directly from the CSV with both dates populated.
  for (const [price, expected] of [[10000, 0], [5000000, 1]]) {
    const result = await interact("q8", { "q8-low": price, "q8-high": price });
    assert.equal(result.bars.reduce((sum, row) => sum + Number(row[2].split(" ")[0].replaceAll(",", "")), 0), expected);
  }
  assert.deepEqual(await evaluate(() => Array.from(document.querySelectorAll("#market-results article"), card => card.innerText)), snapshot);
  await viewport(390, 844, true);
  await send("Page.reload", { ignoreCache: true });
  await ready();
  const mobile = await timings();
  assert.equal(mobile.horizontalOverflow, false);
  assert.equal(mobile.chartCount, 10);
  assert.deepEqual(errors, []);
  const { checkExplorer } = await import("./check_explorer_browser.mjs");
  const explorer = await checkExplorer({ send, evaluate, ready, viewport, origin });
  assert.deepEqual(await evaluate(() => ["p1", "p2"].map(id => document.getElementById(`${id}-body`).innerText)), insights.bodies);
  assert.deepEqual(errors.filter(error => !error.params?.entry?.url?.endsWith("/explorer-basemap.json")), []);
  let release;
  if (process.env.RELEASE_CHECK === "1") {
    const { checkRelease } = await import("./check_release_browser.mjs");
    release = await checkRelease({ send, evaluate, ready, viewport, origin });
  }
  const unexpectedErrors = errors.filter(error => {
    if (error.params?.entry?.url?.endsWith("/explorer-basemap.json")) return false;
    if (!release) return true;
    return !(error.params?.entry?.url?.endsWith("/part2_transactions.json") ||
      error.params?.args?.some(arg => arg.description?.includes("Failed to fetch")));
  });
  assert.deepEqual(unexpectedErrors, []);
  const ordered = latency.sort((a, b) => a - b);
  console.log(JSON.stringify({ desktop, mobile, interactionMs: {
    samples: ordered.length, median: ordered[Math.floor(ordered.length / 2)], max: ordered.at(-1),
  }, insights: { words: insights.words, table: insights.table }, explorer, release, consoleErrors: unexpectedErrors.length }, null, 2));
} finally {
  socket?.close();
  server?.kill();
  browser.kill();
  await delay(350);
  await rm(profile, { recursive: true, force: true });
}
