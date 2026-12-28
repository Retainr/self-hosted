import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, cp, readFile, stat } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { once } from "node:events";
test("fresh setup is repeatable and upgrades a 0.1 database without guessing delivery dates", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "retainr-upgrade-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const file of ["scripts", "server.js", "package.json"])
    await cp(file, join(root, file), { recursive: true });
  async function launch() {
    const env = { ...process.env, HOST: "127.0.0.1", PORT: "0" };
    delete env.RETAINR_OWNER_KEY;
    delete env.RETAINR_DATA;
    const child = spawn(process.execPath, ["scripts/start.mjs"], {
      cwd: root,
      env,
    });
    t.after(() => {
      if (child.exitCode === null && !child.signalCode) child.kill();
    });
    let output = "";
    const ready = new Promise((resolve) => {
      child.stdout.on("data", (chunk) => {
        output += chunk;
        if (output.includes("Retainr portal ready")) resolve();
      });
    });
    await Promise.race([
      ready,
      once(child, "exit").then(() => {
        throw Error("startup failed");
      }),
    ]);
    const stopped = once(child, "exit");
    child.kill();
    await stopped;
    assert.doesNotMatch(output, /[a-f0-9]{64}/i);
    assert.match(output, /Open http:\/\/127\.0\.0\.1:[1-9]\d* in your browser/);
    assert.match(output, /open \.env in this folder/);
  }
  await launch();
  const secret = await readFile(join(root, ".env"), "utf8");
  assert.equal((await stat(join(root, ".env"))).mode & 0o777, 0o600);
  const path = join(root, "data", "portal.sqlite");
  const db = new DatabaseSync(path);
  db.exec(
    "ALTER TABLE requests DROP COLUMN updatedAt; INSERT INTO requests(id,engagement,description,status) VALUES(1,1,'legacy','approved')",
  );
  db.close();
  await launch();
  assert.equal(await readFile(join(root, ".env"), "utf8"), secret);
  const upgraded = new DatabaseSync(path);
  const row = upgraded.prepare("SELECT status,updatedAt FROM requests").get();
  assert.equal(row.status, "approved");
  assert.equal(row.updatedAt, null);
  upgraded.close();
});
