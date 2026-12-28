import http from "node:http";
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { readFileSync, mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";

const owner = process.env.RETAINR_OWNER_KEY;
if (!owner || owner.length < 32)
  throw Error(
    "Set RETAINR_OWNER_KEY to a random secret of at least 32 characters.",
  );
const dir = process.env.RETAINR_DATA || "./data";
mkdirSync(dir, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(join(dir, "portal.sqlite"));
db.exec(`CREATE TABLE IF NOT EXISTS engagements (
 id INTEGER PRIMARY KEY, clientKey TEXT UNIQUE, title TEXT, scope TEXT, currency TEXT
); CREATE TABLE IF NOT EXISTS requests (
 id INTEGER PRIMARY KEY, engagement INTEGER, description TEXT, cents INTEGER,
 status TEXT DEFAULT 'requested'
)`);
db.exec(
  "CREATE TABLE IF NOT EXISTS reports(engagement INTEGER,title TEXT,content TEXT,PRIMARY KEY(engagement,title))",
);
if (
  !db
    .prepare("PRAGMA table_info(requests)")
    .all()
    .some((c) => c.name === "updatedAt")
)
  db.exec("ALTER TABLE requests ADD COLUMN updatedAt TEXT");
const digest = (value) => createHash("sha256").update(value).digest();
function fail(status, message) {
  throw Object.assign(Error(message), { status });
}
function field(value, max) {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    fail(400, "Invalid text field.");
  return value.trim();
}
async function body(req) {
  if (req.headers["content-type"] !== "application/json")
    fail(415, "Expected JSON.");
  let raw = "";
  req.setEncoding("utf8");
  for await (const part of req) {
    raw += part;
    if (raw.length > 16384) fail(413, "Request too large.");
  }
  try {
    const data = JSON.parse(raw);
    if (data && typeof data === "object") return data;
  } catch {}
  fail(400, "Invalid JSON.");
}
async function api(req) {
  const token =
    /^Bearer (.+)$/.exec(req.headers.authorization || "")?.[1] || "";
  const admin = timingSafeEqual(digest(token), digest(owner));
  const client = admin
    ? null
    : db
        .prepare("SELECT id FROM engagements WHERE clientKey=?")
        .get(digest(token).toString("hex"));
  if (!admin && !client) fail(401, "Invalid access key.");
  if (req.method === "GET" && req.url === "/api") {
    const engagements = db
      .prepare(
        "SELECT id,title,scope,currency FROM engagements WHERE ? OR id=? ORDER BY id DESC",
      )
      .all(+admin, client?.id ?? 0);
    return {
      admin,
      engagements: engagements.map((e) => ({
        ...e,
        reports: db
          .prepare(
            "SELECT title,content FROM reports WHERE engagement=? ORDER BY title DESC",
          )
          .all(e.id),
        requests: db
          .prepare(
            "SELECT id,description,cents,status,updatedAt FROM requests WHERE engagement=? ORDER BY id DESC",
          )
          .all(e.id),
      })),
    };
  }
  if (req.method !== "POST") fail(404, "Unknown route.");
  const data = await body(req);
  if (admin && req.url === "/api/import") {
    if (
      data.version !== 1 ||
      !["USD", "NZD", "EUR", "AUD", "GBP", "CAD"].includes(data.currency)
    )
      fail(400, "Expected a version 1 blueprint and a currency code.");
    const key = randomBytes(32).toString("base64url");
    db.prepare(
      "INSERT INTO engagements(clientKey,title,scope,currency) VALUES(?,?,?,?)",
    ).run(
      digest(key).toString("hex"),
      field(data.title, 120),
      field(data.scope, 4000),
      data.currency,
    );
    return { key };
  }
  if (admin && req.url === "/api/report") {
    if (
      !Number.isSafeInteger(data.id) ||
      !db.prepare("SELECT id FROM engagements WHERE id=?").get(data.id)
    )
      fail(404, "Unknown engagement.");
    db.prepare(
      "INSERT INTO reports(engagement,title,content) VALUES(?,?,?) ON CONFLICT(engagement,title) DO UPDATE SET content=excluded.content",
    ).run(data.id, field(data.title, 120), field(data.content, 8000));
    return {};
  }
  if (admin && req.url === "/api/rotate") {
    const key = randomBytes(32).toString("base64url");
    const result = db
      .prepare("UPDATE engagements SET clientKey=? WHERE id=?")
      .run(digest(key).toString("hex"), data.id);
    if (!result.changes) fail(404, "Unknown portal.");
    return { key };
  }
  if (client && req.url === "/api/request") {
    db.prepare(
      "INSERT INTO requests(engagement,description,updatedAt) VALUES(?,?,CURRENT_TIMESTAMP)",
    ).run(client.id, field(data.description, 2000));
    return {};
  }
  let result;
  if (admin && req.url === "/api/quote") {
    if (
      !Number.isSafeInteger(data.cents) ||
      data.cents < 0 ||
      data.cents > 100000000
    )
      fail(400, "Invalid quote in cents.");
    result = db
      .prepare(
        "UPDATE requests SET cents=?,status='quoted',updatedAt=CURRENT_TIMESTAMP WHERE id=? AND status='requested'",
      )
      .run(data.cents, data.id);
  } else if (client && req.url === "/api/approve") {
    result = db
      .prepare(
        "UPDATE requests SET status='approved',updatedAt=CURRENT_TIMESTAMP WHERE id=? AND engagement=? AND status='quoted' AND cents=?",
      )
      .run(data.id, client.id, data.cents);
  } else if (admin && req.url === "/api/progress") {
    const previous = { in_progress: "approved", completed: "in_progress" };
    if (!Object.hasOwn(previous, data.status))
      fail(400, "Invalid work status.");
    result = db
      .prepare(
        "UPDATE requests SET status=?, updatedAt=CURRENT_TIMESTAMP WHERE id=? AND status=?",
      )
      .run(data.status, data.id, previous[data.status]);
  } else fail(404, "Unknown route.");
  if (!result.changes) fail(409, "Refresh to see the current request.");
  return {};
}
const assets = new Map([
  ["/", ["public/index.html", "text/html"]],
  ["/blueprint", ["public/blueprint.html", "text/html"]],
  ["/blueprint.js", ["public/blueprint.js", "text/javascript"]],
  ["/app.js", ["public/app.js", "text/javascript"]],
  ["/example.json", ["examples/website-care.json", "application/json"]],
]);
http
  .createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'",
    );
    try {
      const asset = assets.get(req.url);
      if (req.method === "GET" && asset) {
        res.setHeader("Content-Type", asset[1] + "; charset=utf-8");
        return res.end(readFileSync(new URL(asset[0], import.meta.url)));
      }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(await api(req)));
    } catch (e) {
      res.statusCode = e.status || 500;
      res.end(
        JSON.stringify({ error: e.status ? e.message : "Server error." }),
      );
    }
  })
  .listen(
    Number(process.env.PORT || 8182),
    process.env.HOST || "127.0.0.1",
    function () {
      const { address, port } = this.address();
      const local = address === "127.0.0.1" || address === "::1";
      const host = address === "::1" ? "[::1]" : address;
      console.info(
        local
          ? `Retainr portal ready. Open http://${host}:${port} in your browser.`
          : "Retainr portal ready",
      );
    },
  );
