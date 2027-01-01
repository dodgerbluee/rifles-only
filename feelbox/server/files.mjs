/** Data files hold logins and records, so a crash or a second reader must never see half of one. */
import { mkdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

export function writeFileWhole(filePath, text) {
  mkdirSync(path.dirname(filePath), { recursive: true });
  let mode = 0o600;
  try {
    mode = statSync(filePath).mode & 0o777;
  } catch {
    /* new file */
  }
  const tmp = `${filePath}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, text, { mode });
    renameSync(tmp, filePath);
  } catch {
    // The file itself may be the mount, which cannot be replaced, only written to.
    rmSync(tmp, { force: true });
    writeFileSync(filePath, text, { mode });
  }
}
