import React, {useEffect, useMemo, useRef, useState} from "react";
import {Bell, CalendarDays, X} from "lucide-react";
import {scheduleAlerts, dueAlerts, eventTitle, eventText, karachiTime, calendarFile, LEAD_MS} from "./alerts.js";

export default function PowerAlerts({day, down, mode, ready}) {
  const events = useMemo(() => ready ? scheduleAlerts(day, down) : [], [day, down, ready]);
  const [active, setActive] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const popup = useRef(null);
  const toggleButton=useRef(null);
  useEffect(() => {
    if (!expanded) return;
    const dismiss = e => {if (!popup.current?.contains(e.target)) setExpanded(false);};
    const escape = e => {if (e.key === "Escape") {setExpanded(false);toggleButton.current?.focus();}};
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {document.removeEventListener("pointerdown", dismiss); document.removeEventListener("keydown", escape);};
  }, [expanded]);
  const [notice, setNotice] = useState("");
  const [test, setTest] = useState("");
  const [now, setNow] = useState(Date.now());
  const seen = useRef(new Set());
  const [permission, setPermission] = useState(() => typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  // An explicit opt-in applies to the selected plan, not another workspace or date.
  useEffect(() => {setActive(false); setNotice(""); setTest(""); seen.current.clear();}, [mode, day]);
  function notify(title, body) {
    setNotice(title + " · " + body);
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try { new Notification(title, {body, tag: "powerpilot-schedule"}); return true; } catch {}
    }
    return false;
  }
  async function enable() {
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      try { setPermission(await Notification.requestPermission()); } catch { setPermission("unsupported"); }
    }
    setActive(true);
  }
  useEffect(() => {
    function tick() {
      const time = Date.now();
      setNow(time);
      if (!active || !ready) return;
      for (const event of dueAlerts(events, time, seen.current)) {
        seen.current.add(event.id);
        const mins = Math.max(1, Math.ceil((event.at - time)/60000));
        notify((mode === "demo" ? "Demo: " : "") + eventTitle(event) + " in " + mins + " min", karachiTime(event.at) + ". " + eventText(event));
      }
    }
    tick();
    const timer = setInterval(tick, 1000);
    window.addEventListener("focus", tick);
    return () => {clearInterval(timer); window.removeEventListener("focus", tick);};
  }, [active, events, mode, ready]);
  const upcoming = events.filter(e => e.at > now);
  const nearest = upcoming[0];
  function exportCalendar() {
    const blob = new Blob([calendarFile(upcoming, mode === "demo")], {type:"text/calendar;charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href=url; a.download="PowerPilot-"+mode+"-"+day+"-alerts.ics";
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <div className="power-alerts" ref={popup}>
    <button ref={toggleButton} className="power-alert-toggle" aria-label="Power alerts" title="15-minute power alerts" aria-expanded={expanded} aria-controls="power-alert-panel" onClick={() => setExpanded(v => !v)}><Bell aria-hidden="true"/>{active && <span className="power-alert-dot" aria-label="Reminders enabled"/>}</button>
    {notice && <section role="status" className="power-alert-toast">
      <div className="row"><b><Bell size={16}/> {notice}</b><button aria-label="Dismiss alert" onClick={() => setNotice("")}><X size={16}/></button></div>
    </section>}
    {expanded && <section id="power-alert-panel" className="power-alert-panel" aria-label="Scheduled power alerts">
      <div className="row"><h2><Bell size={19} className="inline mr-2"/>15-minute power alerts</h2><small>{active ? "● Monitoring this plan" : "Alerts off"}</small></div>
      <p>Get advance reminders for both scheduled load-shedding and expected power restoration. Times are based on your manual or imported schedule, not live grid status.</p>
      {mode === "demo" && <small>Demo schedule only. Switch to My home for your own reminders.</small>}
      {nearest ? <div className="box my-3">
        <b>Next: {eventTitle(nearest)} · {karachiTime(nearest.at)}</b>
        <small className="block">Reminder: {karachiTime(nearest.at - LEAD_MS)}{nearest.at - LEAD_MS <= now ? " (within alert window)" : ""}</small>
        {upcoming.slice(1, 6).map(e => <small className="block" key={e.id}>{eventTitle(e)}: {karachiTime(e.at)} · reminder {karachiTime(e.at - LEAD_MS)}</small>)}
      </div> : <p>No future schedule entries for this planning day.</p>}
      <div className="flex flex-wrap gap-2 my-3">
        <button className="primary" disabled={!active && (!ready || !upcoming.length)} onClick={() => active ? setActive(false) : enable()}>{active ? "Disable reminders" : "Enable reminders"}</button>
        <button onClick={() => {const delivered=notify("PowerPilot demo alert", "Scheduled power outage in 15 minutes (test only)."); setTest(delivered ? "Test notification requested." : "Test shown in the app. Enable browser notifications for desktop alerts.");}}>Test alert</button>
        <button disabled={!upcoming.length} onClick={exportCalendar}><CalendarDays size={16} className="inline mr-1"/>Export calendar reminders</button>
      </div>
      {test && <small role="status" className="block">{test}</small>}
      <small className="block">Browser alerts require this app to stay open and notifications to be allowed ({permission}). They may be delayed while a device is asleep. Import the calendar file into your preferred calendar and confirm each event has a 15-minute reminder; configure email or phone notifications there for reminders when the app is closed. Calendar events are a snapshot; update them if the schedule changes. PowerPilot does not send SMS or email directly.</small>
    </section>}
  </div>;
}
