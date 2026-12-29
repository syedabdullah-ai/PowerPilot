import Account from "./Account.jsx";
import {needsForecastPackages} from "./forecast-request.js";
import {useDialogFocus} from "./dialog-focus.js";
import {createWorkerTransport, withReadTimeout} from "./worker-transport.js";
import {accountAuth, watchAccount, requireCurrentAccount, loadCloudSnapshot, saveCloudSnapshot} from "./account-store.js";
import {workspaceFor, readSnapshot, saveSnapshot, readWorkspace, saveWorkspace, readDay, saveDay} from "./home-storage.js";
import PowerAlerts from "./PowerAlerts.jsx";
import Chat from "./Chat";
import EnergyLab from "./EnergyLab";
import { download } from "./energy";
import { Download, Activity } from "lucide-react";

import Recovery from "./Recovery";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { motion, useReducedMotion } from "framer-motion";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceArea,
} from "recharts";
import {
  LayoutDashboard,
  House,
  Route,
  FlaskConical,
  ChartNoAxesCombined,
  Sparkles,
  BatteryCharging,
  Clock3,
  ArrowUpRight,
  ArrowRight,
  RotateCcw,
  Menu,
  X,
  CheckCheck,
  MapPin,
  CalendarDays,
  Plus,
  Trash2,
  Pencil,
  ShieldCheck,
  Sun,
  ChevronRight,
  PlugZap,
} from "lucide-react";
import Scene from "./Scene";
import karachi from "./karachi_results.json";
import Field, { incoming } from "./Field.jsx";
import { estimate } from "./field.js";
import "./style.css";
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const browserRuntime = import.meta.env.VITE_BROWSER_RUNTIME === "1";
const publicSession = import.meta.env.VITE_PUBLIC_SESSION === "1";
const localWorker = createWorkerTransport({
  makeWorker: () => new Worker(new URL("./python-worker.js", import.meta.url), {type:"module"}),
});
let requestQueue = Promise.resolve();
function localSiteStorage() {
  try { return window.localStorage; } catch { return null; }
}
function browserRequest(url, body) {
  // Queue requests so a read cannot overtake the localStorage commit of a
  // preceding write. Web Locks additionally serialize each workspace across tabs.
  const workspace = workspaceFor(url);
  const uid = workspace === "home" ? accountAuth?.currentUser?.uid ?? null : null;
  const run = () => {
    const execute = async () => {
      if (workspace === "home") requireCurrentAccount(uid);
      const cloud = uid ? await withReadTimeout(loadCloudSnapshot(uid)) : null;
      return workerRequest(url, body, workspace, uid, cloud);
    };
    if (workspace && navigator.locks?.request) {
      return navigator.locks.request("powerpilot-" + workspace + "-" + (uid ?? "local") + "-v1", execute);
    }
    return execute();
  };
  const result = requestQueue.then(run, run);
  requestQueue = result.catch(() => {});
  return result;
}
async function workerRequest(url, body, workspace, uid, cloud) {
  const previous = uid ? cloud.snapshot : workspace ? readSnapshot(localSiteStorage(), workspace) : null;
  const data = await localWorker.request({url,body,snapshot:previous}, {longRunning:needsForecastPackages(url,body)});
  // A transport timeout is settled before committing data. Only a response from
  // the current worker can reach storage; never automatically retry a write.
  if (workspace === "home") requireCurrentAccount(uid);
  if (data.snapshot) {
    if (uid) await saveCloudSnapshot(uid,cloud.version,data.snapshot);
    else saveSnapshot(localSiteStorage(),workspace,previous,data.snapshot);
  }
  return data.result;
}
let sessionToken = null;
let pendingSession = null;

async function getSessionToken() {
  if (sessionToken) return sessionToken;
  if (!pendingSession) {
    pendingSession = fetch(apiBaseUrl + "/api/session", {method: "POST"})
      .then(async (r) => {
        if (!r.ok) throw Error("The demo server is busy. Please try again.");
        const data = await r.json();
        sessionToken = data.token;
        return sessionToken;
      })
      .finally(() => { pendingSession = null; });
  }
  return pendingSession;
}

const pages = [
  "Overview",
  "Household",
  "Autopilot",
  "Blackout Lab",
  "Forecast & Budget",
  "AI Advisor",
  "Energy Lab",
  "Connections & trials",
];
const icons = [
  LayoutDashboard,
  House,
  Route,
  FlaskConical,
  ChartNoAxesCombined,
  Sparkles,
  Activity,
  PlugZap,
];
const clock = (t) =>
  String(Math.floor(t / 4) % 24).padStart(2, "0") +
  ":" +
  String((t % 4) * 15).padStart(2, "0") +
  (t >= 96 ? " +" + Math.floor(t / 96) + "d" : "");
const num = (v) =>
  v == null ? "—" : Number(v.toFixed(2)).toLocaleString("en-US");
