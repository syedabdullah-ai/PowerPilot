// The browser deployment stores each workspace separately, never secrets.
// Keep the versioned snapshot on this origin; SQLite migrations run on restore.
export const HOME_KEY = "powerpilot.home.sqlite.v1";
export const DEMO_KEY = "powerpilot.demo.sqlite.v1";
export const MODE_KEY = "powerpilot.workspace.v1";
export const DAY_KEY = "powerpilot.planning-day.v1";

export function workspaceFor(url) {
  return /^\/api\/(home|demo)(?:\/|\?|$)/.exec(url)?.[1] ?? null;
}
export function isWorkspaceMutation(url, body) {
  const workspace = workspaceFor(url);
  return workspace != null && body != null &&
    (workspace === "home" && /^\/api\/home\/(?:schedule|trial)(?:\?|$)/.test(url) ||
     /^\/api\/(?:home|demo)(?:\?|$)/.test(url) &&
      ["save", "delete", "csv", "restore"].includes(body.action));
}
const keyFor = workspace => workspace === "home" ? HOME_KEY : DEMO_KEY;
export function bytesToBase64(bytes) {
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(raw);
}
export function base64ToBytes(snapshot) {
  const raw = atob(snapshot);
  if (!raw.startsWith("SQLite format 3\0") || raw.length < 512) throw new Error("Saved workspace data is not a valid SQLite snapshot.");
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
export function readSnapshot(storage, workspace) {
  try { return storage?.getItem(keyFor(workspace)) ?? null; }
  catch { return null; }
}
export function saveSnapshot(storage, workspace, previous, bytes) {
  if (!storage) throw new Error("Browser storage is unavailable. Workspace changes could not be saved.");
  try {
    if (storage.getItem(keyFor(workspace)) !== previous) throw new Error("conflict");
    storage.setItem(keyFor(workspace), bytesToBase64(bytes));
  } catch (error) {
    if (error.message === "conflict") throw new Error("This workspace changed in another tab. Refresh and try again.");
    throw new Error("Workspace data could not be saved. Allow site storage or free browser storage space, then try again.");
  }
}
export function readWorkspace(storage) {
  try { return storage?.getItem(MODE_KEY) === "home" ? "home" : "demo"; }
  catch { return "demo"; }
}
export function saveWorkspace(storage, mode) {
  try { storage?.setItem(MODE_KEY, mode); } catch {}
}
export function readDay(storage) {
  try {
    const day = storage?.getItem(DAY_KEY);
    return /^\d{4}-\d{2}-\d{2}$/.test(day || "") ? day : null;
  } catch { return null; }
}
export function saveDay(storage, day) {
  try { storage?.setItem(DAY_KEY, day); } catch {}
}
