import React, { useState } from "react";
import { Clock3, Printer } from "lucide-react";

export default function Recovery({
  data,
  clock,
  spans,
  device,
  day,
  cut,
  hours,
}) {
  const [limit, set] = useState(90);
  const { offers, locked } = data.recovery;
  const q = data.shock[1],
    m = q.metrics;
  const selected = offers.filter((o) => o.delay <= limit);
  const wh = selected.reduce((s, o) => s + o.grid_wh, 0);
  const task = (id) => data.need.find((n) => n.id === id);
  const who = (id) => task(id).member + " · " + device(task(id).appliance_id);
  const original = m["Tasks complete"];
  return (
    <div className="recovery">
      <div className="row">
        <h2>Can we finish after power returns?</h2>
        <button className="link" onClick={() => window.print()}>
          <Printer /> Print plan
        </button>
      </div>
      <small>
        {day} · Karachi · Extra outage {clock(cut)} – {clock(cut + hours * 4)} ·
        Simulation
      </small>
      <p>
        Keep every scheduled slot. Only add grid time after the original
        deadlines, if the household agrees.
      </p>
      <div className="row">
        <label htmlFor="flexibility">
          <Clock3 className="inline" /> Maximum delay per task
        </label>
        <b>{limit} min</b>
      </div>
      <input
        id="flexibility"
        type="range"
        min="0"
        max="240"
        step="15"
        value={limit}
        onChange={(e) => set(+e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        {[...new Set([0, ...offers.map((o) => o.delay)])].map((t) => (
          <button
            key={t}
            className={limit === t ? "primary" : "preset"}
            onClick={() => set(t)}
          >
            {t ? "+" + t + " min" : "Original deadlines"}
          </button>
        ))}
      </div>
      <h3>
        {original} on time + {selected.length} late ={" "}
        {original + selected.length}/{data.need.length} fulfilled
      </h3>
      <small>
        Extra backup 0 Wh · Extra grid {+wh.toFixed(2)} Wh · Estimated PKR{" "}
        {+((wh * data.household[0].tariff) / 1000).toFixed(2)} additional energy
        cost
      </small>
      {offers.map((o) => (
        <div key={o.id} className="row item">
          <div>
            <strong>{who(o.id)}</strong>
            <small>Grid · {spans(o.slots)}</small>
          </div>
          <em className={o.delay > limit ? "warn" : ""}>
            {o.delay > limit ? "Needs" : "Included at"} +{o.delay} min
          </em>
        </div>
      ))}
      {locked.map((id) => (
        <p key={id}>
          {who(id)} requires continuous service. A partial run cannot be joined
          to a later one.
        </p>
      ))}
      {!offers.length && <p>No additional tasks fit this four-hour search.</p>}
      <small>
        Assumes grid returns as simulated. +1d means the next day. Suggestions
        do not edit saved deadlines.
      </small>
    </div>
  );
}
