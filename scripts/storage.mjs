import { DatabaseSync, backup } from "node:sqlite";
import { mkdtempSync, linkSync, rmSync, mkdirSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
process.umask(0o077);
const [operation, file, directory] = process.argv.slice(2);
if (
  !file ||
  !["backup", "restore"].includes(operation) ||
  (operation === "restore" && !directory)
)
  throw Error("Use backup FILE or restore FILE NEW_DIRECTORY");
const restoring = operation === "restore";
const dbPath = resolve(process.env.RETAINR_DATA || "data", "portal.sqlite");
const from = restoring ? resolve(file) : dbPath;
const to = restoring ? resolve(directory, "portal.sqlite") : resolve(file);
if (restoring && existsSync(resolve(directory)))
  throw Error("Restore requires a new directory.");
const db = new DatabaseSync(from, { readOnly: true });
function verify(conn) {
  if (conn.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
    throw Error("SQLite integrity check failed.");
  for (const sql of [
    "SELECT id,clientKey,scope FROM engagements LIMIT 0",
    "SELECT engagement,status,cents FROM requests LIMIT 0",
    "SELECT engagement,title,content FROM reports LIMIT 0",
  ])
    conn.prepare(sql).all();
}
try {
  verify(db);
  if (restoring) mkdirSync(directory, { mode: 0o700 });
  const stage = mkdtempSync(join(dirname(to), ".retainr-copy-"));
  try {
    const candidate = join(stage, "snapshot.sqlite");
    await backup(db, candidate);
    const copy = new DatabaseSync(candidate, { readOnly: true });
    try {
      verify(copy);
    } finally {
      copy.close();
    }
    linkSync(candidate, to);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
} finally {
  db.close();
}
console.log(
  restoring ? "Verified recovery copy created." : "Verified snapshot created.",
);
