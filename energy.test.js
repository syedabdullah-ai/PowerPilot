import { test } from "node:test";
import assert from "node:assert/strict";
import { simulate, duration, report } from "./energy.js";
const a = [
  { id: 1, watts: 100, backup_eligible: 1 },
  { id: 2, watts: 10, backup_eligible: 0 },
];
test("runtime countdown and reserve", () => {
  assert.equal(
    duration(simulate(a, [1], 0, 765, 100, false, 0).seconds),
    "07:39:00",
  );
  assert.equal(simulate(a, [1], 0, 765, 100, false, 3600).remaining, 665);
  assert.equal(simulate(a, [1], 0, 765, 100, false, 30000).actual, 0);
});
test("overload, grid-only, empty and grid supply", () => {
  assert.equal(simulate(a, [1], 5, 765, 100, false, 15).actual, 0);
  assert.equal(simulate(a, [2], 0, 765, 100, false, 10).blocked, true);
  assert.equal(simulate(a, [], 0, 765, 100, false, 0).seconds, null);
  assert.equal(simulate(a, [2], 0, 765, 0, true, 90).remaining, 765);
});
test("portable report escapes user input", () => {
  let p = { metrics: { "Backup Wh": 42 }, down: [] };
  const html = report(
    {
      household: [{ name: "<script>" }],
      energy: 100,
      fixed: p,
      adaptive: p,
      need: [],
      lab: [],
    },
    "2026-12-25",
    "home",
    () => "",
    [["Status", "<script>"]],
  );
  assert.ok(
    html.includes("&lt;script&gt;") &&
      html.includes("58.0 Wh") &&
      html.includes("Redacted energy report") &&
      !html.includes("<script>"),
  );
});
test("fractional Wh rounding", () =>
  assert.equal(
    duration(simulate([], [], 120, 509.99999999999994, 300, false, 0).seconds),
    "04:15:00",
  ));
test("startup peak separate from running power and runtime", () => {
  const s = simulate(a, [1], 0, 765, 120, false, 0, 210, 300);
  assert.equal(s.peak, 310);
  assert.ok(
    s.surgeBlocked && !s.overload && s.actual === 0 && s.seconds === null,
  );
  assert.equal(
    simulate(a, [1], 0, 765, 120, false, 0, 200, 300).seconds,
    27540,
  );
  assert.equal(simulate(a, [1], 0, 765, 120, true, 0, 210, 300).actual, 100);
});
test("redact identifiers in plan and snapshot", () => {
  const p = {
    metrics: { "Backup Wh": 42 },
    down: [],
    slots: { 1: [1] },
    reasons: {},
  };
  const html = report(
    {
      household: [{ name: "PRIVATE FAMILY", area: "PRIVATE AREA" }],
      appliance: [{ name: "PRIVATE DEVICE", id: 2 }],
      need: [{ id: 1, member: "PRIVATE MEMBER", appliance_id: 2 }],
      fixed: p,
      adaptive: p,
      energy: 100,
      lab: [],
    },
    "2026-12-25",
    "home",
    () => "01:00",
    [["Devices", "PRIVATE DEVICE"]],
  );
  assert.ok(
    !html.includes("PRIVATE") &&
      html.includes("Member 1") &&
      html.includes("Device 1"),
  );
});
