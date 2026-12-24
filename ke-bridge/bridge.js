// Read only the Time cell from the rendered public schedule. No form or account fields.
const table = document.querySelector("#load-shed-cycle");
if (table) {
  const launch = document.createElement("button");
  launch.type = "button";
  launch.textContent = "Preview times in PowerPilot";
  launch.style.cssText =
    "background:#057764;color:white;padding:10px 14px;border:0;border-radius:8px";
  table.after(launch);
  launch.onclick = () => {
    const times = Array.from(
      document.querySelectorAll("#load-shed-cycle tbody tr"),
      (r) => r.cells[1]?.innerText?.trim(),
    ).filter(Boolean);
    if (
      !times.length ||
      times.length > 48 ||
      times.some(
        (t) =>
          t.length > 50 ||
          !/^([0-2]?\d[:.]\d\d\s*(?:[ap]\.?m\.?)?\s*)(?:-|–|—|to)\s*([0-2]?\d[:.]\d\d\s*(?:[ap]\.?m\.?)?)$/i.test(
            t,
          ),
      )
    ) {
      alert(
        "No recognized cycle times. Paste the visible time ranges manually in PowerPilot.",
      );
      return;
    }
    window.open(
      "http://127.0.0.1:8765/#ke=" + encodeURIComponent(times.join("\n")),
      "_blank",
      "noopener,noreferrer",
    );
  };
}
