/**
 * 类型检查 → 单元测试 → 生产构建，三步真实输出落进 docs/checks/。
 * 用法：node scripts/verify-frontend.mjs（在仓库根目录执行）
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const FRONTEND = path.resolve("frontend");
const OUT = path.resolve("docs", "checks");
mkdirSync(OUT, { recursive: true });

const steps = [
  { log: "01-typecheck.log", cmd: "npx", args: ["tsc", "--noEmit"] },
  { log: "02-tests.log", cmd: "npx", args: ["vitest", "run", "--reporter=verbose"] },
  { log: "03-build.log", cmd: "npx", args: ["vite", "build"] },
];

let failed = null;
for (const step of steps) {
  const startedAt = Date.now();
  const result = spawnSync(step.cmd, step.args, {
    cwd: FRONTEND,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
  writeFileSync(
    path.join(OUT, step.log),
    [
      "$ cd frontend && " + step.cmd + " " + step.args.join(" "),
      "",
      result.stdout ?? "",
      result.stderr ?? "",
      "",
      "EXIT=" + result.status + "  DURATION=" + seconds + "s",
    ].join("\n"),
    "utf8",
  );
  const tail = (result.stdout ?? "").trim().split("\n").slice(-2).join(" | ");
  console.log("[" + step.log + "] EXIT=" + result.status + " " + seconds + "s  " + tail);
  if (result.status !== 0 && failed === null) failed = step.log;
}

console.log(failed === null ? "FRONTEND_VERIFY=PASS" : "FRONTEND_VERIFY=FAIL " + failed);
process.exit(failed === null ? 0 : 1);
