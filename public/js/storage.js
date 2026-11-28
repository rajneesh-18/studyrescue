import { runtime } from "./runtime.js";

const KEY = "studyrescue.v1";
let warned = false;

function bucket() {
  try { return typeof localStorage === "undefined" ? null : localStorage; }
  catch (err) { return null; }
}

/**
 * Read and migrate the saved plan. Corrupt data is cleared.
 * @returns {{state?: object, corrupt?: boolean}|null}
 */
export function loadState() {
  const store = bucket();
  if (!store) return null;
  try {
    const raw = store.getItem(KEY);
    if (!raw) return null;
    const clean = runtime.C.migrate(JSON.parse(raw));
    if (!clean) {
      store.removeItem(KEY);
      return { corrupt: true };
    }
    return { state: clean };
  } catch (err) {
    try { store.removeItem(KEY); } catch (ignore) { /* keep going */ }
    return { corrupt: true };
  }
}

function failSave() {
  if (warned) return false;
  warned = true;
  const note = document.getElementById("storage-note");
  if (note) {
    note.textContent = "This browser blocked saving. Your plan stays on this page until you close it. Use Download backup.";
    note.hidden = false;
  }
  return false;
}

/**
 * Write the plan. Shows a notice if the browser refuses.
 * @param {object} data
 * @returns {boolean}
 */
export function saveState(data) {
  const store = bucket();
  if (!store) return failSave();
  try {
    store.setItem(KEY, JSON.stringify(data));
    return true;
  } catch (err) {
    return failSave();
  }
}

runtime.storage = { load: loadState, save: saveState };
