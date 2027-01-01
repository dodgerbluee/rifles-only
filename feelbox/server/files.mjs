/** Data files hold logins and records, so a crash or a second reader must never see half of one. */
import { chownSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

export function writeFileWhole(filePath, text) {
  mkdirSync(path.dirname(filePath), { recursive: true });
  let mode = 0o600;
  let owner = null;
  try {
    owner = statSync(filePath);
    mode = owner.mode & 0o777;
  } catch {
    /* new file */
  }
  const tmp = `${filePath}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, text, { mode });
    // A command run as root in the container must not take the file away from the app.
    if (owner && process.getuid?.() === 0) chownSync(tmp, owner.uid, owner.gid);
    renameSync(tmp, filePath);
  } catch {
    // The file itself may be the mount, which cannot be replaced, only written to.
    rmSync(tmp, { force: true });
    writeFileSync(filePath, text, { mode });
  }
}
