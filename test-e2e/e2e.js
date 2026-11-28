/*
Browser end-to-end checks. Needs Playwright with Chromium and axe-core:
  npm install && npx playwright install chromium && npm run test:e2e
The app is served by scripts/serve.js, which applies the real vercel.json
headers, so the production Content-Security-Policy is enforced here too.
*/
"use strict";
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");
const { createServer } = require("../scripts/serve.js");

const TOPICS = "Thermodynamics - 2\nOrganic chemistry - 4\nCalculus - 1";
const OUT = process.env.E2E_OUT || path.join(__dirname, "out");
fs.mkdirSync(OUT, { recursive: true });

let passed = 0;
async function step(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log("  ok  " + name);
  } catch (err) {
    console.error("  FAIL " + name + "\n       " + (err && err.stack ? err.stack.split("\n").slice(0, 4).join("\n       ") : err));
    process.exitCode = 1;
  }
}

async function newPage(browser, base, opts) {
  opts = opts || {};
  const context = await browser.newContext(Object.assign({
    viewport: { width: 1280, height: 900 }, serviceWorkers: "block", acceptDownloads: true, colorScheme: "light"
  }, opts.context || {}));
  const page = await context.newPage();
  const problems = [];
  page.on("console", (m) => { if (m.type() === "error") problems.push("console: " + m.text()); });
  page.on("pageerror", (e) => problems.push("pageerror: " + e.message));
  if (opts.time) await page.clock.install({ time: opts.time });
  await page.goto(base + "/");
  return { page, context, problems };
}

async function fillAndGenerate(page, exam, hours, topics) {
  await page.fill("#exam-date", exam);
  await page.fill("#daily-hours", String(hours));
  await page.fill("#topics", topics);
  await page.click("#generate-btn");
}