const keys = {
  household: { name: "", area: "Karachi", budget: 500, tariff: 55 },
  battery: {
    voltage: 12,
    ah: 100,
    soc: 1,
    min_soc: 0.5,
    efficiency: 0.85,
    inverter_w: 300,
    peak_w: 0,
    resistance_mohm: 0,
    cutoff_v: 0,
    temperature_c: 25,
    cold_pct_per_c: 0,
    peukert: 1,
    rated_hours: 20,
  },
  appliance: {
    name: "",
    watts: 60,
    priority: 3,
    backup_eligible: 1,
    startup_extra_w: 0,
  },
  need: {
    member: "",
    appliance_id: 0,
    earliest: 72,
    deadline: 88,
    duration_min: 60,
    minimum_minutes: 30,
    priority: 3,
    interruptible: 1,
  },
  outage: { start: 72, end: 88 },
};
const titles = [
  "Home & budget",
  "Battery",
  "Appliances",
  "Members & needs",
  "Outage windows",
];
const labels = {
  budget: "Daily budget (PKR)",
  tariff: "Tariff (PKR/kWh)",
  ah: "Capacity (Ah)",
  soc: "Charge (0–1)",
  min_soc: "Reserve (0–1)",
  efficiency: "Efficiency (0–1)",
  inverter_w: "Inverter (W)",
  voltage: "Source voltage (V)",
  startup_extra_w: "Extra startup W",
  peak_w: "Peak W (0 = running rating)",
  resistance_mohm: "Series resistance (mΩ)",
  cutoff_v: "Cutoff V (0 = off)",
  temperature_c: "Battery temperature °C",
  cold_pct_per_c: "Capacity loss % per °C below 25",
  peukert: "Peukert exponent (1–2)",
  rated_hours: "Ah rating period (h)",
  priority: "Priority (1–5)",
  appliance_id: "Appliance",
  duration_min: "Duration (min)",
  minimum_minutes: "Minimum (min)",
};
const times = Array.from({ length: 96 }, (_, i) => (
  <option key={i} value={i}>
    {clock(i)}
  </option>
));
function Time({ v, set, label="Start time" }) {
  return (
    <select aria-label={label} value={v} onChange={(e) => set(+e.target.value)}>
      {times}
    </select>
  );
}
function Metrics({ a, b }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>Measure</th>
            <th>Fixed</th>
            <th>Adaptive</th>
            <th>Change</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(a.metrics).map(([k, v]) => (
            <tr key={k}>
              <td>{k}</td>
              <td>{num(v)}</td>
              <td>{num(b.metrics[k])}</td>
              <td>{v == null ? "—" : num(b.metrics[k] - v)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Chart({ rows, second, unit, off = [] }) {
  return (
    <div style={{ height: 235 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ left: -14, right: 14, top: 16 }}>
          <defs>
            <linearGradient id="area" x2="0" y2="1">
              <stop stopColor="#08b292" stopOpacity=".28" />
              <stop offset="1" stopColor="#08b292" stopOpacity=".01" />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="#e6ecf2"
            strokeDasharray="4 4"
          />
          <XAxis
            dataKey="time"
            minTickGap={32}
            tickFormatter={(v) => v.slice(-5)}
            axisLine={false}
            tickLine={false}
            tickMargin={10}
          />
          <YAxis axisLine={false} tickLine={false} width={58} />
          <Tooltip formatter={(v) => num(v) + " " + unit} />
          {off
            .filter((t) => !off.includes(t - 1))
            .map((t) => {
              let j = t;
              while (off.includes(j)) j++;
              return (
                <ReferenceArea
                  key={t}
                  x1={clock(t)}
                  x2={clock(j)}
                  fill="#ffc968"
                  fillOpacity={0.18}
                />
              );
            })}
          {second && (
            <Area
              dataKey={second}
              type="monotone"
              stroke="#93a0bb"
              strokeDasharray="5 5"
              strokeWidth={2}
              fill="none"
            />
          )}
          <Area
            type={unit === "W" ? "stepAfter" : "monotone"}
            dataKey={unit === "W" ? "Adaptive" : "Forecast"}
            stroke="#009d83"
            strokeWidth={2.8}
            fill="url(#area)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
async function request(url, body, retry = true) {
  if (browserRuntime) return browserRequest(url, body);
  const headers = body ? {"Content-Type": "application/json"} : {};
  if (publicSession) headers.Authorization = "Bearer " + await getSessionToken();
  const r = await fetch(apiBaseUrl + url, {
    method: body ? "POST" : "GET",
    headers,
    ...(body ? {body: JSON.stringify(body)} : {}),
  });
  if (publicSession && r.status === 401 && retry) {
    sessionToken = null;
    return request(url, body, false);
  }
  const x = await r.json();
  if (!r.ok)
    throw Error(
      typeof x.detail === "string" ? x.detail : "Check the form fields.",
    );
  return x;
}
function LoadingPanel({message, error, retry, children}) {
  const [slow,setSlow]=useState(false);
  useEffect(()=>{
    const timer=setTimeout(()=>setSlow(true),15000);
    return ()=>clearTimeout(timer);
  },[]);
  return <div className="startup-shell">
    <section className="startup-card">
      <img src="/powerpilot-logo.svg" alt="" width="54" height="54" />
      <h1>PowerPilot AI</h1>
      {error ? <p role="alert">{error}</p> : <p role="status">{message}</p>}
      {!error && <div className="startup-progress" aria-hidden="true"><i /></div>}
      {slow && !error && <small>First-time downloads can take a few minutes on a slow connection. Existing workspace data is kept.</small>}
      <div className="startup-actions">
        {error ? <button className="primary" onClick={retry}><RotateCcw aria-hidden="true" /> Retry</button> : slow && <button className="link" onClick={()=>location.reload()}><RotateCcw aria-hidden="true" /> Reload page</button>}
        {children}
      </div>
    </section>
  </div>;
}
function App({session={user:null,verified:false}, refreshAccount=()=>{}}) {
  const [page, go] = useState(incoming() ? 7 : 0),
    [mode, modeSet] = useState(() => session.user ? (session.verified ? "home" : "demo") : incoming() ? "home" : browserRuntime ? readWorkspace(localSiteStorage()) : "demo"),
    [day, dateSet] = useState(
      (browserRuntime && readDay(localSiteStorage())) || new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Karachi" }).format(
        new Date(Date.now() + 86400000),
      ),
    ),
    [d, set] = useState(),
    [err, error] = useState(""),
    [rev, reload] = useState(0),
    [menu, open] = useState(false),
    [start, S] = useState(72),
    [cut, C] = useState(88),
    [hours, H] = useState(2),
    [shock, toggle] = useState(false),
    [fixed, F] = useState(false),
    [edit, E] = useState(),
    [load, L] = useState(100),
    [busy, B] = useState(false),
    [reportBusy,setReportBusy] = useState(false);
  const forecastEnabled=!browserRuntime || page===4;
  const reducedMotion = useReducedMotion();
  const sending = useRef(false);
  const editDialog=useDialogFocus(!!edit,()=>{if(!busy){E(null);error("");}});
  const url = "/api/" + mode;
  useEffect(()=>{if(!menu)return;const key=e=>{if(e.key==="Escape")open(false);};document.addEventListener("keydown",key);return()=>document.removeEventListener("keydown",key);},[menu]);
  useEffect(() => { if (browserRuntime && !session.user) saveWorkspace(localSiteStorage(), mode); }, [mode, session.user]);
  useEffect(() => { if (browserRuntime) saveDay(localSiteStorage(), day); }, [day]);
  useEffect(() => {
    let active = true;
    error("");

    request(url + "?" + new URLSearchParams({ day, start, cut, hours, ...(browserRuntime ? {include_forecast:forecastEnabled?"1":"0"} : {}) }))
      .then((x) => {
        if (active) set({...x, alertDay: day, alertMode: mode, alertRev: rev, resultStart:start, resultCut:cut, resultHours:hours, forecastLoaded:forecastEnabled});
      })
      .catch((e) => active && error(e.message));
    return () => {
      active = false;
    };
  }, [mode, day, start, cut, hours, rev, forecastEnabled]);
  async function send(body) {
    if (sending.current) return;
    sending.current=true;
    B(true);
    error("");
    try {
      let x = await request(url, body);

      {
        E(null);
        reload((r) => r + 1);
      }
    } catch (e) {
      error(e.message);
    } finally {
      sending.current=false;
      B(false);
    }
  }
  function nav(i) {
    go(i);
    open(false);
    window.scrollTo(0, 0);
  }
  if (!d) return <LoadingPanel message={browserRuntime ? "Loading the Python engine…" : "Loading your energy plan…"} error={err} retry={()=>reload(r=>r+1)}>
    {mode === "home" && <button onClick={()=>{modeSet("demo");go(0);}}>Open Demo</button>}
    {accountAuth && <Account session={session} busy={busy} refreshAccount={refreshAccount}/>}
  </LoadingPanel>;
  const currentPlan = d.alertDay===day && d.alertMode===mode && d.alertRev===rev && d.resultStart===start && d.resultCut===cut && d.resultHours===hours;
  const {
      adaptive: p,
      fixed: f,
      forecast: y,
      energy,
      need,
      appliance,
      score,
    } = d,
    h = d.household[0],
    b = d.battery[0],
    m = p.metrics,
    total = need.length,
    done = m["Tasks complete"],
    first = p.down[0],
    left = Math.max(0, energy - m["Reserve draw Wh"]),
    plan = fixed ? f : p;
  let end = first;
  while (p.down.includes(end)) end++;
  const device = (id) => appliance.find((x) => x.id === id)?.name;
  const spans = (v) =>
    v
      .filter((t) => !v.includes(t - 1))
      .map((t) => {
        let j = t;
        while (v.includes(j)) j++;
        return clock(t) + " – " + clock(j);
      })
      .join(", ");
  const last = Math.max(
    96,
    ...p.down.map((t) => t + 1),
    ...need.map((r) => r.deadline),
  );
  const graph = Array.from({ length: last + 1 }, (_, t) => ({
    time: clock(t),
    Adaptive: p.loads[t] || 0,
    Fixed: f.loads[t] || 0,
  }));
  function tasks(q, short = false) {
    return (
      <>
        {!total && (
          <button onClick={() => nav(1)}>
            Add household needs <Plus />
          </button>
        )}
        {[...need]
          .sort((a, b) => (q.slots[a.id][0] ?? 999) - (q.slots[b.id][0] ?? 999))
          .map((r) => {
            let v = q.slots[r.id];
            return (
              <div className="task" key={r.id}>
                <div className="avatar">{r.member[0]}</div>
                <div className="grow">
                  <strong>
                    {device(r.appliance_id)} · {r.member}
                  </strong>
                  <small>
                    {spans(v) || "Unscheduled"}{" "}
                    {q.reasons[r.id] && " · " + q.reasons[r.id]}
                  </small>
                  {!short && (
                    <>
                      <small>
                        Requested {clock(r.earliest)} – {clock(r.deadline)} ·
                        Priority {r.priority} · Minimum {r.minimum_minutes} min
                      </small>
                      <div className="track">
                        {graph.slice(0, -1).map((_, t) => (
                          <i
                            key={t}
                            style={{
                              background: v.includes(t)
                                ? q.down.includes(t)
                                  ? "#f9af43"
                                  : "#00ac8d"
                                : "#edf1f6",
                            }}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <em className={q.reasons[r.id] ? "warn" : ""}>
                  {v.length * 15}/{r.duration_min} min
                </em>
              </div>
            );
          })}
      </>
    );
  }
  const panel = (title, body, action) => (
    <section>
      <div className="row">
        <h2>{title}</h2>
        {action}
      </div>
      {body}
    </section>
  );
  const stat = (Icon, title, value, sub, color) => (
    <section className="stat">
      <div className="flex gap-3 items-center">
        <span className={color}>
          <Icon />
        </span>
        {title}
      </div>
      <h3>{value}</h3>
      <small>{sub}</small>
    </section>
  );
  async function exportReport(extra=[]) {
    if (!currentPlan || busy || reportBusy)return;
    setReportBusy(true);
    try {
      const latest=browserRuntime && !d.forecastLoaded && d.has_history
        ? await request(url + "?" + new URLSearchParams({day,start,cut,hours,include_forecast:"1"}))
        : d;
      download(latest,day,mode,spans,extra);
    } catch(e) {error(e.message);}
    finally {setReportBusy(false);}
  }
  const button = (text, i) => (
    <button className="link" onClick={() => nav(i)}>
      {text}
      <ArrowUpRight />
    </button>
  );
  function form(e) {
    e.preventDefault();
    const values = {};
    for (let [k, v] of new FormData(e.target))
      values[k] = typeof keys[edit.table][k] === "number" ? +v : v;
    for (let [a, z] of [
      ["earliest", "deadline"],
      ["start", "end"],
    ])
      if (values[z] <= values[a]) values[z] += 96;
    send({ action: "save", table: edit.table, id: edit.row.id || 0, values });
  }
  return (
    <>
      {menu && <div className="veil" onClick={() => open(false)} />}
      <aside id="workspace-nav" aria-label="Workspace navigation" className={menu ? "show" : ""}>
        <button className="mobile mobile-close" aria-label="Close navigation" onClick={()=>open(false)}><X aria-hidden="true"/></button>
        <div className="brand">
          <img className="brand-mark" src="/powerpilot-logo.svg" alt="" width="40" height="40" />
          <div className="brand-wordmark">PowerPilot <sup>AI</sup><small>SMART ENERGY</small></div>
        </div>
        <div className="switch">
          {["demo", "home"].map((k, i) => (
            <button
              key={k}
              disabled={busy||reportBusy}
              aria-pressed={mode===k}
              className={mode === k ? "chosen" : ""}
              onClick={() => {
                if (mode !== k) {
                  if (k === "home" && session.user && !session.verified) {error("Verify your email using the account menu to open My Home.");return;}
                  set(null);
                  modeSet(k);
                  open(false);
                  toggle(false);
                }
              }}
            >
              {i ? "My home" : "Demo"}
            </button>
          ))}
        </div>
        {pages.map((v, i) => {
          let Icon = icons[i];
          return (
            <React.Fragment key={v}>
              {(i === 0 || i === 3) && (
                <label>{i ? "Insights" : "Workspace"}</label>
              )}
              <button
                className={page === i ? "active" : ""}
                aria-current={page === i ? "page" : undefined}
                onClick={() => nav(i)}
              >
                <Icon />
                {v}
              </button>
            </React.Fragment>
          );
        })}
        <div className="grow" />
        {mode === "demo" && (
          <button
            disabled={busy}
            onClick={() => {
              if(!confirm("Restore the fictional Demo? My Home will not be changed."))return;
              F(false);
              send({ action: "restore" });
              toggle(false);
              S(72);
              C(88);
              H(2);
            }}
          >
            <RotateCcw />
            Restore demo
          </button>
        )}
        <div className="profile">
          <div className="avatar">{h.name[0]}</div>
          <div>
            <b>{h.name}</b>
            <small>{h.area} · PKT</small>
          </div>
        </div>
      </aside>
      <main>
        <header className="row">
          <div className="flex items-center gap-3">
            <button
              className="mobile"
              aria-label="Open navigation"
              aria-expanded={menu}
              aria-controls="workspace-nav"
              onClick={() => open(true)}
            >
              <Menu />
            </button>
            <h1>{pages[page]}</h1>
          </div>
          <div className="header-actions">
            <button
              className="link report-download"
              aria-label={reportBusy ? "Preparing redacted report" : "Download redacted report"}
              disabled={!currentPlan || busy || reportBusy}
              onClick={()=>exportReport()}
            >
              <Download aria-hidden="true" /> <span>{reportBusy ? "Preparing report…" : "Redacted report"}</span>
            </button>
            <small className="status">
              <i /> {mode === "demo" ? "Demo household" : session.user && session.verified ? "Cloud workspace" : browserRuntime ? "Local workspace" : "Manual plan"}
            </small>
            <input
              aria-label="Planning day"
              type="date"
              value={day}
              min="2000-01-01"
              max="2099-12-31"
              onChange={(e) =>
                e.target.value &&
                e.target.validity.valid &&
                dateSet(e.target.value)
              }
            />
            {accountAuth && <Account session={session} busy={busy||reportBusy} refreshAccount={refreshAccount} />}
            <PowerAlerts day={day} down={p.down} mode={mode} ready={currentPlan && !busy} />
          </div>
        </header>
        {err && !edit && <div className="plan-status" role="alert">{!currentPlan && <span>Previous results are shown; reminders and report export are paused. </span>}{err}{!currentPlan && <button onClick={()=>reload(r=>r+1)}>Retry calculation</button>}</div>}
        {!currentPlan && !err && <div className="plan-status updating" role="status">Recalculating… The results shown are from the previous calculation. Reminders and report export are paused.</div>}
        <motion.article
          key={page}
          initial={reducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.22 }}
        >
          {page === 0 && (
            <>
              <div className="hero">
                <Scene />
                <div className="copy">
                  <div className="eyebrow">
                    <MapPin />
                    {h.area} · DAY PLAN
                  </div>
                  <h4>
                    {!total
                      ? "Plan your first day"
                      : done === total
                        ? "Your day is covered."
                        : total - done + " needs pending"}
                  </h4>
                  <p>
                    {total
                      ? done +
                        " of " +
                        total +
                        " tasks fit your schedule with " +
                        num(left) +
                        " Wh to spare."
                      : "Add appliances and needs to calculate a plan."}
                  </p>
                  <button
                    className="primary"
                    onClick={() => nav(total ? 2 : 1)}
                  >
                    {total ? "View energy plan" : "Set up home"} <ArrowRight />
                  </button>
                </div>
              </div>
              {total > 0 && (
                <div className="proof row">
                  <div>
                    <b>
                      Fixed {f.metrics["Tasks complete"]}/{total} → Adaptive{" "}
                      {done}/{total} on time
                    </b>
                    <small>
                      Same outage and battery · {num(f.metrics["Need-hours"])} →{" "}
                      {num(m["Need-hours"])} need-hours ·{" "}
                      {num(f.metrics["Backup Wh"])} → {num(m["Backup Wh"])} Wh
                      backup
                    </small>
                    <small>
                      Total {num(f.metrics["Total Wh"])} → {num(m["Total Wh"])}{" "}
                      Wh · Direct grid PKR {num(f.metrics["Direct grid PKR"])} →{" "}
                      {num(m["Direct grid PKR"])}. Excludes recharging and other
                      charges.
                    </small>
                  </div>
                  <button
                    className="primary"
                    onClick={() => {
                      toggle(true);
                      nav(3);
                    }}
                  >
                    What if power stays off? <ArrowRight />
                  </button>
                </div>
              )}
              <div className="stats">
                {stat(
                  ShieldCheck,
                  "Readiness",
                  score == null ? "—" : score + " / 100",
                  "Planning heuristic · no safety rating",
                  "green",
                )}
                {stat(
                  BatteryCharging,
                  "Usable backup",
                  num(energy) + " Wh",
                  num(m["Backup Wh"]) + " Wh allocated",
                  "blue",
                )}
                {stat(
                  Clock3,
                  "First outage",
                  first == null ? "None" : clock(first),
                  first == null
                    ? "No window entered"
                    : "Until " +
                        clock(end) +
                        " · " +
                        num((end - first) / 4) +
                        " hours",
                  "amber",
                )}
                {stat(
                  CheckCheck,
                  "Tasks complete",
                  done + " / " + total,
                  num(m["Need-hours"]) + " need-hours served",
                  "purple",
                )}
              </div>
              <div className="split">
                {panel(
                  "Scheduled power",
                  <>
                    <div className="legend">
                      <b>● Adaptive</b>
                      <span>┄ Fixed</span>
                      <span>🟨 Outage</span>
                    </div>
                    <Chart rows={graph} second="Fixed" unit="W" off={p.down} />
                  </>,
                  <small>Watts</small>,
                )}
                {panel(
                  "Backup allocation",
                  <>
                    <div
                      className="ring"
                      style={{
                        "--pct":
                          (energy ? (100 * m["Reserve draw Wh"]) / energy : 0) +
                          "%",
                      }}
                    >
                      <div>
                        <BatteryCharging />
                        <h2>{num(left)} Wh</h2>
                        <small>Remaining</small>
                      </div>
                    </div>
                    <div className="row">
                      <small>Allocated</small>
                      <strong>
                        {num(m["Reserve draw Wh"])} Wh incl. losses
                      </strong>
                    </div>
                    <div className="row">
                      <small>Inverter limit</small>
                      <strong>{b.inverter_w} W</strong>
                    </div>
                  </>,
                  button("Test outage", 3),
                )}
              </div>
              {panel("Daily schedule", tasks(p, true), button("Full plan", 2))}
              {panel(
                "Readiness breakdown",
                <>
                  {Object.entries(d.parts).map(([k, v]) => (
                    <div className="row" key={k}>
                      {k}
                      <b>{v == null ? "N/A" : num(v * 100) + "%"}</b>
                    </div>
                  ))}
                  <small>
                    Weights exclude missing data. Backup compares available
                    energy with preferred outage demand.
                  </small>
                </>,
              )}
            </>
          )}
          {page === 1 && (
            <>
              {Object.keys(keys).map((t, i) => (
                <React.Fragment key={t}>
                  {panel(
                    titles[i],
                    <>
                      {!d[t].length && <small>No entries yet</small>}
                      {d[t].map((r, j) => (
                        <div className="row item" key={j}>
                          <div>
                            <strong>
                              {
                                [
                                  h.name + " · " + h.area,
                                  b.voltage + " V · " + b.ah + " Ah",
                                  r.name,
                                  r.member + " · " + device(r.appliance_id),
                                  clock(r.start) + " – " + clock(r.end),
                                ][i]
                              }
                            </strong>
                            <small>
                              {
                                [
                                  "Daily budget PKR " +
                                    h.budget +
                                    " · PKR " +
                                    h.tariff +
                                    "/kWh",
                                  num(b.soc * 100) +
                                    "% charged · " +
                                    num(b.min_soc * 100) +
                                    "% reserve · " +
                                    num(b.efficiency * 100) +
                                    "% efficiency · " +
                                    b.inverter_w +
                                    " W inverter · " +
                                    (b.peak_w || b.inverter_w) +
                                    " W peak · " +
                                    b.temperature_c +
                                    " °C",
                                  r.watts +
                                    " W · " +
                                    (r.backup_eligible
                                      ? "Backup enabled"
                                      : "Grid only") +
                                    " · Priority " +
                                    r.priority +
                                    " · " +
                                    r.startup_extra_w +
                                    " W extra at startup",
                                  clock(r.earliest) +
                                    " – " +
                                    clock(r.deadline) +
                                    " · " +
                                    r.duration_min +
                                    " min · Priority " +
                                    r.priority,
                                  r.source,
                                ][i]
                              }
                            </small>
                          </div>
                          <div className="flex">
                            <button
                              aria-label={"Edit " + t + (r.name ? " "+r.name : "")}
                              disabled={busy}
                              onClick={() => E({ table: t, row: r })}
                            >
                              <Pencil />
                            </button>
                            {i > 1 && (
                              <button
                                aria-label={"Delete " + t}
                                onClick={() =>
                                  confirm("Delete this entry?") &&
                                  send({ action: "delete", table: t, id: r.id })
                                }
                              >
                                <Trash2 />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </>,
                    i > 1 && (
                      <button
                        className="link"
                        disabled={busy || (i === 3 && !appliance.length)}
                        onClick={() =>
                          E({
                            table: t,
                            row:
                              t === "need"
                                ? {
                                    ...keys[t],
                                    priority: appliance[0].priority,
                                    appliance_id: appliance[0].id,
                                  }
                                : keys[t],
                          })
                        }
                      >
                        <Plus /> Add {t}
                      </button>
                    ),
                  )}
                </React.Fragment>
              ))}
              {panel(
                "Estimated runtime",
                <div className="row">
                  <label>
                    Constant watts{" "}
                    <input
                      type="number"
                      min="0"
                      value={load}
                      onChange={(e) => L(+e.target.value)}
                    />
                  </label>
                  <b>
                    {load > b.inverter_w
                      ? "Above inverter limit"
                      : load > 0
                        ? estimate(b, load).problem ||
                          num(energy / load / estimate(b, load).factor) + " h"
                        : "—"}
                  </b>
                </div>,
              )}
            </>
          )}
          {page === 2 && (
            <>
              {panel(
                "Daily timeline",
                <>
                  <p>
                    Fixed uses preferred starts. Adaptive compares priority,
                    deadlines and energy use in 15-minute slots. Green marks
                    grid supply and amber marks backup.
                  </p>
                  {tasks(plan)}
                </>,
                <select aria-label="Schedule plan" value={+fixed} onChange={(e) => F(!!+e.target.value)}>
                  <option value={0}>Adaptive</option>
                  <option value={1}>Fixed</option>
                </select>,
              )}
              {panel(
                "Plan comparison",
                <>
                  <Metrics a={f} b={p} />
                  <small>
                    Need-hours count individual requests. Shared appliances draw
                    power once.
                  </small>
                </>,
              )}
            </>
          )}
          {page === 3 && (
            <>
              {panel(
                "Unexpected outage",
                <>
                  <p>
                    Merge an extra outage with manual windows. Both plans
                    preserve elapsed activity.
                  </p>
                  <div className="flex gap-3 flex-wrap items-center">
                    Start <Time v={cut} set={C} label="Unexpected outage start"/> Duration{" "}
                    <select aria-label="Unexpected outage duration" value={hours} onChange={(e) => H(+e.target.value)}>
                      {Array.from({ length: 12 }, (_, i) => (
                        <option key={i} value={i + 1}>
                          {i + 1} h
                        </option>
                      ))}
                    </select>
                    <button className="primary" onClick={() => toggle(!shock)}>
                      {shock ? "Clear simulation" : "Simulate & replan"}
                    </button>
                  </div>
                  {shock && currentPlan && (
                    <>
                      <h3>
                        {done} → {d.shock[1].metrics["Tasks complete"]} tasks on
                        time after disruption
                      </h3>
                      {d.recovery && (
                        <Recovery
                          key={[cut, hours, day, mode].join("-")}
                          data={d}
                          day={day}
                          cut={cut}
                          hours={hours}
                          clock={clock}
                          spans={spans}
                          device={device}
                        />
                      )}
                      <p>
                        Original deadlines only. Fixed replays the old plan.
                        Adaptive reschedules from {clock(cut)}. Both keep
                        elapsed work.
                      </p>
                      <Metrics a={d.shock[0]} b={d.shock[1]} />
                      {tasks(d.shock[1])}
                    </>
                  )}
                </>,
              )}
              {panel(
                "Blackout rehearsal",
                <>
                  <p>
                    Replace manual windows with one simulated outage. Start time
                    in Karachi.
                  </p>
                  {d.stress?.length > 0 && (
                    <div className="box">
                      <h2>What if the last manual outage runs over?</h2>
                      <p>
                        On-time tasks if power returns late. Each case keeps
                        work done before the scheduled return. These are stress
                        tests, not probabilities.
                      </p>
                      <div className="flex flex-wrap gap-4">
                        {d.stress.map((r) => (
                          <div key={r.minutes}>
                            <small>+{r.minutes} min</small>
                            <strong>
                              {r.completed}/{total} tasks
                            </strong>
                            <small>{num(r.used)} Wh backup</small>
                          </div>
                        ))}
                      </div>
                      <p>
                        Worst tested result ·{" "}
                        {Math.min(...d.stress.map((r) => r.completed))}/{total}{" "}
                        on time
                      </p>
                    </div>
                  )}
                  <h3>Separate duration scenarios</h3>
                  <div className="stats three">
                    {d.lab.map((r) => (
                      <div className="box" key={r.Hours}>
                        <h2>{r.Hours} hours</h2>
                        <em className={r["Unmet tasks"] ? "warn" : ""}>
                          {r["Unmet tasks"]} unmet tasks
                        </em>
                        {Object.entries(r)
                          .slice(2)
                          .map(([k, v]) => (
                            <div className="row" key={k}>
                              <small>{k}</small>
                              <strong>
                                {typeof v === "boolean"
                                  ? v
                                    ? "Yes"
                                    : "No"
                                  : num(v)}
                              </strong>
                            </div>
                          ))}
                      </div>
                    ))}
                  </div>
                  <small>
                    Sizing assumes all preferred loads within deadlines. Extra
                    capacity cannot resolve inverter or grid-only conflicts.
                  </small>
                </>,
                <Time v={start} set={S} label="Blackout rehearsal start"/>,
              )}
            </>
          )}
          {page === 4 && (
            <>
              {browserRuntime && d.has_history && !d.forecastLoaded && <section aria-live="polite">
                <h2>{err ? "Forecast unavailable" : "Preparing the demand forecast…"}</h2>
                <small>The planner is ready. Forecasting uses additional Python packages downloaded on demand; the same models and validation rules will be used.</small>
                {err && <button className="primary" onClick={()=>reload(r=>r+1)}>Retry forecast</button>}
              </section>}
              <section>
                <div className="row">
                  <h2>Karachi · Real household benchmark</h2>
                  <a
                    href={karachi.source}
                    className="underline"
                    target="_blank"
                    rel="noreferrer"
                  >
                    LUMS REWD-P ↗
                  </a>
                </div>
                <p>
                  November 2023 · {karachi.homes} homes · {karachi.days}{" "}
                  forecast days · {karachi.hours.toLocaleString()} hourly
                  predictions
                </p>
                <strong>
                  {(
                    (1 -
                      karachi.scores.PowerPilot.MAE /
                        karachi.scores["Seasonal naive"].MAE) *
                    100
                  ).toFixed(1)}
                  % lower mean absolute error than repeating yesterday.
                </strong>
                <p>
                  Historical research data, separate from your plan. This
                  compares demand forecasts only. It does not measure battery
                  runtime or bill savings.
                </p>
                <details>
                  <summary>Compare models and check data quality</summary>
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Forecast</th>
                          <th>MAE (kWh)</th>
                          <th>RMSE (kWh)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(karachi.scores)
                          .sort((a, b) => a[1].MAE - b[1].MAE)
                          .map(([model, s]) => (
                            <tr key={model}>
                              <td>{model}</td>
                              <td>{s.MAE.toFixed(4)}</td>
                              <td>{s.RMSE.toFixed(4)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  <small>
                    Each home started with 14 complete days. We forecast the
                    next 24 hours seven times, updating history after each day.
                    PowerPilot chose a model using only prior readings. Chronos
                    alone had the lowest overall error. Four of ten homes lacked
                    a complete 21-day block in the sample. No missing minutes
                    were filled.
                  </small>
                </details>
              </section>
              {panel(
                "Consumption history",
                <>
                  {mode === "home" ? (
                    <>
                      <p>
                        Replace local history with a timestamp,kwh CSV
                        containing at least 48 consecutive hours.
                      </p>
                      <input
                        type="file"
                        aria-label="Upload hourly consumption CSV"
                        disabled={busy || reportBusy}
                        accept=".csv"
                        onChange={async (e) => {
                          const file = e.target.files[0];
                          e.target.value = "";
                          if (!file) return;
                          if (file.size > 5000000)
                            return error("Choose a CSV under 5 MB.");
                          if (
                            !d.has_history ||
                            confirm("Replace existing history with this CSV?")
                          )
                            send({ action: "csv", csv: await file.text() });
                        }}
                      />
                    </>
                  ) : (
                    <p>
                      Synthetic demo data. Switch to My home to import your
                      hourly CSV.
                    </p>
                  )}
                </>,
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => E({ table: "household", row: h })}
                >
                  Edit tariff <Pencil />
                </button>,
              )}
              {y?.bolt && (
                <section>
                  <div className="row">
                    <h2>Chronos-Bolt Tiny</h2>
                    <em>{y.bolt.status}</em>
                  </div>
                  <small>
                    {y.model} ·{" "}
                    {y.metrics[y.model].validation_MAE == null
                      ? "Fixed baseline for short history"
                      : "Selected on the penultimate day. Final day reserved for testing."}
                    All candidates use the same final 24 hours.
                  </small>
                  {y.bolt.median ? (
                    <details>
                      <summary>Hourly Chronos forecast · kWh</summary>
                      <small>
                        Model quantiles, not guaranteed bounds. The selected
                        model drives your budget.
                      </small>
                      <table>
                        <thead>
                          <tr>
                            <th>Karachi time</th>
                            <th>P10</th>
                            <th>Median</th>
                            <th>P90</th>
                          </tr>
                        </thead>
                        <tbody>
                          {y.labels.map((v, i) => (
                            <tr key={v}>
                              <td>{v}</td>
                              {["low", "median", "high"].map((k) => (
                                <td key={k}>{y.bolt[k][i].toFixed(3)}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </details>
                  ) : (
                    <p>
                      Chronos unavailable ({y.bolt.reason}). Install optional
                      dependencies and run setup_model.py.
                    </p>
                  )}
                </section>
              )}
              {y && <Forecast y={y} h={h} panel={panel} />}
            </>
          )}
          {page === 5 && (
            <Chat
              key={[mode, day, rev].join("-")}
              {...{ request, url, day, cut, hours, d, device, spans }}
            />
          )}
          {page === 6 && (
            <EnergyLab
              key={[mode, day, rev].join("-")}
              {...{ d, exportReport, reportBusy }}
              reportAvailable={currentPlan&&!busy&&!reportBusy}
            />
          )}
          {page === 7 &&
            (mode === "home" ? (
              <Field
                {...{ d, request, clock, send }}
                refresh={() => reload((v) => v + 1)}
              />
            ) : (
              <section>
                <h2>Connect your home</h2>
                <p>
                  Import KE cycle times, read a compatible battery monitor and
                  compare predictions with actual observations. Field records
                  are separate from the demo.
                </p>
                <button
                  className="primary"
                  onClick={() => {
                    if (session.user && !session.verified) {error("Verify your email using the account menu to open My Home.");return;}
                    set(null);
                    modeSet("home");
                    toggle(false);
                  }}
                >
                  Switch to My home
                </button>
              </section>
            ))}
          <footer>
            {browserRuntime && <p>Python and SQLite run in this browser. {session.user && session.verified ? "My Home is saved privately to your verified Firebase account. Demo remains on this device." : "Guest My Home and Demo are saved separately on this device. Sign in for private cloud sync."} Restore demo resets only the demo. Clearing site data removes local data. The offline advisor is available.</p>}
            {publicSession && <p>Public hackathon demo · Temporary isolated workspace. Use fictional household details only; data resets when this page is refreshed or the server restarts.</p>}
            Karachi time · Manual estimates only · No live utility data,
            recharging or hardware control. Do not rely on these estimates for
            medical equipment.
          </footer>
        </motion.article>
      </main>
      {edit && (
        <div className="veil center">
          <section ref={editDialog} tabIndex={-1} className="modal" role="dialog" aria-modal="true" aria-labelledby="edit-title">
            <div className="row">
              <h2 id="edit-title">
                {!edit.row.id && !edit.row.household_id ? "Add" : "Edit"}{" "}
                {edit.table}
              </h2>
              <button aria-label="Close edit form" disabled={busy}
                onClick={() => {
                  E(null);
                  error("");
                }}
              >
                <X />
              </button>
            </div>
            <form onSubmit={form}>
              {edit.table === "battery" && (
                <small>
                  Use manufacturer or measured parameters. Defaults disable sag,
                  cold and rate losses. Peak and running limits are checked
                  separately. This is a planning estimate only.
                </small>
              )}
              {Object.keys(keys[edit.table]).map((k) => {
                let v = edit.row[k];
                return (
                  <label key={k}>
                    {labels[k] || k.replaceAll("_", " ")}
                    {["start", "end", "earliest", "deadline"].includes(k) ? (
                      <select name={k} defaultValue={v % 96}>
                        {times}
                      </select>
                    ) : k === "appliance_id" ? (
                      <select
                        name={k}
                        defaultValue={v}
                        onChange={(e) =>
                          (e.target.form.elements.priority.value =
                            appliance.find(
                              (a) => a.id === +e.target.value,
                            ).priority)
                        }
                      >
                        {appliance.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    ) : ["interruptible", "backup_eligible"].includes(k) ? (
                      <select name={k} defaultValue={v}>
                        <option value={1}>Yes</option>
                        <option value={0}>No</option>
                      </select>
                    ) : (
                      <input
                        name={k}
                        defaultValue={v}
                        required
                        type={typeof v === "number" ? "number" : "text"}
                        min={k === "temperature_c" ? -60 : 0}
                        step={k.includes("min") && k !== "min_soc" ? 15 : "any"}
                      />
                    )}
                  </label>
                );
              })}
              {["need", "outage"].includes(edit.table) && (
                <small>
                  End at or before start means next day. Priorities 4 and 5 are
                  essential.
                </small>
              )}
              {err && <p role="alert">{err}</p>}
              <button className="primary" disabled={busy}>
                Save changes
              </button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
function Forecast({ y, h, panel }) {
  let sum = y.values.reduce((a, b) => a + b, 0),
    cost = sum * h.tariff,
    peak = Math.max(...y.values);
  return (
    <>
      {panel(
        "Next 24 hours",
        <>
          <p>
            {y.source} · {y.model} · Green forecast vs previous day in grey
            (kWh)
          </p>
          <Chart
            rows={y.values.map((Forecast, i) => ({
              time: y.labels[i],
              Forecast,
              Previous: y.previous[i],
            }))}
            second="Previous"
            unit="kWh"
          />
          <h2>
            {num(sum)} kWh · PKR {num(cost)}
          </h2>
          <p>
            Energy only at PKR {h.tariff}/kWh · PKR{" "}
            {num(Math.abs(cost - h.budget))}{" "}
            {cost > h.budget ? "over" : "under"} budget
          </p>
          <em className="warn">
            Peak {y.labels[y.values.indexOf(peak)]} · {num(peak)} kWh
          </em>
        </>,
      )}
      {panel(
        "Forecast accuracy · kWh",
        <>
          {Object.entries(y.metrics).map(([k, v]) => (
            <p key={k}>
              <strong>
                {k}
                {k === y.model ? " · Selected" : ""}
              </strong>
              <small>
                Validation MAE {v.validation_MAE?.toFixed(4) ?? "N/A"} · Final
                test MAE {v.MAE.toFixed(4)} · Final test RMSE{" "}
                {v.RMSE.toFixed(4)}
              </small>
            </p>
          ))}
          <small>
            At 72+ hours we select by validation MAE, then evaluate on the next
            24 hours. The three-day mean needs 120 hours and ridge regression
            needs 216 hours. One test day cannot establish field accuracy.
            Statistical demand forecasts do not predict outages.
          </small>
        </>,
      )}
    </>
  );
}
function AccountRoot() {
  const [session,setSession] = useState(accountAuth ? null : {user:null,verified:false});
  const read = user => setSession({user,verified:!!user?.emailVerified});
  useEffect(() => {
    if (!accountAuth) return;
    return watchAccount(read);
  }, []);
  if (!session) return <LoadingPanel message="Checking your account session…" retry={()=>location.reload()}/>;
  return <App key={(session.user?.uid ?? "guest") + "-" + session.verified} session={session} refreshAccount={()=>read(accountAuth?.currentUser ?? null)} />;
}
createRoot(document.getElementById("root")).render(<AccountRoot />);
import "./recovery.css";
