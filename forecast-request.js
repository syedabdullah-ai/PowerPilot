// The first overview needs only the planner and SQLite. Download pandas (and
// its NumPy dependency) on demand for forecasts, CSV import, advisor or report.
export function needsForecastPackages(url, body) {
  const path=url.split("?")[0];
  if (/^\/api\/(demo|home)\/chat$/.test(path)) return true;
  if (/^\/api\/(demo|home)$/.test(path)) {
    if (body) return ["csv","advisor"].includes(body.action);
    return new URLSearchParams(url.split("?")[1]||"").get("include_forecast") !== "0";
  }
  return false;
}
