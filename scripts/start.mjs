import { randomBytes } from "node:crypto";
import {
  openSync,
  closeSync,
  writeFileSync,
  linkSync,
  unlinkSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
if (Number(process.versions.node.split(".")[0]) < 24)
  throw Error("Install Node.js 24 or later.");
if (!process.env.RETAINR_OWNER_KEY) {
  const temp = ".env." + randomBytes(12).toString("hex");
  const fd = openSync(temp, "wx", 0o600);
  try {
    writeFileSync(
      fd,
      "RETAINR_OWNER_KEY=" + randomBytes(32).toString("hex") + "\n",
    );
    try {
      linkSync(temp, ".env");
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
  } finally {
    closeSync(fd);
    unlinkSync(temp);
  }
  process.loadEnvFile(".env");
  if (!process.env.RETAINR_OWNER_KEY)
    throw Error("Add RETAINR_OWNER_KEY to the existing .env file and restart.");
  console.info(
    "For owner access, open .env in this folder and copy only the value after RETAINR_OWNER_KEY=. Keep it private.",
  );
}
await import("../server.js");
