import React, { useState } from "react";
import { Send, Sparkles } from "lucide-react";
import Advice from "./Advice";
export default function Chat({
  request,
  url,
  day,
  cut,
  hours,
  d,
  device,
  spans,
}) {
  const publicSession = import.meta.env.VITE_PUBLIC_SESSION === "1";
  const browserRuntime = import.meta.env.VITE_BROWSER_RUNTIME === "1";
  const [urdu, lang] = useState(true),
    [online, connect] = useState(false),
    [list, set] = useState([]),
    [value, type] = useState(""),
    [busy, pending] = useState(false),
    [error, fail] = useState("");
  async function ask(question) {
    if (busy || !question.trim()) return;
    pending(true);
    fail("");
    try {
      const a = await request(url + "/chat", {
        question: question.trim(),
        previous: list.at(-1)?.topic || "",
        day,
        cut,
        hours,
        urdu,
        online,
      });
      set((history) => [...history.slice(-11), { ...a, question }]);
      type("");
    } catch (e) {
      fail(e.message);
    } finally {
      pending(false);
    }
  }
  return (
    <section>
      <div className="row">
        <h2>Ask PowerPilot</h2>
        <select
          disabled={busy}
          value={+urdu}
          onChange={(e) => {
            lang(!!+e.target.value);
            set([]);
          }}
        >
          <option value="1">Roman Urdu</option>
          <option value="0">English</option>
        </select>
      </div>
      <label>
        <input
          type="checkbox"
          checked={online}
          disabled={busy || publicSession || browserRuntime}
          onChange={(e) => connect(e.target.checked)}
        />{" "}
        Use Groq for question understanding
      </label>
      <small>
        {online
          ? "Only topic labels, prior topic, language, task counts and backup Wh go to Groq. Your question stays local. Provider quota may apply."
          : publicSession ? "Offline advisor · Questions are processed by the demo server. Do not enter private information." : "Offline mode · Your questions stay on this computer."}{" "}
        Calculations and final wording are local.
      </small>
      <div className="ask my-4">
        {(urdu
          ? [
              "Battery kitni bachegi?",
              "Bill kitna hoga?",
              "Kaun se kaam late honge?",
            ]
          : [
              "How much backup is left?",
              "Estimated bill?",
              "Which tasks are late?",
            ]
        ).map((q) => (
          <button
            key={q}
            className="preset"
            disabled={busy}
            onClick={() => ask(q)}
          >
            {q}
          </button>
        ))}
      </div>
      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault();
          ask(value);
        }}
      >
        <input
          aria-label="Question"
          maxLength={500}
          value={value}
          disabled={busy}
          onChange={(e) => type(e.target.value)}
          placeholder={
            urdu
              ? "Apne appliance ka naam ya sawal likhein"
              : "Ask about a device or your schedule"
          }
        />
        <button className="primary" disabled={busy || !value.trim()}>
          <Send />
          {busy ? "…" : "Send"}
        </button>
      </form>
      <div className="row">
        <button
          className="link"
          disabled={busy}
          onClick={() => ask(urdu ? "Mera plan samjhao" : "Explain my plan")}
        >
          <Sparkles /> Explain plan
        </button>
        <button disabled={busy} onClick={() => set([])}>
          Clear chat
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div aria-live="polite">
        {[...list].reverse().map((item, i) => (
          <div className="answer" key={list.length - i}>
            <b>{item.question}</b>
            <p>{item.message}</p>
            <small>{item.source}</small>
          </div>
        ))}
      </div>
      {list.length > 0 && (
        <Advice data={d} device={device} spans={spans} urdu={urdu} />
      )}
    </section>
  );
}
