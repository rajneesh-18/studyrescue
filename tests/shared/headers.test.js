
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));

function policies(file) {
  const text = fs.readFileSync(path.join(__dirname, "../..", file), "utf8");
  return [...text.matchAll(/"(default-src[^"]+)"/g)].map((match) => match[1]);
}

test("nginx, the page, and Vercel use the same Content-Security-Policy", () => {
  const nginx = policies("nginx.conf");
  const page = policies("public/index.html");
  const vercel = policies("vercel.json");
  assert.ok(nginx.length > 0);
  assert.ok(page.length > 0);
  assert.ok(vercel.length > 0);
  const unique = new Set(nginx.concat(page, vercel));
  assert.equal(unique.size, 1);
  const policy = nginx[0];
  assert.match(policy, /worker-src 'self'/);
  assert.match(policy, /manifest-src 'self'/);
  assert.equal(nginx[0], page[0]);
});
