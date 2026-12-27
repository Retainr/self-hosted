import test from "node:test";
import assert from "node:assert/strict";
import { render } from "./care-plan.mjs";
const plan = {
  month: "2026-12",
  allowanceMinutes: 30,
  entries: [{ minutes: 45, delivered: "Reviewed signup" }],
  next: "Review feedback",
};
test("shows usage above allowance", () =>
  assert.match(render(plan).content, /Above allowance: 15 min/));
test("rejects invalid inputs", () =>
  assert.throws(() => render({ ...plan, month: "2026-13" })));
