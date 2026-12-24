import React from "react";
export default function Advice({ data, device, spans, urdu }) {
  const { fixed, adaptive, need } = data;
  const items = need.filter(
    (n) =>
      adaptive.reasons[n.id] ||
      spans(fixed.slots[n.id]) !== spans(adaptive.slots[n.id]),
  );
  const reason = {
    "Battery depleted": "Battery ki energy kam hai",
    "Inverter limit": "Inverter ki watt limit hai",
    "Grid only": "Sirf grid par chal sakta hai",
    "Window too short": "Waqt kam hai",
    "No continuous window": "Musalsal waqt nahi mila",
  };
  return (
    <div className="mt-5">
      <h2>
        {urdu
          ? "Aap ke plan mein kya badla?"
          : "What changed from fixed times?"}
      </h2>
      {!items.length && (
        <p>{urdu ? "Kisi ka waqt nahi badla." : "No requests moved."}</p>
      )}
      {items.map((n) => {
        const id = n.id,
          problem = adaptive.reasons[id],
          v = adaptive.slots[id],
          base = fixed.slots[id];
        const grid = v.filter((t) => !adaptive.down.includes(t)).length * 15;
        const old = spans(base) || (urdu ? "Waqt nahi mila" : "Unscheduled");
        return (
          <div className="task" key={id}>
            <div>
              <strong>
                {n.member} · {device(n.appliance_id)}
              </strong>
              <small>
                {old} → {spans(v) || "—"}
              </small>
              <p>
                {urdu
                  ? "Grid par " +
                    grid +
                    " min aur backup par " +
                    (v.length * 15 - grid) +
                    " min."
                  : grid +
                    " min on grid and " +
                    (v.length * 15 - grid) +
                    " min on backup."}
                {problem &&
                  " " +
                    problem
                      .split(", ")
                      .map((x) => (urdu ? reason[x] || x : x))
                      .join(", ")}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
