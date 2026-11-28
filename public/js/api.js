/**
 * Fetch JSON. Times out after 8 seconds. Does not throw on a network failure.
 * @param {string} url
 * @param {RequestInit} [options]
 * @returns {Promise<{ok: boolean, status: number, data: object|null, offline: boolean}>}
 */
export async function getJson(url, options) {
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, 8000);
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  try {
    const response = await fetch(url, Object.assign({}, options || {}, { signal: ctrl.signal }));
    let data = null;
    try { data = await response.json(); } catch (err) { data = null; }
    return { ok: response.ok, status: response.status, data: data, offline: offline };
  } catch (err) {
    return { ok: false, status: 0, data: null, offline: offline || err.name === "AbortError" };
  } finally {
    clearTimeout(timer);
  }
}
