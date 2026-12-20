#!/usr/bin/env node
// Planets + shooters screenshots (2026-12-21) at 390x844 DPR 3 over http:
//   4 gameplay combos (planet / shooter / world), the Looks screen (Planets and Shooters tabs), the refund notice.
// Usage: node tools/shots-planets.mjs [OUTDIR] [PORT]   (serves www/ itself)
import path from "node:path";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.resolve(process.argv[2] || path.join(root, "_reports/shots/planets-shooters"));
const port = +(process.argv[3] || 8771);
fs.mkdirSync(out, { recursive: true });
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: path.join(root, "www"), stdio: "ignore" });
await new Promise(r => setTimeout(r, 800));
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const errors = [];
const COMBOS = (process.env.COMBOS || "lava_magma:pearl_moonlight:violet_magenta_gold,aurora:ruby_fire:electric_blue_violet,galaxy_spiral:toxic_neon:purple_orange_sunset,obsidian_gold::deep_blue_amber,black_hole:sunstone:plum_gold_dust,:aurora:ultraviolet_pink").split(",");
const save = (planet, skin, world, extra = {}) => ({ v: 2, level: 60, best: 42, coins: 1840, streak: 6, muted: true, musicOn: false, lang: "en", lastDay: "x", saveCount: 1,
  looks: { skin, planet, world, have: [], peak: 60 }, ...extra });
async function open(s) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })).newPage();
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(raw => { try { if (!sessionStorage.s) { sessionStorage.s = 1; localStorage.setItem("orbitRush.save.v1", raw); } } catch {} }, JSON.stringify(s));
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForTimeout(2400);
  return page;
}
for (const c of COMBOS) {
  const [planet, skin, world] = c.split(":");
  const page = await open(save(planet, skin, world));
  await page.evaluate(() => {
    CONFIG.LOOK_STEP_DOWN_WINDOWS = 1e9; Look.setTier(0); CONFIG.SUPER_CHANCE = [0, 0];
    window.__landed = 0; const cap = Game.capture.bind(Game); Game.capture = p => { cap(p); window.__landed++; };
    const upd = Game.update.bind(Game); window.__t = 0;
    Game.update = dt => {
      upd(dt);
      if (window.__arm) { window.__t += dt; if (window.__arm()) { window.__frozen = true; Game.update = () => {}; return; } }
      if (Game.state === "playing" && Game.dot.mode === "orbit" && Game.predictRelease() === "perfect") Game.onTap();
    };
    UI.showScreen(null); Game.startRun();
  });
  await page.waitForFunction(() => window.__landed >= 2, null, { timeout: 40000 }).catch(e => errors.push(c + ": " + e.message));
  await page.evaluate(() => { window.__t = 0; window.__arm = () => Game.dot.mode === "fly" && Math.hypot(Game.dot.x - Game.next.x, Game.dot.y - Game.next.y) < 150; });
  await page.waitForFunction(() => window.__frozen, null, { timeout: 30000 }).catch(e => errors.push(c + ": no freeze " + e.message));
  await page.evaluate(() => { const t = document.getElementById("toasts"); if (t) t.style.visibility = "hidden"; });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(out, `play-${planet || "classic"}-${skin || "classic"}-${world}.png`) });
  await page.context().close();
}
// Looks: Planets tab and Shooters tab
{
  const page = await open(save("lava_magma", "aurora", "violet_magenta_gold", { level: 12, looks: { skin: "aurora", planet: "lava_magma", world: "violet_magenta_gold", have: ["s:aurora", "s:lava_magma"], peak: 12 } }));
  await page.click("#btn-looks"); await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(out, "looks-planets.png") });
  await page.click('#looks .tabs button[data-lk="skin"]'); await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(out, "looks-shooters.png") });
  await page.context().close();
}
// the refund notice: a v1 save that owned shape orbs
{
  const page = await open({ v: 1, level: 9, best: 30, coins: 500, muted: true, musicOn: false, lang: "en", saveCount: 1,
    owned: { trail: [0], skin: [0, 1, 4, 6], bg: [0], sound: [0], fx: [0] }, equip: { trail: 0, skin: 4, bg: 0, sound: 0, fx: 0 },
    looks: { skin: "", world: "violet_magenta_gold", have: [], peak: 9 } });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(out, "refund-notice.png") });
  await page.context().close();
}
await browser.close(); srv.kill();
console.log(errors.length ? "errors:\n" + errors.join("\n") : "no page errors");
