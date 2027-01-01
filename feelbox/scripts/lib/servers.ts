/** Starts the real lobby and game on free ports, in a throwaway data folder. */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");

export const freePort = () =>
  new Promise<number>((done) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => done(port));
    });
  });

async function start(args: string[], env: Record<string, string>) {
  const clean = { ...process.env };
  for (const k of ["INGEST_TOKEN", "TRUSTED_PROXIES", "ACCOUNTS_PATH", "CAREER_PATH", "ROLE"]) delete clean[k];
  const child = spawn(process.execPath, args, { cwd: ROOT, env: { ...clean, HOST: "127.0.0.1", ...env } });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (out += d));
  const gone = new Promise((done) => child.on("exit", done));
  for (let i = 0; i < 400 && !out.includes(" on http://") && child.exitCode === null; i++) await new Promise((r) => setTimeout(r, 50));
  return {
    log: () => out,
    async stop() {
      child.kill();
      await gone;
    },
  };
}

type Run = (at: string, dir: string, log: () => string, gamePort: number) => Promise<void>;

export async function lobby(env: Record<string, string>, run: Run, prepare?: (dir: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), "rifles-lobby-"));
  let proc: Awaited<ReturnType<typeof start>> | undefined;
  try {
    await prepare?.(dir);
    const port = await freePort();
    const gamePort = await freePort();
    proc = await start(["server/start.mjs"], {
      PORT: String(port),
      DATA_DIR: dir,
      GAME_STATIC: "",
      GAME_WS: `ws://127.0.0.1:${gamePort}/ws`,
      APP_VERSION: "9.8.7",
      ...env,
    });
    await run(`http://127.0.0.1:${port}`, dir, proc.log, gamePort);
  } finally {
    await proc?.stop();
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function game(at: string, dir: string, port: number, run: (log: () => string) => Promise<void>, env: Record<string, string> = {}) {
  const proc = await start(["--import", "tsx", "server/game.ts"], { PORT: String(port), LOBBY_URL: at, DATA_DIR: dir, ...env });
  try {
    await run(proc.log);
  } finally {
    await proc.stop();
  }
}

export const post = (url: string, body: object, headers: Record<string, string> = {}) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
