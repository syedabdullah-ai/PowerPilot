import {needsForecastPackages} from "./forecast-request.js";
import {base64ToBytes, workspaceFor, isWorkspaceMutation} from "./home-storage.js";
// The original Python algorithms run in an isolated Web Worker; no server or
// visitor data is sent to a remote backend. The pinned runtime supplies Python.
const sourceFiles = import.meta.glob(
  ["./server.py", "./browser_bridge.py", "./core/*.py", "./ai/*.py", "./db/*.py", "./db/schema.sql"],
  { query: "?raw", import: "default", eager: true },
);
const indexURL = "https://cdn.jsdelivr.net/pyodide/v0.29.0/full/";
let engine;
let forecastPackages;
let queue = Promise.resolve();
async function startEngine() {
  const {loadPyodide} = await import(/* @vite-ignore */ indexURL + "pyodide.mjs");
  const py = await loadPyodide({indexURL});
  await py.loadPackage(["fastapi", "sqlite3", "tzdata"]);
  py.FS.mkdirTree("/powerpilot/data");
  for (const [path, content] of Object.entries(sourceFiles)) {
    const file = "/powerpilot/" + path.slice(2);
    py.FS.mkdirTree(file.slice(0, file.lastIndexOf("/")));
    py.FS.writeFile(file, content);
  }
  await py.runPythonAsync("import sys; sys.path.insert(0, '/powerpilot'); from browser_bridge import dispatch");
  return py;
}
self.onmessage = ({data}) => {
  queue = queue.then(async () => {
    try {
      engine ||= startEngine();
      let py;
      try { py = await engine; }
      catch (error) {
        engine = null;
        self.postMessage({id:data.id,fatal:true,error:"Could not load the Python engine. Check your connection and retry."});
        return;
      }
      if (needsForecastPackages(data.url,data.body)) {
        try {
          forecastPackages ||= py.loadPackage(["pandas"]);
          await forecastPackages;
        } catch(error) {
          forecastPackages=null;
          self.postMessage({id:data.id,fatal:true,error:"Could not download forecasting dependencies. Check your connection and retry."});
          return;
        }
      }
      const workspace = workspaceFor(data.url);
      const databasePath = workspace ? "/powerpilot/data/" + workspace + ".db" : null;
      // Restore the latest committed snapshot for every workspace request. If an
      // earlier save failed, this also rolls back the unsaved in-memory edit.
      if (workspace) {
        if (data.snapshot != null) {
          const bytes = base64ToBytes(data.snapshot);
          py.FS.writeFile(databasePath, bytes);
        } else if (py.FS.analyzePath(databasePath).exists) {
          py.FS.unlink(databasePath);
        }
      }
      const run = py.globals.get("dispatch");
      try {
        const result = JSON.parse(run(JSON.stringify({url: data.url, body: data.body ?? null})));
        if (isWorkspaceMutation(data.url, data.body)) {
          // dispatch closes every SQLite connection before returning, so the
          // file contains the committed transaction and no open journal.
          const bytes = py.FS.readFile(databasePath);
          self.postMessage({id: data.id, result, snapshot: bytes}, [bytes.buffer]);
        } else self.postMessage({id: data.id, result});
      } finally { run.destroy(); }
    } catch (error) {
      self.postMessage({id: data.id, error: String(error.message || error)});
    }
  });
};
