import test from "node:test";
import assert from "node:assert/strict";
import { parseWindows, serialParser, estimate } from "./field.js";
import { simulate } from "./energy.js";
test("KE time-only preview and midnight", () => {
  assert.deepEqual(parseWindows("6:01 PM to 8:05 PM\n23:30 - 01:00"), [
    [72, 81],
    [94, 100],
  ]);
  assert.deepEqual(parseWindows("12:00 AM – 12:00 PM"), [[0, 48]]);
  for (const v of [
    "4000000000000",
    "23:71 - 01:00",
    "1:00 - 1:00",
    "12:00 - 33:00",
  ])
    assert.throws(() => parseWindows(v));
});
test("VE.Direct binary checksum, broken frames and split reads", () => {
  const base = Buffer.from(
    "\r\nPID\t0x203\r\nV\t12750\r\nI\t-2100\r\nSOC\t845\r\nT\t19\r\nChecksum\t",
  );
  const frame = Buffer.concat([
    base,
    Buffer.from([-base.reduce((s, b) => s + b, 0) & 255]),
  ]);
  const read = serialParser();
  assert.deepEqual(read(frame.slice(0, 20)), []);
  assert.deepEqual(read(frame.slice(20)), [
    { voltage: 12.75, soc: 0.845, temperature: 19, amps: -2.1 },
  ]);
  frame[5]++;
  assert.deepEqual(read(frame), []);
});
test("rate loss, sag cutoff and simultaneous peak", () => {
  const b = {
    voltage: 12,
    efficiency: 0.85,
    ah: 100,
    peukert: 1.2,
    resistance_mohm: 50,
  };
  const a = [{ id: 1, watts: 90, startup_extra_w: 100, backup_eligible: 1 }];
  assert.ok(estimate(b, 90).factor > 1);
  assert.ok(simulate(a, [1], 0, 510, 100, false, 0, 0, 180, b).surgeBlocked);
  assert.equal(
    simulate(a, [1], 0, 510, 100, false, 0, 0, 250, { ...b, cutoff_v: 11.9 })
      .actual,
    0,
  );
});
