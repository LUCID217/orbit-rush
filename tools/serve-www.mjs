// Shared by the browser tests: serves www/ on a free local port and gives the game's address.
// Tests that save and reload must use this, never file://: headless Chromium sometimes comes back from a
// file:// reload with empty or stale localStorage (2026-12-22: 11 of 80 reloads of a blank page; http 0 of 80).
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const www = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "www");
const TYPES = { ".html": "text/html", ".webp": "image/webp", ".png": "image/png", ".json": "application/json", ".webmanifest": "application/manifest+json" };

export async function serveWww() {
  const server = http.createServer((req, res) => {
    const f = path.join(www, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!f.startsWith(www + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(req.method === "HEAD" ? undefined : fs.readFileSync(f));
  });
  await new Promise(done => server.listen(0, done));
  return { url: `http://localhost:${server.address().port}/index.html`, close: () => server.close() };
}
