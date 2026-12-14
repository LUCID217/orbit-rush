// Orbit Rush clip tool: render the text overlays (brief 014).
// overlay.html → transparent 1080×1920 PNGs per language: one hook per hook key,
// the pill, the end card. Returns each overlay's box and fails loudly when a
// line doesn't fit its box at the set size.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const here = path.dirname(fileURLToPath(import.meta.url));

export async function renderOverlays({ strings, langs, hookKeys, outDir }) {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const boxes = {};
  const bad = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    await page.goto(pathToFileURL(path.join(here, "overlay.html")).href);
    await page.evaluate(() => document.fonts.ready);
    for (const L of langs) {
      const base = { pill: strings.pill[L], bio: strings.bio[L], sub: strings.sub[L], title: strings.title, studio: strings.studio };
      const jobs = [["pill", "pill", base], ["end", "end", base], ...hookKeys.map(k => ["hook", `hook-${k}`, { ...base, hook: strings.hooks[k][L] }])];
      for (const [kind, name, t] of jobs) {
        const r = await page.evaluate(([k, tt]) => window.show(k, tt), [kind, t]);
        const file = path.join(outDir, `${L}_${name}.png`);
        await page.screenshot({ path: file, omitBackground: true });
        boxes[`${L}_${name}`] = { file, ...r };
        if (!r.fits) bad.push(`${L} ${name}: "${kind === "hook" ? t.hook : t.pill}" does not fit (${r.lines} lines, ${JSON.stringify(r.box)})`);
      }
    }
  } finally { await browser.close(); }
  fs.writeFileSync(path.join(outDir, "boxes.json"), JSON.stringify(boxes, null, 1));
  return { boxes, bad };
}