(async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  const base = "http://localhost:" + server.address().port;
  const browser = await chromium.launch();
  const T0 = new Date("2026-11-12T10:00:00");
  console.log("StudyRescue E2E on " + base);

  await step("loads with no console errors or CSP violations; head tags present", async () => {
    const { page, context, problems } = await newPage(browser, base, { time: T0 });
    assert.match(await page.title(), /StudyRescue/);
    assert.ok(await page.locator('meta[name="description"]').getAttribute("content"));
    assert.equal(await page.locator('link[rel="manifest"]').getAttribute("href"), "manifest.webmanifest");
    const csp = (await (await page.request.get(base + "/")).headers())["content-security-policy"];
    assert.match(csp, /script-src 'self'/);
    await page.reload();
    assert.deepEqual(problems, []);
    await context.close();
  });

  await step("generate: today's tasks, burnout meter, progress card", async () => {
    const { page, context, problems } = await newPage(browser, base, { time: T0 });
    await fillAndGenerate(page, "2026-11-26", 3, TOPICS);
    await page.waitForSelector("#task-list li");
    assert.ok((await page.locator("#task-list li").count()) >= 1);
    assert.match(await page.textContent("#today-date"), /Thursday, 12 November/);
    assert.notEqual(await page.getAttribute("#burnout-track", "data-level"), "idle");
    assert.ok(await page.isVisible("#progress-card"));
    assert.match(await page.textContent("#stat-countdown"), /14 days/);
    assert.ok((await page.locator("#topic-progress li").count()) === 3);
    assert.ok((await page.locator("#day-strip .day-chip").count()) === 14);
    assert.deepEqual(problems, []);
    await page.screenshot({ path: path.join(OUT, "desktop-light.png"), fullPage: true });
    await context.close();
  });

  await step("validation: bad input shows errors and focuses the first bad field", async () => {
    const { page, context } = await newPage(browser, base, { time: T0 });
    await page.fill("#exam-date", "2026-11-01");
    await page.fill("#daily-hours", "30");
    await page.fill("#topics", "Algebra - 9\nAlgebra - 2");
    await page.click("#generate-btn");
    assert.match(await page.textContent("#exam-error"), /past/);
    assert.match(await page.textContent("#hours-error"), /1 to 12/);
    assert.ok((await page.textContent("#topics-error")).length > 0);
    assert.equal(await page.evaluate(() => document.activeElement.id), "exam-date");
    assert.equal(await page.getAttribute("#exam-error", "role"), "alert");
    assert.equal(await page.locator("#task-list li").count(), 0);
    await context.close();
  });

  await step("progress persists across reload; unchecking works", async () => {
    const { page, context } = await newPage(browser, base, { time: T0 });
    await fillAndGenerate(page, "2026-11-26", 3, TOPICS);
    await page.waitForSelector("#task-list li");
    await page.locator("#task-list input[type=checkbox]").first().check();
    assert.match(await page.textContent("#day-progress"), /^1 of /);
    await page.reload();
    assert.ok(await page.locator("#task-list input[type=checkbox]").first().isChecked());
    assert.equal(await page.locator("#stat-streak").textContent(), "1 day");
    await page.locator("#task-list input[type=checkbox]").first().uncheck();
    assert.match(await page.textContent("#day-progress"), /^0 of /);
    await context.close();
  });

  await step("I missed a day: today is skipped, work moves to later days, button is safe to repeat", async () => {
    const { page, context } = await newPage(browser, base, { time: T0 });
    await fillAndGenerate(page, "2026-11-26", 3, TOPICS);
    await page.waitForSelector("#task-list li");
    await page.click("#missed-btn");
    assert.match(await page.textContent("#plan-message"), /Today is marked as missed/);
    assert.match(await page.textContent("#action-status"), /marked as missed/);
    assert.equal(await page.locator("#day-strip .day-chip").count(), 14, "today stays visible as a missed day");
    assert.equal(await page.locator("#day-strip .day-chip .chip-kind").first().textContent(), "Missed");
    assert.match(await page.textContent("#day-progress"), /Marked as missed/);
    await page.click("#missed-btn");
    assert.match(await page.textContent("#action-status"), /already marked/);
    await context.close();
  });

  let saved;
  await step("overdue banner appears two days later, catch-up clears it and keeps finished work", async () => {
    const a = await newPage(browser, base, { time: T0 });
    await fillAndGenerate(a.page, "2026-11-26", 3, TOPICS);
    await a.page.waitForSelector("#task-list li");
    const total = await a.page.locator("#task-list input[type=checkbox]").count();
    await a.page.locator("#task-list input[type=checkbox]").first().check();
    saved = await a.context.storageState();
    await a.context.close();

    const b = await newPage(browser, base, { time: new Date("2026-11-14T10:00:00"), context: { storageState: saved } });
    assert.ok(await b.page.isVisible("#overdue-banner"), "banner visible");
    assert.match(await b.page.textContent("#overdue-text"), /not finished/);
    assert.equal(await b.page.locator("#day-strip .day-chip").count(), 12);
    assert.equal(await b.page.locator("#stat-streak").textContent(), "0 days");
    await b.page.screenshot({ path: path.join(OUT, "overdue.png"), fullPage: true });
    await b.page.click("#catchup-btn");
    assert.ok(!(await b.page.isVisible("#overdue-banner")), "banner cleared");
    assert.match(await b.page.textContent("#action-status"), /Caught up/);
    assert.match(await b.page.textContent("#stat-minutes"), /min|h/);
    assert.ok(total >= 1);
    await b.context.close();
  });

  await step("calendar export downloads a valid .ics", async () => {
    const { page, context } = await newPage(browser, base, { time: T0 });
    await fillAndGenerate(page, "2026-11-26", 3, TOPICS);
    await page.waitForSelector("#task-list li");
    await page.locator("details.more-options summary").click();
    await page.fill("#start-time", "07:30");
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("#ics-btn")]);
    assert.equal(download.suggestedFilename(), "studyrescue-plan.ics");
    const text = fs.readFileSync(await download.path(), "utf8");
    assert.ok(text.startsWith("BEGIN:VCALENDAR\r\n"));
    assert.ok(text.includes("DTSTART:20261112T073000"));
    assert.ok(text.includes("SUMMARY:Exam day"));
    assert.ok(/BEGIN:VALARM/.test(text));
    assert.match(await page.textContent("#tools-status"), /events/);
    await context.close();
  });

  await step("share link round-trips into a fresh browser", async () => {
    const a = await newPage(browser, base, { time: T0, context: { permissions: ["clipboard-read", "clipboard-write"] } });
    await fillAndGenerate(a.page, "2026-11-26", 4, TOPICS);
    await a.page.waitForSelector("#task-list li");
    await a.page.locator("details.more-options summary").click();
    await a.page.selectOption("#rest-day", "0");
    await a.page.click("#share-btn");
    await a.page.waitForFunction(() => /Link copied/.test(document.getElementById("tools-status").textContent));
    const link = await a.page.evaluate(() => navigator.clipboard.readText());
    assert.match(link, /#plan=/);
    await a.context.close();

    const b = await newPage(browser, base, { time: T0 });
    await b.page.goto(link);
    await b.page.waitForSelector("#task-list li");
    assert.equal(await b.page.inputValue("#topics"), TOPICS);
    assert.equal(await b.page.inputValue("#daily-hours"), "4");
    assert.equal(await b.page.inputValue("#rest-day"), "0");
    assert.equal(await b.page.evaluate(() => location.hash), "", "hash cleared from the address bar");
    await b.context.close();
  });

  await step("a damaged share link is ignored safely", async () => {
    const { page, context, problems } = await newPage(browser, base, { time: T0 });
    await page.goto(base + "/#plan=%%%garbage");
    await page.waitForSelector("#tools-status:not([hidden])");
    assert.match(await page.textContent("#tools-status"), /damaged/);
    await page.evaluate(() => { document.getElementById("tools-status").hidden = true; });
    await page.evaluate(() => { location.hash = "#plan=AAAA"; }); // same-document change, as when pasting into an open tab
    await page.waitForSelector("#tools-status:not([hidden])");
    assert.match(await page.textContent("#tools-status"), /damaged/);
    assert.deepEqual(problems, []);
    await context.close();
  });

  await step("backup, two-step reset, restore", async () => {
    const { page, context } = await newPage(browser, base, { time: T0 });
    await fillAndGenerate(page, "2026-11-26", 3, TOPICS);
    await page.waitForSelector("#task-list li");
    await page.locator("#task-list input[type=checkbox]").first().check();
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("#backup-btn")]);
    const file = await download.path();

    await page.click("#reset-btn");
    assert.match(await page.textContent("#reset-btn"), /again/);
    assert.ok((await page.inputValue("#topics")).length > 0, "first tap must not erase");
    await page.click("#reset-btn");
    assert.equal(await page.inputValue("#topics"), "");
    assert.equal(await page.locator("#task-list li").count(), 0);

    await page.setInputFiles("#restore-file", file);
    await page.waitForSelector("#task-list li");
    assert.equal(await page.inputValue("#topics"), TOPICS);
    assert.ok(await page.locator("#task-list input[type=checkbox]").first().isChecked(), "progress restored");

    await page.setInputFiles("#restore-file", { name: "x.json", mimeType: "application/json", buffer: Buffer.from("{not json") });
    await page.waitForFunction(() => /does not look like/.test(document.getElementById("tools-status").textContent));
    assert.equal(await page.inputValue("#topics"), TOPICS, "bad file leaves data alone");
    await context.close();
  });

  await step("regenerating after edits keeps finished tasks", async () => {
    const { page, context } = await newPage(browser, base, { time: T0 });
    await fillAndGenerate(page, "2026-11-26", 3, TOPICS);
    await page.waitForSelector("#task-list li");
    await page.locator("#task-list input[type=checkbox]").first().check();
    await page.fill("#topics", TOPICS + "\nOptics - 3");
    assert.ok(await page.isVisible("#stale-note"));
    await page.click("#generate-btn");
    assert.ok(!(await page.isVisible("#stale-note")));
    assert.ok((await page.locator("#topic-progress li").count()) === 4);
    assert.ok((await page.locator("#task-list input:checked").count()) >= 1, "finished task still ticked");
    await context.close();
  });

  await step("a different exam date starts clean", async () => {
    const { page, context } = await newPage(browser, base, { time: T0 });
    await fillAndGenerate(page, "2026-11-26", 3, TOPICS);
    await page.waitForSelector("#task-list li");
    await page.locator("#task-list input[type=checkbox]").first().check();
    await page.fill("#exam-date", "2026-12-05");
    await page.click("#generate-btn");
    assert.equal(await page.locator("#task-list input:checked").count(), 0);
    await context.close();
  });

  await step("exam tomorrow: missing today keeps the old plan instead of wiping it", async () => {
    const { page, context } = await newPage(browser, base, { time: T0 });
    await fillAndGenerate(page, "2026-11-13", 3, TOPICS);
    await page.waitForSelector("#task-list li");
    await page.click("#missed-btn");
    assert.match(await page.textContent("#action-status"), /unchanged/);
    assert.ok((await page.locator("#task-list li").count()) >= 1);
    await context.close();
  });

  await step("system dark mode is followed; the toggle overrides and is remembered", async () => {
    const { page, context } = await newPage(browser, base, { time: T0, context: { colorScheme: "dark" } });
    assert.ok(await page.evaluate(() => document.documentElement.classList.contains("dark")), "dark from system");
    assert.equal(await page.textContent("#theme-toggle"), "Light mode");
    await page.click("#theme-toggle");
    assert.ok(!(await page.evaluate(() => document.documentElement.classList.contains("dark"))));
    await page.reload();
    assert.ok(!(await page.evaluate(() => document.documentElement.classList.contains("dark"))), "explicit light survives reload");
    await context.close();
  });

  await step("print view shows the plan only", async () => {
    const { page, context } = await newPage(browser, base, { time: T0 });
    await fillAndGenerate(page, "2026-11-26", 3, TOPICS);
    await page.waitForSelector("#task-list li");
    await page.evaluate(() => { window.print = () => {}; });
    await page.click("#print-btn");
    await page.emulateMedia({ media: "print" });
    assert.ok(await page.isVisible("#print-plan"));
    assert.ok(!(await page.isVisible("main")));
    assert.ok((await page.locator("#print-plan .print-day").count()) === 14);
    await page.pdf({ path: path.join(OUT, "plan-print.pdf") });
    await context.close();
  });

  await step("works offline after the first visit (service worker)", async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await page.goto(base + "/");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    assert.match(await page.title(), /StudyRescue/);
    await page.fill("#exam-date", "2026-12-20");
    assert.equal(await page.inputValue("#exam-date"), "2026-12-20");
    await context.close();
  });

  await step("phone layout: no horizontal scroll, controls reachable", async () => {
    const { page, context } = await newPage(browser, base, { time: T0, context: { viewport: { width: 375, height: 800 }, deviceScaleFactor: 2 } });
    await fillAndGenerate(page, "2026-11-26", 3, TOPICS);
    await page.waitForSelector("#task-list li");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 0, "overflow " + overflow);
    const small = await page.evaluate(() =>
      Array.from(document.querySelectorAll("button:not([hidden]), select, input:not(.visually-hidden)"))
        .filter((n) => n.offsetParent && n.getBoundingClientRect().height < 40 && n.type !== "checkbox")
        .map((n) => n.id || n.textContent.trim()));
    assert.deepEqual(small, [], "tap targets under 40px");
    await page.screenshot({ path: path.join(OUT, "phone-light.png"), fullPage: true });
    await context.close();
  });

  await step("accessibility: no axe violations in light or dark, populated page", async () => {
    let axePath;
    try { axePath = require.resolve("axe-core/axe.min.js"); } catch (e) { console.log("       (axe-core not installed, skipped)"); return; }
    const source = fs.readFileSync(axePath, "utf8");
    for (const scheme of ["light", "dark"]) {
      const { page, context } = await newPage(browser, base, { time: T0, context: { colorScheme: scheme } });
      await fillAndGenerate(page, "2026-11-26", 3, TOPICS);
      await page.waitForSelector("#task-list li");
      await page.locator("details.more-options summary").click();
      await page.evaluate(source);
      const result = await page.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] }));
      const lines = result.violations.map((v) => v.id + ": " + v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | "));
      assert.deepEqual(lines, [], scheme + " mode");
      if (scheme === "dark") await page.screenshot({ path: path.join(OUT, "desktop-dark.png"), fullPage: true });
      await context.close();
    }
  });

  await browser.close();
  server.close();
  console.log("\n" + passed + " steps passed" + (process.exitCode ? ", with failures" : ""));
})();
