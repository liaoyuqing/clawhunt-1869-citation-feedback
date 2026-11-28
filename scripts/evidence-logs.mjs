/**
 * Turn the browser dump produced by scripts/screenshot.mjs into docs/checks/ac1-scroll.log.
 *
 * The panel and the highlight are visual behaviour, so the evidence has to come from a
 * real browser: the dump holds the step order the page reported, the card the scroll was
 * called on, the active card after the click, and the console error count of the frame
 * that was captured. This script only formats that dump; it never invents a field. It
 * refuses to write the log when a required assertion is missing, so a green log always
 * means the browser actually did the work.
 *
 * Usage:
 *   node scripts/screenshot.mjs      # writes shots/dom-evidence.json
 *   node scripts/evidence-logs.mjs
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(".");
const DUMP = path.join(ROOT, "shots", "dom-evidence.json");
const OUT = path.join(ROOT, "docs", "checks", "ac1-scroll.log");
const EXPECTED_STEPS = "open,frame,scroll,highlight";

const dump = JSON.parse(await readFile(DUMP, "utf8"));
const byName = new Map(dump.shots.map((shot) => [shot.name, shot]));

function need(name) {
  const shot = byName.get(name);
  if (!shot) throw new Error("missing browser shot: " + name);
  return shot;
}

const ac1 = need("ac1-panel");
const ac4 = need("ac4-denied");
const ac2 = need("ac2-feedback");

const steps = ac1.state.steps ?? "";
const scrollTarget = (ac1.state.scrollCalls ?? []).map((value) => String(value));
const activeCards = ac1.state.activeCards ?? [];
const totalErrors = dump.shots.reduce((sum, shot) => sum + (shot.consoleErrors ?? []).length, 0);

const checks = [
  ["steps_match_promise", steps === EXPECTED_STEPS],
  ["scroll_called_once", scrollTarget.length === 1],
  ["scroll_target_is_clicked_card", scrollTarget[0] === String(ac1.state.clicked)],
  ["only_clicked_card_active", activeCards.length === 1 && activeCards[0] === "source-" + ac1.state.clicked],
  ["denied_snippet_absent", ac4.state.deniedSnippetNodes === 0 && ac4.state.deniedMarkNodes === 0],
  ["denied_text_present", ac4.state.deniedText === "该内容已无权查看"],
  ["console_errors_zero", totalErrors === 0],
];

const failed = checks.filter(([, ok]) => !ok);

const pad = (key) => key.padEnd(30) + "= ";
const body = [
  "# AC1 点击引用上标 → 来源面板滚动到并高亮对应编号；AC4 无权查看的引用不显示片段原文",
  "# recorded_at: " + new Date().toISOString().replace(/\.\d+Z$/, "Z"),
  "# generated_by: scripts/evidence-logs.mjs（数据源 shots/dom-evidence.json，由 scripts/screenshot.mjs 在真实 Chromium 中采集）",
  "# page: 静态预览服务端口 4195，路由 " + dump.route + "，viewport " + dump.viewport.width + "x" + dump.viewport.height,
  "",
  "[AC1 点击上标]",
  pad("clicked_ref_no") + ac1.state.clicked,
  pad("steps") + steps,
  pad("steps_expected") + EXPECTED_STEPS,
  pad("scroll_into_view_calls") + scrollTarget.length,
  pad("scroll_target") + scrollTarget.join(","),
  pad("active_ref_no") + ac1.state.activeRefNo,
  pad("active_cards") + activeCards.join(","),
  pad("card_total") + ac1.state.cardCounts.total,
  pad("card_highlighted") + ac1.state.cardCounts.highlighted,
  "",
  "[AC4 无权查看]",
  pad("denied_ref_no") + 4,
  pad("denied_text") + ac4.state.deniedText,
  pad("denied_snippet_nodes") + ac4.state.deniedSnippetNodes,
  pad("denied_highlight_nodes") + ac4.state.deniedMarkNodes,
  pad("denied_open_buttons") + ac4.state.deniedOpenButtons,
  pad("readable_snippet_nodes") + ac4.state.readableSnippets.length,
  "",
  "[截图同帧其它观测]",
  pad("feedback_state") + ac2.state.state,
  pad("feedback_note_counter") + ac2.state.counter,
  pad("console_errors_all_shots") + totalErrors,
  "",
  "[断言]",
  ...checks.map(([name, ok]) => pad(name) + (ok ? "PASS" : "FAIL")),
  "",
  "RESULT=" + (failed.length === 0 ? "PASS" : "FAIL"),
  "",
];

if (failed.length > 0) {
  await writeFile(OUT, body.join("\n"), "utf8");
  console.error("AC1_AC4_EVIDENCE=FAIL " + failed.map(([name]) => name).join(","));
  process.exit(1);
}

await writeFile(OUT, body.join("\n"), "utf8");
console.log("WROTE " + OUT);
console.log("AC1_AC4_EVIDENCE=PASS");
