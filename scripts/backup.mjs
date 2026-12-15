import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, rename, unlink } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
await mkdir("backups", { recursive: true });
const target = `backups/tradeharbor-${new Date().toISOString().replace(/[:.]/g, "-")}.dump`;
const child = spawn(
  "docker",
  [
    "compose",
    "exec",
    "-T",
    "db",
    "pg_dump",
    "-U",
    "tradeharbor",
    "-d",
    "tradeharbor",
    "--format=custom",
  ],
  { stdio: ["ignore", "pipe", "inherit"] },
);
const completion = new Promise((resolve, reject) => {
  child.on("error", reject);
  child.on("close", (code) =>
    code === 0 ? resolve() : reject(new Error(`pg_dump exited ${code}`)),
  );
});
try {
  await Promise.all([
    pipeline(
      child.stdout,
      createWriteStream(`${target}.partial`, { mode: 0o600 }),
    ),
    completion,
  ]);
  await rename(`${target}.partial`, target);
  console.log(`Backup created: ${target}`);
} catch (error) {
  await unlink(`${target}.partial`).catch(() => {});
  throw error;
}
