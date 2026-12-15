import { readFile, mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
const env = Object.fromEntries(
  (await readFile(".env", "utf8"))
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => {
      const n = l.indexOf("=");
      return [l.slice(0, n), l.slice(n + 1)];
    }),
);
const base = process.env.UI_BASE_URL ?? "http://localhost:3001";
if (
  !base.startsWith("http://localhost:3001") &&
  !base.startsWith("http://127.0.0.1:3001")
)
  throw new Error(
    "Use the disposable test deployment on port 3001; this audit creates financial fixtures.",
  );
const session = "tradeharbor-audit";
const cli = "node_modules/@playwright/cli/playwright-cli.js";
await mkdir("output/playwright/audit", { recursive: true });
const run = (...args) => {
  try {
    return execFileSync(process.execPath, [cli, `-s=${session}`, ...args], {
      encoding: "utf8",
      maxBuffer: 20 * 1024 * 1024,
      timeout: 240000,
    });
  } catch (error) {
    const safe = String(error.stdout ?? "").replaceAll(
      env.APP_ADMIN_PASSWORD,
      "[redacted]",
    );
    throw new Error(`Browser audit command failed. ${safe}`);
  }
};
try {
  console.log(
    run("open", base, "--browser", process.env.UI_BROWSER ?? "chrome"),
  );
  const source = (await readFile("scripts/ui-audit-flow.js", "utf8")).replace(
    "export default ",
    "",
  );
  const code = source
    .replaceAll("__BASE__", JSON.stringify(base))
    .replaceAll("__EMAIL__", JSON.stringify(env.APP_ADMIN_EMAIL))
    .replaceAll("__PASSWORD__", JSON.stringify(env.APP_ADMIN_PASSWORD));
  const raw = run("--raw", "run-code", code);
  const safe = raw.replaceAll(env.APP_ADMIN_PASSWORD, "[redacted]");
  await writeFile("output/playwright/audit/results.txt", safe);
  if (/### Error|Error:|"ok": false/.test(safe))
    throw new Error(
      "UI audit failed; inspect output/playwright/audit/results.txt",
    );
  console.log(safe);
} finally {
  console.log(run("close"));
}
