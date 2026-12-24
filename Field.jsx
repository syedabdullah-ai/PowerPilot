import React, { useRef, useState, useEffect } from "react";
import { parseWindows, serialParser } from "./field.js";
export function incoming() {
  if (!location.hash.startsWith("#ke=")) return "";
  try {
    return decodeURIComponent(location.hash.slice(4, 4096));
  } catch {
    return "";
  }
}
function Monitor({ apply }) {
  const [state, status] = useState("Disconnected"),
    [sample, show] = useState(null),
    [now, time] = useState(Date.now()),
    ref = useRef(null);
  function stop() {
    const session = ref.current;
    if (session) {
      session.cancelled = true;
      session.reader?.cancel().catch(() => {});
    }
    ref.current = null;
    status("Disconnected");
    show(null);
  }
  useEffect(() => {
    const timer = setInterval(() => time(Date.now()), 1000);
    return () => {
      clearInterval(timer);
      stop();
    };
  }, []);
  async function connect() {
    const session = {};
    ref.current = session;
    status("Choose your VE.Direct monitor");
    let port;
    try {
      port = await navigator.serial.requestPort();
      if (session.cancelled) return;
      await port.open({
        baudRate: 19200,
        dataBits: 8,
        stopBits: 1,
        parity: "none",
        flowControl: "none",
      });
      if (session.cancelled) return;
      const parse = serialParser();
      session.reader = port.readable.getReader();
      status("Waiting for a valid V and SOC frame");
      while (!session.cancelled) {
        const { done, value } = await session.reader.read();
        if (done || session.cancelled) break;
        for (const v of parse(value)) {
          show({ ...v, at: Date.now() });
          status("Receiving · VE.Direct");
        }
      }
      if (!session.cancelled) status("Device disconnected");
    } catch (e) {
      if (!session.cancelled) status("Connection unavailable · " + e.name);
    } finally {
      session.reader?.releaseLock();
      if (port) await port.close().catch(() => {});
      if (ref.current === session) {
        ref.current = null;
        show(null);
      }
    }
  }
  const stale = sample && now - sample.at > 5000;
  return (
    <section>
      <h2>Battery monitor</h2>
      <p>
        Read-only Victron VE.Direct TEXT over USB. A monitor reporting voltage
        and state of charge is required. No control commands are sent.
      </p>
      {navigator.serial ? (
        <button
          className="primary"
          onClick={() => (ref.current ? stop() : connect())}
        >
          {ref.current ? "Disconnect" : "Connect monitor"}
        </button>
      ) : (
        <small>
          Web Serial is unavailable here. Use Chrome or Edge on localhost.
        </small>
      )}
      <p>{stale ? "Stale reading · application blocked" : state}</p>
      {sample && (
        <div className="box">
          <b>
            {sample.voltage.toFixed(2)} V · {(sample.soc * 100).toFixed(1)}%
            charged · {sample.amps ?? "—"} A · {sample.temperature ?? "—"} °C
          </b>
          <p>
            Only charge and available temperature will be saved. Measured
            terminal voltage does not replace nominal voltage.
          </p>
          <button
            disabled={stale}
            onClick={() => {
              if (Date.now() - sample.at <= 5000 && ref.current) apply(sample);
            }}
          >
            Use reading in plan
          </button>
        </div>
      )}
    </section>
  );
}
export default function Field({ d, request, clock, send, refresh }) {
  const [input, set] = useState(incoming),
    [error, fail] = useState(""),
    [pending, busy] = useState(false),
    [notice, info] = useState("");
  let windows = [],
    problem = "";
  try {
    windows = parseWindows(input);
  } catch (e) {
    problem = e.message;
  }
  async function post(path, body) {
    busy(true);
    fail("");
    info("");
    try {
      await request("/api/home/" + path, body);
      if (path === "schedule") {
        set("");
        if (location.hash.startsWith("#ke="))
          history.replaceState(null, "", location.pathname);
        info("Imported cycle times. Manual outages were kept.");
      } else info("Field record saved locally.");
      refresh();
    } catch (e) {
      fail(e.message);
    } finally {
      busy(false);
    }
  }
  const trials = d.trials || [],
    completed = trials.filter((t) => t.actual != null);
  const b = d.battery[0];
  return (
    <>
      <section>
        <h2>K-Electric schedule import</h2>
        <p>
          Look up your household on the{" "}
          <a
            className="underline"
            href="https://ke.com.pk/load-shed-schedule/"
            target="_blank"
            rel="noreferrer"
          >
            official KE site
          </a>
          . Enter your KE account number there. Copy only the Time entries from
          the Load-Shed Schedule table below the lookup. Paste one range per
          line here. Check the preview before applying.
        </p>
        <textarea
          aria-label="Cycle times"
          rows="3"
          className="w-full p-3 border rounded-lg"
          value={input}
          onChange={(e) => set(e.target.value)}
          placeholder={"18:00 - 20:30\n11:30 PM to 1:00 AM"}
        />
        <small>
          Preview rounds starts down and ends up to 15 minutes. These repeatable
          windows replace previous KE imports only. Verify the timings each day.
          No live feeder status.
        </small>
        {problem && <p role="alert">{problem}</p>}
        {windows.map(([a, b], i) => (
          <b className="block my-2" key={i}>
            {clock(a)} – {clock(b)}
          </b>
        ))}
        <button
          className="primary mt-3"
          disabled={pending || !windows.length || !!problem}
          onClick={() => post("schedule", { windows })}
        >
          Apply cycle times
        </button>
      </section>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <Monitor
        apply={(s) =>
          send({
            action: "save",
            table: "battery",
            values: {
              ...b,
              soc: s.soc,
              temperature_c: s.temperature ?? b.temperature_c,
            },
          })
        }
      />
      <section>
        <h2>Field validation</h2>
        <small>
          See Forecast &amp; Budget for the independent Karachi demand
          benchmark. Only your own observed battery sessions count below.
        </small>
        <p>
          Save a prediction before comparing it with an observed constant-load
          session. Use recorded time to the same reserve level. Exclude sessions
          with grid return, charging or changing loads.
        </p>
        <form
          className="ask"
          onSubmit={(e) => {
            e.preventDefault();
            post("trial", { watts: +e.target.watts.value });
          }}
        >
          <input
            aria-label="Observed load"
            required
            type="number"
            name="watts"
            min="0.1"
            step="any"
            placeholder="Constant watts"
          />
          <button className="primary" disabled={pending}>
            Save prediction
          </button>
        </form>
        {completed.length ? (
          <p>
            {completed.length} self-reported session(s) · Mean absolute error{" "}
            {(
              completed.reduce(
                (x, t) => x + Math.abs(t.actual - t.predicted),
                0,
              ) / completed.length
            ).toFixed(1)}{" "}
            minutes
          </p>
        ) : (
          <p>No measured sessions yet. Accuracy unavailable.</p>
        )}
        {trials.map((t) => {
          let settings = JSON.parse(t.settings);
          return (
            <div className="box my-3" key={t.id}>
              <strong>
                {t.created.slice(0, 16).replace("T", " ")} PKT · {t.watts} W ·
                Predicted {t.predicted.toFixed(1)} min
              </strong>
              <small>
                Start {(settings.soc * 100).toFixed(1)}% · Reserve{" "}
                {(settings.min_soc * 100).toFixed(1)}% ·{" "}
                {settings.temperature_c} °C
              </small>
              {t.actual ? (
                <p>
                  Observed {t.actual} min · Absolute error{" "}
                  {Math.abs(t.predicted - t.actual).toFixed(1)} min
                </p>
              ) : (
                <form
                  className="ask"
                  onSubmit={(e) => {
                    e.preventDefault();
                    post("trial", {
                      id: t.id,
                      actual: +e.target.minutes.value,
                    });
                  }}
                >
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="any"
                    name="minutes"
                    aria-label="Observed minutes"
                    placeholder="Observed minutes"
                  />
                  <button disabled={pending}>Record observation</button>
                </form>
              )}
            </div>
          );
        })}
      </section>
    </>
  );
}
