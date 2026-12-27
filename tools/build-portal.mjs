// Orbit Rush portal package: one upload-ready zip for itch.io (HTML5) and CrazyGames (Basic Launch).
// Run from the repo root in Git Bash:   node tools/build-portal.mjs
// Writes dist-portal/orbit-rush-web.zip (git-ignored) plus the unzipped folder dist-portal/orbit-rush-web/.
// The source www/index.html is never changed: the portal copy is made from it, and every edit below must
// match exactly once (or the build stops), so a later change to the game can't slip through unnoticed.
// Portal copy = relative paths, index.html at the zip root, all the game's art (www/assets), ads off, no Add to
// Home Screen, no Google ad script address, no links to other sites (checked at the end). See _portals/README.md.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const OUT_DIR = path.join(root, "dist-portal");
export const NAME = "orbit-rush-web";
// Copied next to index.html (the page links the first; icon-192 is the 192 px favicon line).
const ICONS = ["icons/favicon-32.png", "icons/icon-192.png"];
// Every picture the game can load. The two catalog lists (.json) are build notes the game never reads.
function assetFiles(dir = "assets") {
  return fs.readdirSync(path.join(root, "www", dir), { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap(e => e.isDirectory() ? assetFiles(`${dir}/${e.name}`) : e.name.endsWith(".json") ? [] : [`${dir}/${e.name}`]);
}

// [what, pattern, replacement, expected count]
const EDITS = [
  ["drop the manifest link (portals run the game in their own frame)", /<link rel="manifest" href="\/manifest\.webmanifest">\r?\n/g, "", 1],
  ["drop the apple-touch-icon link", /<link rel="apple-touch-icon"[^>]*>\r?\n/g, "", 1],
  ["drop the Add to Home Screen tags", /<meta name="(?:apple-)?mobile-web-app-[^>]*>\r?\n/g, "", 4],
  ["icon links relative (a path starting with / breaks on itch.io and CrazyGames)", /href="\/icons\//g, 'href="icons/', 2],
  ["ads off: master switch (CrazyGames Basic Launch allows no ads; itch.io has none)", /\bADS_ENABLED: true,/g, "ADS_ENABLED: false,", 1],
  ["no Google ad script address in the file", /WEB_ADS_SCRIPT_URL: "https:\/\/[^"]*"/g, 'WEB_ADS_SCRIPT_URL: ""', 1],
  ["no studio site address (the email invite is off)", /CREW_SITE: "https:\/\/[^"]*"/g, 'CREW_SITE: ""', 1],
  ["no link out (the invite's hidden privacy link)", / href="https:\/\/ets-games\.netlify\.app\/privacy\/" target="_blank" rel="noopener"/g, "", 1],
  ["daily clock asks a file that is in the zip (the manifest is not; without a date the gift, streak and Daily never open)",
    /fetch\("manifest\.webmanifest",/g, 'fetch("icons/favicon-32.png",', 1],
  ["share text without a link (this page's address is the portal's inner frame)",
    /const base=CONFIG\.DAILY_SHARE_URL\|\|\(RewardClock\.hosted\?[^;\n]*;/g, "const base=CONFIG.DAILY_SHARE_URL;", 1],
];
// Must already be true in the source (the portal build does not switch these on or off).
const MUST_HAVE = [/\bWEB_ADS_ENABLED: false,/, /\bCREW_ENABLED: false,/];
// The only absolute web address allowed to stay in the file: the SVG namespace name (never contacted).
const ALLOWED_URLS = new Set(["http://www.w3.org/2000/svg"]);

export function portalHtml(src) {
  let html = src;
  for (const [what, re, to, want] of EDITS) {
    const n = (html.match(re) || []).length;
    if (n !== want) throw new Error(`portal build: "${what}" matched ${n} times, expected ${want}. www/index.html changed: update tools/build-portal.mjs.`);
    html = html.replace(re, to);
  }
  for (const re of MUST_HAVE) if (!re.test(html)) throw new Error(`portal build: ${re} not found in www/index.html; the portal build expects it off.`);
  const abs = html.match(/\b(?:src|href)="\/[^"]*"/g);
  if (abs) throw new Error("portal build: absolute paths left: " + abs.join(", "));
  const ext = html.match(/<script[^>]+\bsrc="https?:/g);
  if (ext) throw new Error("portal build: external script tags left: " + ext.join(", "));
  const urls = [...new Set(html.match(/https?:\/\/[^\s"'`)<>]+/g) || [])].filter(u => !ALLOWED_URLS.has(u));
  if (urls.length) throw new Error("portal build: unexpected web addresses left: " + urls.join(", "));
  return html;
}

// Minimal zip writer (deflate, no dependencies, fixed date so the same source gives the same zip).
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = buf => { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
export function zip(files) {
  const parts = [], central = []; let offset = 0;
  const DOS_TIME = 0, DOS_DATE = (2026 - 1980) << 9 | 1 << 5 | 1;
  for (const [name, data] of files) {
    const n = Buffer.from(name, "utf8"), body = zlib.deflateRawSync(data, { level: 9 }), crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(DOS_TIME, 10); local.writeUInt16LE(DOS_DATE, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(DOS_TIME, 12); cen.writeUInt16LE(DOS_DATE, 14); cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(body.length, 20); cen.writeUInt32LE(data.length, 24); cen.writeUInt16LE(n.length, 28); cen.writeUInt32LE(offset, 42);
    parts.push(local, n, body); central.push(cen, n); offset += 30 + n.length + body.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}

export function build(outDir = OUT_DIR) {
  const html = portalHtml(fs.readFileSync(path.join(root, "www/index.html"), "utf8"));
  const files = [["index.html", Buffer.from(html, "utf8")], ...[...ICONS, ...assetFiles()].map(f => [f, fs.readFileSync(path.join(root, "www", f))])];
  const folder = path.join(outDir, NAME);
  fs.rmSync(folder, { recursive: true, force: true });
  for (const [name, data] of files) { fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true }); fs.writeFileSync(path.join(folder, name), data); }
  const zipFile = path.join(outDir, NAME + ".zip");
  const z = zip(files);
  fs.writeFileSync(zipFile, z);
  const total = files.reduce((t, [, d]) => t + d.length, 0);
  return { zipFile, folder, files: files.map(([n]) => n), zipBytes: z.length, totalBytes: total };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = build();
  const kb = n => (n / 1024).toFixed(0) + " KB";
  console.log(`wrote ${path.relative(root, r.zipFile)} (${kb(r.zipBytes)} zipped, ${kb(r.totalBytes)} unzipped, ${r.files.length} files)`);
  console.log("limits: itch.io 1,000 files / 500 MB / 200 MB a file; CrazyGames Basic 1,500 files / 50 MB without the SDK. Ads off, relative paths, index.html at the root.");
}
