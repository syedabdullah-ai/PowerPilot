import React, { useEffect, useState } from "react";
import {
  BatteryCharging,
  PlugZap,
  House,
  Play,
  Pause,
  RotateCcw,
  Download,
} from "lucide-react";
import { simulate, duration } from "./energy";
import "./lab.css";
export default function EnergyLab({ d, exportReport, reportBusy, reportAvailable }) {
  const initial = d.appliance
    .filter((a) => a.backup_eligible)
    .slice(0, 2)
    .map((a) => a.id);
  const [ids, select] = useState(initial),
    [extra, add] = useState(0),
    [startup, setStartup] = useState(0),
    [peakLimit, setPeakLimit] = useState(
      d.battery[0].peak_w || d.battery[0].inverter_w,
    ),
    [grid, supply] = useState(false),
    [since, start] = useState(null),
    [saved, save] = useState(0),
    [now, tick] = useState(Date.now()),
    [speed, rate] = useState(1);
  const elapsed =
    saved + (since === null ? 0 : (Math.max(0, now - since) / 1000) * speed);
  const limit = d.battery[0].inverter_w;
  const s = simulate(
    d.appliance,
    ids,
    extra,
    d.energy,
    limit,
    grid,
    elapsed,
    startup,
    peakLimit,
    d.battery[0],
  );
  const running = since !== null && s.remaining > 0;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => tick(Date.now()), 250);
    return () => clearInterval(timer);
  }, [running]);
  function reset() {
    start(null);
    save(0);
  }
  function change(fn, value) {
    reset();
    fn(value);
  }
  const problem =
    s.model.problem ||
    (s.blocked
      ? "Grid-only device selected. Remove it or switch to grid."
      : s.overload
        ? "Inverter limit exceeded. Remove at least " +
          (s.demand - limit) +
          " W."
        : s.surgeBlocked
          ? "Startup peak exceeds the entered inverter peak rating. This simulation cannot start."
          : grid
            ? "Grid supplies the selected devices. Battery charge stays unchanged."
            : !s.demand
              ? "Select a device or add a custom load."
              : !s.remaining
                ? "No usable energy remains. Check the battery settings or reset the simulation."
                : "Estimated time to reserve at a constant load.");
  const list = d.appliance.filter((a) => ids.includes(a.id));
  return (
    <>
      <section>
        <div className="row">
          <h2>What if these run together?</h2>
          <button
            className="link"
            disabled={!reportAvailable}
            onClick={() =>
              exportReport([
                ["Source", grid ? "Grid" : "Backup"],
                ["Device count", list.length],
                ["Startup peak W", s.peak],
                ["Peak limit W", peakLimit],
                ["Custom watts", extra],
                ["Requested W", s.demand],
                ["Supplied W", s.actual],
                ["Remaining Wh", s.remaining.toFixed(1)],
                ["Runtime", duration(s.seconds)],
                ["Status", problem],
              ])
            }
          >
            <Download /> {reportBusy ? "Preparing snapshot…" : "Redacted snapshot"}
          </button>
        </div>
        <small>
          Independent simulation · Changes restart the timer from the saved
          charge. No hardware connection.
        </small>
        <div className="flow" data-flow={s.actual > 0}>
          <div>
            {grid ? <PlugZap /> : <BatteryCharging />}
            <b>{grid ? "Grid" : s.remaining.toFixed(1) + " Wh"}</b>
            <small>{grid ? "Available" : "Battery"}</small>
          </div>
          <i />
          <div>
            <b>{s.actual} W</b>
            <small>{grid ? "Direct" : "Inverter · " + limit + " W"}</small>
          </div>
          <i />
          <div>
            <House />
            <b>{s.demand} W</b>
            <small>Requested</small>
          </div>
        </div>
        <div className="row">
          <div>
            <small>Backup countdown · hh:mm:ss</small>
            <h3 style={{ fontVariantNumeric: "tabular-nums" }}>
              {duration(s.seconds)}
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Power supply"
              value={+grid}
              onChange={(e) => change(supply, !!+e.target.value)}
            >
              <option value="0">Outage</option>
              <option value="1">Grid on</option>
            </select>
            <select
              aria-label="Speed"
              value={speed}
              onChange={(e) => change(rate, +e.target.value)}
            >
              <option value="1">1× real time</option>
              <option value="60">60× demo</option>
            </select>
            <button
              className="primary"
              disabled={!s.actual || grid}
              onClick={() => {
                if (running) {
                  save(elapsed);
                  start(null);
                } else {
                  const t = Date.now();
                  tick(t);
                  start(t);
                }
              }}
            >
              {running ? (
                <>
                  <Pause />
                  Pause
                </>
              ) : (
                <>
                  <Play />
                  {saved ? "Resume" : "Start"}
                </>
              )}
            </button>
            <button onClick={reset}>
              <RotateCcw />
              Reset
            </button>
          </div>
        </div>
        <p role={s.blocked || s.overload ? "alert" : "status"}>{problem}</p>
        <progress
          aria-label="Usable charge remaining"
          value={s.remaining}
          max={d.energy || 1}
        />
      </section>
      <section>
        <div className="row">
          <h2>Appliance switches</h2>
          <button
            className="link"
            onClick={() => {
              change(select, []);
              add(0);
            }}
          >
            Clear loads
          </button>
        </div>
        <div className="loads">
          {d.appliance.map((a) => (
            <button
              key={a.id}
              aria-pressed={ids.includes(a.id)}
              onClick={() =>
                change(
                  select,
                  ids.includes(a.id)
                    ? ids.filter((i) => i !== a.id)
                    : [...ids, a.id],
                )
              }
            >
              <div>
                {a.name}
                <small>
                  {a.watts} W ·{" "}
                  {a.backup_eligible ? "Backup eligible" : "Grid only"}
                </small>
              </div>
              <i />
            </button>
          ))}
        </div>
        <label>
          Extra backup-eligible load (W){" "}
          <input
            type="number"
            min="0"
            max="100000"
            value={extra}
            onChange={(e) =>
              change(
                add,
                e.target.value === ""
                  ? ""
                  : Math.max(0, Math.min(100000, +e.target.value)),
              )
            }
          />
        </label>
        <div className="box mt-4">
          <h2>Startup surge check</h2>
          <p>
            Running {s.demand} W · Starting {s.peak} W · Peak limit {peakLimit}{" "}
            W
          </p>
          <div className="flex flex-wrap gap-3">
            <label>
              Extra startup watts above running load{" "}
              <input
                type="number"
                min="0"
                value={startup}
                onChange={(e) =>
                  change(setStartup, Math.max(0, +e.target.value))
                }
              />
            </label>
            <label>
              Inverter peak rating (W){" "}
              <input
                type="number"
                min="0"
                value={peakLimit}
                onChange={(e) =>
                  change(setPeakLimit, Math.max(0, +e.target.value))
                }
              />
            </label>
          </div>
          <small>
            Saved appliance startup watts are included. These additional
            overrides affect this lab only. Edit Household for scheduling.
            {s.model.volts != null && (
              <>
                {" "}
                Estimated loaded voltage {s.model.volts.toFixed(2)} V · Reserve
                draw factor {s.model.factor.toFixed(2)}×.
              </>
            )}
          </small>
        </div>
      </section>
    </>
  );
}
