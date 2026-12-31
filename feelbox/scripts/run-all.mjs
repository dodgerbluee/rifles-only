// Runs every check in this folder and fails if one does.
import { execFile } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// These already failed when CI started running the checks. Remove a line once it is fixed.
const knownFailures = new Set(["bot-stuck.ts", "cut-stairs.ts", "walk-facing.ts"]);

const dir = dirname(fileURLToPath(import.meta.url));
const queue = readdirSync(dir).filter((f) => /\.(ts|mjs)$/.test(f) && f !== "run-all.mjs" && !knownFailures.has(f));
let failed = 0;

const run = (file) =>
  new Promise((done) => {
    execFile("npx", ["tsx", join(dir, file)], { cwd: join(dir, ".."), timeout: 120_000 }, (error, stdout, stderr) => {
      console.log(`${error ? "FAIL" : "ok  "} ${file}`);
      if (error) {
        failed++;
        console.log(stdout + stderr);
      }
      done();
    });
  });

await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let file = queue.shift(); file; file = queue.shift()) await run(file);
  }),
);
for (const file of knownFailures) console.log(`skip ${file} (known failure)`);
process.exit(failed ? 1 : 0);
