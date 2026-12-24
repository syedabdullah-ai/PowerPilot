// Pure parsing functions for browser inputs. No uploads.
export function parseWindows(text) {
  const slots = (time, end) => {
    const m = time.trim().match(/^(\d{1,2})[:.](\d{2})\s*([ap]m)?$/i);
    if (!m) throw Error("Use times like 18:00 or 6:00 PM.");
    let h = +m[1],
      min = +m[2];
    if (
      min >= 60 ||
      (m[3] ? h < 1 || h > 12 : h > 23 && !(end && h === 24 && !min))
    )
      throw Error("Invalid clock time.");
    if (m[3]) h = (h % 12) + (m[3].toLowerCase() === "pm" ? 12 : 0);
    return 60 * h + min;
  };
  if (!text.trim()) return [];
  return text
    .trim()
    .split(/[\n,;]+/)
    .filter((t) => t.trim())
    .map((line) => {
      const parts = line
        .replace(/([ap])\.m\./gi, "$1m")
        .split(/\s*(?:-|–|—|to)\s*/i);
      if (parts.length !== 2)
        throw Error("Enter only time ranges, one per line.");
      const start = slots(parts[0], false);
      let end = slots(parts[1], true);
      if (start === end) throw Error("Start and end must differ.");
      if (end < start) end += 1440;
      const a = Math.floor(start / 15),
        b = Math.ceil(end / 15);
      if (b - a > 96) throw Error("Window exceeds one day after rounding.");
      return [a, b];
    });
}

// Victron VE.Direct text frames have a one-byte binary checksum.
export function serialParser() {
  let buffer = "";
  return (bytes) => {
    for (const byte of bytes) buffer += String.fromCharCode(byte);
    if (buffer.length > 65536) buffer = buffer.slice(-8192);
    const mark = "\r\nChecksum\t";
    const samples = [];
    for (;;) {
      const pos = buffer.indexOf(mark);
      if (pos < 0 || buffer.length <= pos + mark.length) break;
      const raw = buffer.slice(0, pos + mark.length + 1);
      buffer = buffer.slice(raw.length);
      if (
        !raw.startsWith("\r\n") ||
        Array.from(raw).reduce((n, x) => n + x.charCodeAt(0), 0) % 256
      )
        continue;
      const fields = Object.fromEntries(
        raw
          .slice(2, pos)
          .split("\r\n")
          .map((row) => row.split("\t")),
      );
      const voltage = Number(fields.V) / 1000,
        soc = Number(fields.SOC) / 100;
      if (!(voltage > 0 && voltage <= 1000 && soc >= 0 && soc <= 10)) continue;
      const temp = Number(fields.T),
        amps = Number(fields.I) / 1000;
      samples.push({
        voltage,
        soc: soc / 10,
        temperature:
          Number.isFinite(temp) && temp >= -60 && temp <= 90 ? temp : null,
        amps: Number.isFinite(amps) ? amps : null,
      });
    }
    return samples;
  };
}
export function estimate(b, w, peak = w) {
  if (!w) return { factor: 1, volts: b.voltage };
  const volts = (load) => {
    const disc =
      b.voltage ** 2 -
      (((4 * load) / b.efficiency) * (b.resistance_mohm || 0)) / 1000;
    return disc < 0 ? 0 : (b.voltage + Math.sqrt(disc)) / 2;
  };
  const v = volts(w),
    low = volts(peak);
  if (!low || low < (b.cutoff_v || 0))
    return { problem: "Voltage sag or cutoff", volts: low, factor: 1 };
  const ratio = b.ah
    ? (w * (b.rated_hours || 20)) / (v * b.efficiency * b.ah)
    : 1;
  return {
    factor: (b.voltage / v) * Math.max(1, ratio) ** ((b.peukert || 1) - 1),
    volts: v,
    low,
  };
}
