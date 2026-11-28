/**
 * Drive the built workbench page in Chromium, take the five screenshots and dump the
 * values that are visible in them. The dump is what scripts/evidence-logs.mjs turns
 * into docs/checks/ac1-scroll.log, so the numbers in the log come from the DOM of the
 * very frame that was captured, not from a typing hand.
 *
 * The feedback endpoint is answered by a route stub: this script exercises the
 * browser, the real endpoint is covered by the backend suite.
 *
 * Usage:
 *   node scripts/verify-frontend.mjs            # builds frontend/dist
 *   npx vite preview --port 4195 &              # serves it
 *   node scripts/screenshot.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

// The browser driver is installed with the frontend workspace, so resolve it from there.
const require = createRequire(path.join(process.cwd(), "frontend", "package.json"));
const { chromium } = require("playwright");

const ROOT = path.resolve(".");
const BASE_URL = process.env.PREVIEW_URL ?? "http://localhost:4195";
const ROUTE = "/workbench/assistant/chat";
const OUT_DIR = path.join(ROOT, "docs", "screenshots");
const DUMP = path.join(ROOT, "shots", "dom-evidence.json");
const VIEWPORT = { width: 1440, height: 960 };

const evidence = { route: ROUTE, viewport: VIEWPORT, shots: [] };

const FEEDBACK_BODY = {
  message_id: "msg-0001",
  user_id: "user-1001",
  rating: "down",
  reason: "越权内容",
  note: null,
  created: false,
  priority: "high",
  escalated: true,
  audit_queued: true,
  updated_at: "2026-11-28T02:10:00+00:00",
};

await mkdir(OUT_DIR, { recursive: true });
await mkdir(path.dirname(DUMP), { recursive: true });

const browser = await chromium.launch();

async function newPage() {
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 2 });
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(String(error)));

  // Count scrollIntoView calls from inside the page, before any app code runs.
  await page.addInitScript(() => {
    window.__scrollCalls = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function patched(options) {
      window.__scrollCalls.push(this.getAttribute("data-testid") ?? this.getAttribute("data-card-for"));
      if (typeof original === "function") return original.call(this, options);
      return undefined;
    };
  });

  await page.route("**/api/assistant/messages/*/feedback", async (route) => {
    const request = route.request();
    const body = JSON.parse(request.postData() ?? "{}");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...FEEDBACK_BODY,
        rating: body.rating ?? "down",
        reason: body.reason ?? null,
        priority: body.reason === "越权内容" ? "high" : "normal",
        escalated: body.reason === "越权内容",
        audit_queued: body.reason === "越权内容",
      }),
    });
  });

  await page.goto(BASE_URL + ROUTE, { waitUntil: "networkidle" });
  await page.waitForSelector('[data-testid="assistant-page"]', { timeout: 20000 });
  return { page, consoleErrors };
}

async function shot(page, name, options = {}) {
  const file = path.join(OUT_DIR, name + ".png");
  await page.screenshot({ path: file, ...options });
  return "docs/screenshots/" + name + ".png";
}

// 1) 总览：回答正文、上标、反馈按钮
{
  const { page, consoleErrors } = await newPage();
  await page.waitForTimeout(300);
  const file = await shot(page, "overview", { fullPage: true });
  const state = {
    marks: await page.$$eval('[data-testid^="citation-mark-"]', (nodes) =>
      nodes.map((node) => node.getAttribute("data-testid")),
    ),
    showAllText: (await page.textContent('[data-testid="show-all-sources"]'))?.trim(),
    panelOpen: await page.getAttribute('[data-testid="assistant-page"]', "data-panel-open"),
    feedbackButtons: await page.$$eval(".feedback-button", (nodes) => nodes.map((node) => node.textContent?.trim())),
  };
  evidence.shots.push({ name: "overview", file, state, consoleErrors });
  console.log("SHOT overview marks=" + state.marks.join(",") + " errors=" + consoleErrors.length);
  await page.close();
}

// 2) AC1 点第 3 条上标 → 面板滚动到并高亮第 3 条
{
  const { page, consoleErrors } = await newPage();
  await page.locator('[data-testid="citation-mark-3"]').first().click();
  await page.waitForSelector('[data-testid="source-3"][data-active="true"]', { timeout: 20000 });
  await page.waitForTimeout(250);
  const file = await shot(page, "ac1-panel");
  const state = {
    clicked: 3,
    steps: await page.getAttribute('[data-testid="assistant-page"]', "data-steps"),
    activeRefNo: await page.getAttribute('[data-testid="assistant-page"]', "data-active"),
    scrollCalls: await page.evaluate(() => window.__scrollCalls.slice()),
    activeCards: await page.$$eval('article[data-active="true"]', (nodes) =>
      nodes.map((node) => node.getAttribute("data-testid")),
    ),
    cardCounts: {
      total: await page.$$eval("article.citation-card", (nodes) => nodes.length),
      highlighted: await page.$$eval("article.citation-card--active", (nodes) => nodes.length),
    },
  };
  evidence.shots.push({ name: "ac1-panel", file, state, consoleErrors });
  console.log("SHOT ac1-panel steps=" + state.steps + " scrollCalls=" + state.scrollCalls.join(","));
  await page.close();
}

// 3) AC4 无权查看的引用
{
  const { page, consoleErrors } = await newPage();
  await page.locator('[data-testid="show-all-sources"]').first().click();
  await page.waitForSelector('[data-testid="source-4"]', { timeout: 20000 });
  await page.waitForTimeout(250);
  const file = await shot(page, "ac4-denied");
  const state = {
    deniedText: (await page.textContent('[data-testid="denied-4"]'))?.trim(),
    deniedSnippetNodes: await page.$$eval('[data-testid="snippet-4"]', (nodes) => nodes.length),
    deniedMarkNodes: await page.$$eval('[data-testid="snippet-mark-4"]', (nodes) => nodes.length),
    deniedOpenButtons: await page.$$eval('[data-testid="open-article-4"]', (nodes) => nodes.length),
    deniedCardText: (await page.textContent('[data-testid="source-4"]'))?.trim(),
    readableSnippets: await page.$$eval('[data-testid^="snippet-"]', (nodes) =>
      nodes.map((node) => node.getAttribute("data-testid")),
    ),
  };
  evidence.shots.push({ name: "ac4-denied", file, state, consoleErrors });
  console.log("SHOT ac4-denied text=" + state.deniedText);
  await page.close();
}

// 4) 点踩原因弹层
{
  const { page, consoleErrors } = await newPage();
  await page.locator('[data-testid="feedback-down"]').first().click();
  await page.waitForSelector('[data-testid="reason-dialog"]', { timeout: 20000 });
  await page.locator('[data-testid="reason-越权内容"]').first().check();
  await page.waitForTimeout(200);
  const file = await shot(page, "ac3-reason-dialog");
  const state = {
    reasons: await page.$$eval('[data-testid^="reason-"]', (nodes) =>
      nodes.map((node) => node.getAttribute("data-testid").replace("reason-", "")),
    ),
    counter: (await page.textContent('[data-testid="note-counter"]'))?.trim(),
    confirmDisabled: await page.$eval(".t-dialog__confirm", (node) => node.className.includes("t-is-disabled")),
  };
  evidence.shots.push({ name: "ac3-reason-dialog", file, state, consoleErrors });
  console.log("SHOT ac3-reason-dialog reasons=" + state.reasons.join("/"));
  await page.close();
}

// 5) 提交越权内容后的已选态
{
  const { page, consoleErrors } = await newPage();
  await page.locator('[data-testid="feedback-down"]').first().click();
  await page.waitForSelector('[data-testid="reason-dialog"]', { timeout: 20000 });
  await page.locator('[data-testid="reason-越权内容"]').first().check();
  await page.fill('[data-testid="feedback-note"] textarea, textarea', "结算比例与我的权限不符");
  await page.waitForTimeout(150);
  const beforeSubmit = {
    counter: (await page.textContent('[data-testid="note-counter"]'))?.trim(),
    confirmDisabled: await page.$eval(".t-dialog__confirm", (node) => node.className.includes("t-is-disabled")),
  };
  await page.click(".t-dialog__confirm");
  await page.waitForSelector('[data-testid="feedback-state"]', { timeout: 20000 });
  await page.waitForTimeout(200);
  const file = await shot(page, "ac2-feedback");
  const state = {
    ...beforeSubmit,
    state: (await page.textContent('[data-testid="feedback-state"]'))?.trim(),
    upSelected: await page.getAttribute('[data-testid="feedback-up"]', "data-selected"),
    downSelected: await page.getAttribute('[data-testid="feedback-down"]', "data-selected"),
    errorText: await page.$$eval('[data-testid="feedback-error"]', (nodes) => nodes.length),
  };
  evidence.shots.push({ name: "ac2-feedback", file, state, consoleErrors });
  console.log("SHOT ac2-feedback " + JSON.stringify(state));
  await page.close();
}

await browser.close();
await writeFile(DUMP, JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log("WROTE " + DUMP);
