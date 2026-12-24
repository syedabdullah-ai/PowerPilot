import { estimate } from "./field.js";
export function simulate(
  devices,
  ids,
  extra,
  energy,
  inverter,
  grid,
  elapsed,
  startupExtra = 0,
  surgeLimit = inverter,
  battery = null,
) {
  const selected = devices.filter((a) => ids.includes(a.id));
  const demand = selected.reduce((s, a) => s + a.watts, Number(extra));
  const blocked = !grid && selected.some((a) => !a.backup_eligible);
  const overload = !grid && demand > inverter;
  const peak =
    demand === 0
      ? 0
      : demand +
        Number(startupExtra) +
        selected.reduce((s, a) => s + (a.startup_extra_w || 0), 0);
  const surgeBlocked = !grid && peak > surgeLimit;
  const model =
    battery && !grid ? estimate(battery, demand, peak) : { factor: 1 };
  const supply =
    blocked || overload || surgeBlocked || model.problem ? 0 : demand;
  const discharge = grid ? 0 : supply * model.factor;
  const remaining = Math.max(0, energy - (discharge * elapsed) / 3600);
  const actual = grid || remaining > 0 ? supply : 0;
  return {
    demand,
    peak,
    model,
    surgeBlocked,
    blocked,
    overload,
    remaining,
    actual,
    seconds: discharge
      ? Math.floor((remaining * 3600) / discharge + 1e-7)
      : null,
  };
}
export function duration(s) {
  if (s === null) return "—";
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
const esc = (s) =>
  String(s ?? "—")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function report(d, day, mode, spans, extra = []) {
  const h = d.household[0],
    p = d.adaptive,
    f = d.forecast;
  function table(labels, rows) {
    return (
      "<table><thead><tr>" +
      labels.map((k) => "<th>" + esc(k) + "</th>").join("") +
      "</tr></thead><tbody>" +
      rows
        .map(
          (r) =>
            "<tr>" + r.map((v) => "<td>" + esc(v) + "</td>").join("") + "</tr>",
        )
        .join("") +
      "</tbody></table>"
    );
  }
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PowerPilot energy report</title>
 <style>body{font:15px/1.6 system-ui;color:#193247;margin:4% auto;width:92%;max-width:900px}h2{color:#007965}table{border-collapse:collapse;width:100%;font-size:14px}th,td{border-bottom:1px solid #dae5ec;text-align:left;padding:8px;overflow-wrap:anywhere}th{background:#e7f6f4}tr{break-inside:avoid}small{color:#526579}</style>
 <h1>PowerPilot · Redacted energy report</h1><p>${esc(day)} PKT · ${mode === "demo" ? "Synthetic demo" : "Manual inputs"}</p>
 <small>Names and area omitted. Usage times remain visible. Readiness is a planning heuristic. Direct grid cost excludes battery recharging and other charges.</small>
 <p>Readiness ${esc(d.score)} / 100 · Usable ${d.energy.toFixed(1)} Wh · Remaining ${Math.max(0, d.energy - (p.metrics["Reserve draw Wh"] ?? p.metrics["Backup Wh"])).toFixed(1)} Wh · Planned outages ${esc(spans(p.down) || "None")}</p>
 <h2>Plan comparison</h2>${table(
   ["Measure", "Fixed", "Adaptive"],
   Object.keys(p.metrics).map((k) => [k, d.fixed.metrics[k], p.metrics[k]]),
 )}
 <h2>Adaptive schedule</h2>${table(
   ["Member", "Device", "Time", "Result"],
   d.need.map((n) => [
     "Member " +
       (Array.from(new Set(d.need.map((x) => x.member))).indexOf(n.member) + 1),
     "Device " + (d.appliance.findIndex((a) => a.id === n.appliance_id) + 1),
     spans(p.slots[n.id]),
     p.reasons[n.id] || "Complete",
   ]),
 )}
 <h2>Rehearsals</h2>${table(
   ["Hours", "Unmet tasks", "Used Wh", "Preferred Wh"],
   d.lab.map((r) => [
     r.Hours,
     r["Unmet tasks"],
     r["Used Wh"],
     r["Preferred Wh"],
   ]),
 )}
 ${
   extra.length
     ? "<h2>Energy Lab · simulation snapshot</h2>" +
       table(
         ["Measure", "Value"],
         extra.filter(([k]) => k !== "Devices"),
       )
     : ""
 }
 ${
   f
     ? "<h2>Demand forecast</h2><p>" +
       esc(f.source) +
       " · " +
       esc(f.model) +
       " · " +
       esc(f.labels[0]) +
       " to " +
       esc(f.labels.at(-1)) +
       " PKT · PKR " +
       (h.tariff * f.values.reduce((a, b) => a + b, 0)).toFixed(2) +
       " energy only</p>" +
       table(
         ["Model", "Validation MAE", "Test MAE", "Test RMSE"],
         Object.entries(f.metrics).map(([k, v]) => [
           k,
           v.validation_MAE?.toFixed(4) ?? "N/A",
           v.MAE.toFixed(4),
           v.RMSE.toFixed(4),
         ]),
       )
     : ""
 }
 <p><small>Local estimates only. No charging, utility feed, hardware monitoring or safety certification. +1d indicates the next day. Forecast periods follow consumption history independently of the planning date.</small></p></html>`;
}
export function download(d, day, mode, spans, extra) {
  const url = URL.createObjectURL(
    new Blob([report(d, day, mode, spans, extra)], {
      type: "text/html;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "PowerPilot-" + mode + "-" + day + ".html";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
