// The original Python algorithms run in an isolated Web Worker; no server or
// visitor data is sent to a remote backend. The pinned runtime supplies Python.
const sourceFiles = import.meta.glob(
  ["./server.py", "./browser_bridge.py", "./core/*.py", "./ai/*.py", "./db/*.py", "./db/schema.sql"],
  { query: "?raw", import: "default", eager: true },
);
const indexURL = "https://cdn.jsdelivr.net/pyodide/v0.29.0/full/";
let engine;
let queue = Promise.resolve();
async function startEngine() {
  const {loadPyodide} = await import(/* @vite-ignore */ indexURL + "pyodide.mjs");
  const py = await loadPyodide({indexURL});
  await py.loadPackage(["fastapi", "pandas", "sqlite3", "tzdata"]);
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
      const py = await engine;
      const run = py.globals.get("dispatch");
      try {
        const result = JSON.parse(run(JSON.stringify({url: data.url, body: data.body ?? null})));
        self.postMessage({id: data.id, result});
      } finally { run.destroy(); }
    } catch (error) {
      self.postMessage({id: data.id, error: String(error.message || error)});
      if (!engine) engine = null;
    }
  });
};
