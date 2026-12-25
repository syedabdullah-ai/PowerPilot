// All planner dates and quarter-hour slots refer to Karachi (UTC+05:00).
export const LEAD_MS = 15 * 60 * 1000;
export function scheduleAlerts(day, down) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || "")) return [];
  const midnight = Date.parse(day + "T00:00:00+05:00");
  if (!Number.isFinite(midnight)) return [];
  const slots = [...new Set(down.filter(Number.isInteger))].sort((a,b) => a-b);
  const present = new Set(slots);
  const events = [];
  for (const slot of slots) {
    if (!present.has(slot - 1)) events.push({kind:"outage", at:midnight + slot * LEAD_MS});
    if (!present.has(slot + 1)) events.push({kind:"return", at:midnight + (slot + 1) * LEAD_MS});
  }
  return events.map(event => ({...event, id: event.kind + "-" + event.at}));
}
export function dueAlerts(events, now, seen = new Set()) {
  return events.filter(event => !seen.has(event.id) && now >= event.at - LEAD_MS && now < event.at);
}
export const eventTitle = event => event.kind === "outage" ? "Scheduled power outage" : "Scheduled power return";
export const eventText = event => event.kind === "outage"
  ? "Prepare backup power and finish essential tasks."
  : "Review your plan before restarting appliances.";
export function karachiTime(at) {
  return new Intl.DateTimeFormat("en-GB", {timeZone:"Asia/Karachi", day:"numeric", month:"short", hour:"2-digit", minute:"2-digit", hourCycle:"h23"}).format(at) + " PKT";
}
const stamp = at => new Date(at).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/, "Z");
export function calendarFile(events, demo = false, now = Date.now()) {
  const lines = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//PowerPilot AI//Scheduled Alerts//EN","CALSCALE:GREGORIAN"];
  for (const e of events) {
    const title = (demo ? "Demo: " : "") + eventTitle(e);
    lines.push("BEGIN:VEVENT","UID:powerpilot-"+(demo?"demo-":"home-")+e.id+"@powerpilot",
      "DTSTAMP:"+stamp(now),"DTSTART:"+stamp(e.at),"DTEND:"+stamp(e.at + 60_000),
      "SUMMARY:"+title,"DESCRIPTION:Manual schedule. Actual grid status is unverified.",
      "BEGIN:VALARM","ACTION:DISPLAY","TRIGGER:-PT15M","DESCRIPTION:"+title,"END:VALARM","END:VEVENT");
  }
  return lines.concat("END:VCALENDAR","").join("\r\n");
}
