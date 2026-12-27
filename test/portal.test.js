import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";

test("two independent portals, scoped approval and durable state", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "retainr-"));
  const owner = randomBytes(32).toString("hex");
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  let child;
  async function start(dataDir = dir) {
    child = spawn(process.execPath, ["server.js"], {
      env: {
        ...process.env,
        RETAINR_OWNER_KEY: owner,
        RETAINR_DATA: dataDir,
        PORT: String(port),
      },
    });
    await Promise.race([
      once(child.stdout, "data"),
      once(child, "exit").then(() => {
        throw Error("startup failed");
      }),
    ]);
  }
  async function stop() {
    if (child && child.exitCode === null && !child.signalCode) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
  }
  t.after(async () => {
    await stop();
    await rm(dir, { recursive: true, force: true });
  });
  await start();
  const base = "http://127.0.0.1:" + port;
  const call = (key, path = "", data) =>
    fetch(base + "/api" + path, {
      method: data ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: data && JSON.stringify(data),
    });
  assert.equal((await call("wrong")).status, 401);
  const sample = await (await fetch(base + "/example.json")).json();
  const create = async () =>
    (await (await call(owner, "/import", sample)).json()).key;
  const a = await create(),
    b = await create();
  assert.ok(a && b && a !== b);
  assert.equal(
    (await call(a, "/request", { description: "New onboarding flow" })).status,
    200,
  );
  assert.equal(
    (await call(owner, "/quote", { id: 1, cents: 9500 })).status,
    200,
  );
  assert.equal((await call(b, "/approve", { id: 1, cents: 9500 })).status, 409);
  assert.equal((await call(a, "/approve", { id: 1, cents: 9900 })).status, 409);
  assert.equal((await call(a, "/approve", { id: 1, cents: 9500 })).status, 200);
  assert.equal((await call(a, "/approve", { id: 1, cents: 9500 })).status, 409);
  const report = {
    id: 1,
    title: "December report",
    content: "75 minutes remaining",
  };
  assert.equal((await call(a, "/report", report)).status, 404);
  assert.equal((await call(owner, "/report", report)).status, 200);
  assert.deepEqual((await (await call(b)).json()).engagements[0].reports, []);
  assert.equal(
    (await (await call(a)).json()).engagements[0].reports[0].content,
    report.content,
  );
  assert.equal(
    (await call(owner, "/progress", { id: 1, status: "completed" })).status,
    409,
  );
  assert.equal(
    (await call(a, "/progress", { id: 1, status: "in_progress" })).status,
    404,
  );
  assert.equal(
    (await call(owner, "/progress", { id: 1, status: "in_progress" })).status,
    200,
  );
  assert.equal(
    (await call(owner, "/progress", { id: 1, status: "completed" })).status,
    200,
  );
  const extension = join(dir, "installed-example");
  await cp("extensions/care-plan", extension, { recursive: true });
  await promisify(execFile)(
    process.execPath,
    [
      join(extension, "care-plan.mjs"),
      join(extension, "example.json"),
      "--publish",
      "1",
    ],
    { env: { ...process.env, RETAINR_URL: base, RETAINR_OWNER_KEY: owner } },
  );
  await rm(extension, { recursive: true });
  const afterRemoval = await (await call(a)).json();
  assert.ok(
    afterRemoval.engagements[0].reports.some((r) =>
      r.content.includes("Remaining: 75 min"),
    ),
  );
  assert.equal((await (await call(b)).json()).engagements[0].reports.length, 0);
  const runStorage = (...args) =>
    execFileSync(process.execPath, ["scripts/storage.mjs", ...args], {
      env: { ...process.env, RETAINR_DATA: dir },
      stdio: "pipe",
    });
  const snapshot = join(dir, "snapshot.sqlite"),
    recovery = join(dir, "recovered");
  runStorage("backup", snapshot);
  assert.throws(() => runStorage("backup", snapshot));
  runStorage("restore", snapshot, recovery);
  assert.throws(() => runStorage("restore", snapshot, recovery));
  await stop();
  await start(recovery);
  const state = await (await call(a)).json();
  assert.equal(state.engagements.length, 1);
  assert.equal(state.engagements[0].requests[0].status, "completed");
});
