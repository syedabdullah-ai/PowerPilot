import test from "node:test";
import assert from "node:assert/strict";
import {scheduleAlerts,dueAlerts,calendarFile,LEAD_MS} from "./alerts.js";
const day = "2026-12-25";
test("merged windows, Karachi timeline and midnight rollover", () => {
  const events = scheduleAlerts(day,[95,96,97,97,72,73]);
  assert.deepEqual(events.map(x => [x.kind,new Date(x.at).toISOString()]), [
    ["outage","2026-12-25T13:00:00.000Z"],["return","2026-12-25T13:30:00.000Z"],
    ["outage","2026-12-25T18:45:00.000Z"],["return","2026-12-25T19:30:00.000Z"]
  ]);
});
test("advance alert exactly 15 minutes before, not after nor repeated", () => {
  const [e]=scheduleAlerts(day,[72]);
  assert.deepEqual(dueAlerts([e],e.at-LEAD_MS-1),[]);
  assert.deepEqual(dueAlerts([e],e.at-LEAD_MS),[e]);
  assert.deepEqual(dueAlerts([e],e.at-1,new Set([e.id])),[]);
  assert.deepEqual(dueAlerts([e],e.at),[]);
});
test("calendar includes two reminders and UTC times without personal data", () => {
  const events=scheduleAlerts(day,[72,73]);
  const file=calendarFile(events,true,0);
  assert.equal(file.match(/TRIGGER:-PT15M/g).length,2);
  assert.match(file,/SUMMARY:Demo: Scheduled power return/);
  assert.match(file,/DTSTART:20261225T130000Z/);
});
