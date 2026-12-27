import { readFile } from "node:fs/promises";
export function render(input) {
  const { month, allowanceMinutes, entries, next } = input;
  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
    !Number.isSafeInteger(allowanceMinutes) ||
    allowanceMinutes < 0 ||
    allowanceMinutes > 45000 ||
    !Array.isArray(entries)
  )
    throw Error("Check the month, allowance and entries.");
  for (const e of entries)
    if (
      typeof e.delivered !== "string" ||
      !e.delivered.trim() ||
      !Number.isSafeInteger(e.minutes) ||
      e.minutes < 1 ||
      e.minutes > 45000
    )
      throw Error("Each entry needs delivered work and positive minutes.");
  if (typeof next !== "string" || !next.trim())
    throw Error("Add the next agreed priority.");
  const used = entries.reduce((sum, e) => sum + e.minutes, 0);
  const content = [
    ...entries.map(
      (e) => "- " + e.delivered.trim() + " (" + e.minutes + " min)",
    ),
    "",
    "Included: " + allowanceMinutes + " min",
    "Delivered: " + used + " min",
    "Remaining: " + Math.max(0, allowanceMinutes - used) + " min",
    "Above allowance: " + Math.max(0, used - allowanceMinutes) + " min",
    "",
    "Next priority: " + next.trim(),
  ].join("\n");
  if (content.length > 8000) throw Error("Report exceeds the portal limit.");
  return { title: month + " care report", content };
}
async function main() {
  const [file, flag, id] = process.argv.slice(2);
  const report = render(JSON.parse(await readFile(file, "utf8")));
  if (!flag) {
    console.log(report.title + "\n\n" + report.content);
    return;
  }
  if (
    flag !== "--publish" ||
    !Number.isSafeInteger(Number(id)) ||
    Number(id) < 1
  )
    throw Error("Use FILE --publish ENGAGEMENT_ID.");
  const origin = new URL(process.env.RETAINR_URL || "http://127.0.0.1:8182");
  if (
    origin.protocol !== "https:" &&
    !(
      origin.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)
    )
  )
    throw Error("Use HTTPS for a remote portal.");
  if (origin.username || origin.password)
    throw Error("Remove credentials from the URL.");
  if (!process.env.RETAINR_OWNER_KEY) throw Error("Set RETAINR_OWNER_KEY.");
  const result = await fetch(new URL("/api/report", origin), {
    method: "POST",
    redirect: "error",
    headers: {
      Authorization: "Bearer " + process.env.RETAINR_OWNER_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ id: Number(id), ...report }),
  });
  if (!result.ok) throw Error("Portal returned " + result.status);
  console.log("Published " + report.title + " to engagement " + id);
}
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
