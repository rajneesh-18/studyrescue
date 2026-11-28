import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
const sharedDir = path.join(root, "shared");
const POLICY = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".ics": "text/calendar"
};

/**
 * Resolve a URL path to a file inside public/ or shared/. Rejects traversal.
 * @param {string} urlPath
 * @returns {string|null}
 */
export function resolveStatic(urlPath) {
  let decoded = urlPath;
  try { decoded = decodeURIComponent(urlPath); } catch (err) { return null; }
  if (decoded.includes("\0") || decoded.split("/").includes("..")) return null;
  const underShared = decoded === "/shared" || decoded.startsWith("/shared/");
  const base = underShared ? sharedDir : publicDir;
  const rel = underShared ? decoded.slice("/shared".length) : decoded;
  const file = path.resolve(base, "." + (rel === "/" ? "/index.html" : rel));
  if (file !== base && !file.startsWith(base + path.sep)) return null;
  return file;
}

function securityHeaders(extra) {
  return Object.assign({
    "Content-Security-Policy": POLICY,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "microphone=(self)",
    "X-Frame-Options": "DENY"
  }, extra || {});
}

/**
 * Static server for public/ and /shared/. Phase 2 adds the API on this process.
 * @returns {import("node:http").Server}
 */
export function createServer() {
  return http.createServer(function (req, res) {
    const urlPath = new URL(req.url || "/", "http://localhost").pathname;
    const file = resolveStatic(urlPath);
    if (!file) {
      res.writeHead(400, securityHeaders({ "Content-Type": "text/plain; charset=utf-8" }));
      res.end("Bad path");
      return;
    }
    fs.stat(file, function (err, stat) {
      const target = !err && stat.isFile() ? file : path.join(publicDir, "index.html");
      if (!fs.existsSync(target)) {
        res.writeHead(404, securityHeaders({ "Content-Type": "text/plain; charset=utf-8" }));
        res.end("Not found");
        return;
      }
      const type = TYPES[path.extname(target)] || "application/octet-stream";
      const headers = securityHeaders({ "Content-Type": type, "Cache-Control": "no-cache" });
      if (target.endsWith("sw.js")) headers["Service-Worker-Allowed"] = "/";
      res.writeHead(200, headers);
      fs.createReadStream(target).pipe(res);
    });
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || "0.0.0.0";
  createServer().listen(port, host, function () {
    process.stdout.write("StudyRescue on http://localhost:" + port + "\n");
  });
}
