#!/usr/bin/env node
// Planets + shooters (2026-12-21): save v1 → v2 retires the old shape orbs and refunds them once.
//   (a) a save that owns shape orbs: refunded in coins once, recorded in the save, nothing else lost
//   (b) one worn: falls back to Classic
//   (c) owns none: no refund, no notice, only v changes
//   (d) brand new: v2, nothing to refund
//   reload, two tabs, a restored copy: the refund is applied once per save, never twice
//   the notice shows once; the optional free painted orb (REFUND_FREE_ORB, default OFF)
//   the planet and shooter: separate picks from the same painted orbs, sized to stay inside the ring
// Usage: node tools/test-planets.mjs   (exit 1 on failure)
import { boot } from "./boot-game.mjs";

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };
const g0 = boot(new Map());
if (g0.error) { console.log("FAIL: game didn't boot: " + g0.error.message); process.exit(1); }
const KEY = g0.CONFIG.SAVE_KEY;
const price = i => g0.run(`shapeRefund(${i})`);
const stored = local => JSON.parse(local.get(KEY));

// a v1 save shaped like a live player's: painted looks, shop trail/world, shape orbs
const v1 = (skin, eq, extra = {}) => ({
  v: 1, level: 14, xpInLevel: 50, lifetimeXP: 40000, best: 61, coins: 700, removeAds: false,
  owned: { trail: [0, 2], skin, bg: [0, 3], sound: [0, 1], fx: [0] },
  equip: { trail: 2, skin: eq, bg: 3, sound: 1, fx: 0 },
  looks: { skin: "", world: "violet_magenta_gold", have: ["s:sunstone", "w:magenta_gold"], peak: 14, ownTrail: true },
  saveCount: 5, ...extra,
});

// refund prices: never less than either price the shop ever charged
{
  const bad = g0.run("(()=>{ const o=[]; for(let i=1;i<=200;i++){ const old=Math.round(CONFIG.REFUND_OLD_BASE*Math.pow(i,CONFIG.REFUND_OLD_EXP)); if(shapeRefund(i)<old||shapeRefund(i)<coinPrice(i)) o.push(i); } return o; })()");
  ok(bad.length === 0, `a shape orb's refund is never less than the old (90·i^1.35) or the current early-buy price, orbs 1-200${bad.length ? " (" + bad.join() + ")" : ""}`);
  ok(g0.CONFIG.SAVE_SCHEMA === 2 && g0.DEFAULT_SAVE.v === 2 && g0.CONFIG.REFUND_FREE_ORB === false, "schema 2; the free painted orb for old-shape owners ships OFF");
}

// (a) owns shape orbs (not worn: a painted shooter is)
{
  const save = v1([0, 1, 3, 9], 0, { looks: { ...v1().looks, skin: "sunstone" } });
  const local = new Map([[KEY, JSON.stringify(save)]]);
  const r = boot(local);
  const want = 700 + price(1) + price(3) + price(9);
  ok(!r.error && r.S.coins === want, `(a) owned shape orbs 1, 3, 9 refunded: 700 → ${r.S.coins} (want ${want})`);
  ok(r.S.owned.skin.join() === "0" && r.S.equip.skin === 0 && r.S.v === 2, "(a) the shape orbs are gone; schema 2");
  ok(r.S.level === 14 && r.S.lifetimeXP >= 40000 && r.S.best === 61 && r.S.owned.trail.join() === "0,2" && r.S.owned.bg.join() === "0,3" && r.S.equip.trail === 2 && r.S.equip.bg === 3,
    "(a) levels, XP, best and every other owned/worn item kept");
  ok(r.S.looks.skin === "sunstone" && r.S.looks.have.join() === "s:sunstone,w:magenta_gold" && r.S.looks.peak === 14 && r.S.looks.ownTrail === true, "(a) painted looks owned and worn are untouched");
  ok(r.S.refund && r.S.refund.coins === want - 700 && r.S.refund.names.join() === `Halo,Gem,${r.run("skinItem(9).name")}` && r.S.refund.seen === false && r.S.refund.free === "",
    `(a) the refund is recorded in the save (${JSON.stringify(r.S.refund)})`);
  const st = stored(local);
  ok(st.v === 2 && st.coins === want && st.refund && st.owned.skin.join() === "0", "(a) the stepped save is written at boot");
  // reload: no second refund
  r.run("Session.release()");
  const r2 = boot(local); r2.flushTimers();
  ok(r2.S.coins === want && stored(local).coins === want && r2.S.refund.coins === want - 700, "reload: the refund is not paid again");
  // the notice: once
  r2.run('Game.state="menu"; UI.sheet=null;');
  ok(r2.run("UI.showRefund()") === true && /Halo/.test(r2.run('tr("refund_text",{names:"Halo",c:1})')), "the notice shows on home with what came back");
  r2.run("UI.closeSheet()"); r2.flushTimers();
  ok(r2.S.refund.seen === true && stored(local).refund.seen === true && r2.run("UI.showRefund()") === false, "closing it marks it seen (saved); it never shows again");
  r2.run("Session.release()");
  const r3 = boot(local);
  ok(r3.run('Game.state="menu"; UI.sheet=null; UI.showRefund()') === false && r3.S.coins === want, "…not after a reload either, and the coins stay");
  // a restored copy of the save from before the step (v1): refunded once on that copy, never on top of the refund
  const copyLocal = new Map([[KEY, JSON.stringify(save)]]);
  const rc = boot(copyLocal);
  ok(rc.S.coins === want, `a restored pre-update copy is stepped once on its own coins (${rc.S.coins})`);
  const v2copy = new Map([[KEY, local.get(KEY)]]);
  ok(boot(v2copy).S.coins === want, "a restored copy of the stepped save is never refunded again");
}

// (b) one worn: Classic
{
  const local = new Map([[KEY, JSON.stringify(v1([0, 4], 4))]]);
  const r = boot(local);
  ok(r.S.equip.skin === 0 && r.S.looks.skin === "" && r.run('Looks.worn("skin")') === "s:0" && r.run("UI.heroOrbURL()") === "assets/hero/orb.webp" && r.S.coins === 700 + price(4),
    "(b) a worn shape orb falls back to the Classic orb (play, Looks, home hero); its price refunded");
  ok(r.run('Looks.wear("skin","s:4")') === false && r.run("UI.pickShop('skin',4); S.equip.skin") === 0, "(b) a retired shape orb can't be worn or bought again");
}

// (c) owns none
{
  const save = v1([0], 0);
  const local = new Map([[KEY, JSON.stringify(save)]]);
  const r = boot(local);
  ok(r.S.coins === 700 && r.S.refund === null && r.S.v === 2 && stored(local).v === 2, "(c) no shape orbs: no refund, no notice, schema 2 written");
  ok(r.run('Game.state="menu"; UI.sheet=null; UI.showRefund()') === false, "(c) …and no notice");
}

// (d) brand new
{
  const local = new Map();
  const r = boot(local);
  ok(r.S.v === 2 && r.S.refund === null && r.S.coins === 0 && r.S.looks.planet === r.CONFIG.PLANET_DEFAULT && r.S.looks.skin === r.CONFIG.SHOOTER_DEFAULT && r.S.looks.world === r.CONFIG.WORLD_DEFAULT, "(d) a new player: schema 2, the default painted planet, shooter and world, nothing to refund");
  ok(r.run("Looks.has('planet',CONFIG.PLANET_DEFAULT) && Looks.lvl('skin',CONFIG.PLANET_DEFAULT)===0 && Looks.lvl('skin','obsidian_gold')===0 && Looks.has('world','violet_magenta_gold')"), "(d) the default planet and the starters before it are open from the start");
  ok(r.run("CONFIG.LOOK_LVL_SKIN.filter(l=>l>0).every((l,i,a)=>i===0||l>=a[i-1])"), "every other orb keeps its unlock level order");
}

// a save that never chose a planet (v1, or from before LOOKS) gets the default painted planet
{
  ok(boot(new Map([[KEY, JSON.stringify(v1([0], 0))]])).S.looks.planet === g0.CONFIG.PLANET_DEFAULT, "a v1 save gets the default painted planet");
  ok(boot(new Map([[KEY, JSON.stringify({ v: 1, level: 3, coins: 5 })]])).S.looks.planet === g0.CONFIG.PLANET_DEFAULT, "…so does one from before LOOKS");
}

// two tabs open on the same v1 save before either writes: one refund in the shared save
{
  const local = new Map([[KEY, JSON.stringify(v1([0, 2, 5], 5))]]);
  const want = 700 + price(2) + price(5);
  const A = boot(local);
  const B = boot(local);                      // opened while A holds the game: blocked, never writes
  A.flushTimers(); B.flushTimers();
  ok(stored(local).coins === want, `two tabs: the shared save holds one refund (${stored(local).coins}, want ${want})`);
  B.fire("storage", { key: KEY, newValue: local.get(KEY) }); B.flushTimers();
  A.fire("storage", { key: KEY, newValue: local.get(KEY) }); A.flushTimers();
  ok(A.S.coins === want && B.S.coins === want && stored(local).coins === want, "…and both tabs agree after hearing each other");
  // an older copy in the other tab (pre-step, v1 in memory) can't add shape orbs back through the merge
  ok(A.run('keepProgress(S,{owned:{skin:[0,2,5]}}); S.owned.skin.join()') === "0", "merging another tab's copy never brings shape orbs back");
}

// an older build wrote shape orbs back into a v2 save (rollback): stripped, not refunded twice
{
  const back = { ...v1([0, 3], 3), v: 2, coins: 900, refund: { coins: 100, names: ["Gem"], free: "", seen: true } };
  const r = boot(new Map([[KEY, JSON.stringify(back)]]));
  ok(r.S.coins === 900 && r.S.owned.skin.join() === "0" && r.S.equip.skin === 0 && r.S.refund.seen === true, "a v2 save an older build wrote shapes into: shapes stripped, no second refund");
}

// REFUND_FREE_ORB (Eugene's open call, OFF by default): the lowest painted orb not yet open
{
  const r = boot(new Map());
  r.run("CONFIG.REFUND_FREE_ORB=true");
  r.ctx.localStorage.setItem(KEY, JSON.stringify(v1([0, 1], 1, { level: 2, looks: { ...v1().looks, peak: 4, have: [] } })));
  const s = r.run("loadSave()");
  const want = r.run("LOOK_SKINS[CONFIG.LOOK_LVL_SKIN.findIndex(l=>l>4)].id");
  ok(s.refund && s.refund.free === want && s.looks.have.includes("s:" + want) && s.coins === 700 + price(1), `flag ON: owners of old shapes also get the lowest locked painted orb (${want}) plus the coins`);
  r.ctx.localStorage.setItem(KEY, JSON.stringify(v1([0], 0, { level: 2, looks: { ...v1().looks, peak: 4, have: [] } })));
  ok(r.run("loadSave()").looks.have.length === 0, "flag ON: a save with no old shapes gets nothing");
}

// planet + shooter picks
{
  const r = boot(new Map());
  r.run("S.looks.peak=99");
  ok(r.run('Looks.wear("planet","p:ruby_fire")') === true && r.run('Looks.wear("skin","p:aurora")') === true && r.S.looks.planet === "ruby_fire" && r.S.looks.skin === "aurora",
    "planet and shooter are worn separately (any planet with any shooter)");
  ok(r.run('Looks.worn("planet")') === "p:ruby_fire" && r.run('Looks.worn("skin")') === "p:aurora", "…each marked on its own");
  ok(r.run('Looks.wear("planet","s:0")') === true && r.S.looks.planet === "" && r.S.looks.skin === "aurora", "Classic planet; the shooter stays");
  ok(r.run('Looks.has("planet","ruby_fire")===Looks.has("skin","ruby_fire") && Looks.price("planet","tiger_eye")===Looks.price("skin","tiger_eye")'), "a planet opens and costs exactly like the same orb as a shooter (one unlock)");
  r.run('S.looks.peak=1; S.looks.have=[]; UI.lkTab="planet"; UI.pickLook("planet","tiger_eye");');
  ok(r.S.looks.planet === "", "a locked orb can't be worn as a planet");
  r.run('S.coins=99999; UI.buyLook("planet","tiger_eye")');
  ok(r.S.looks.planet === "tiger_eye" && r.run('Looks.has("skin","tiger_eye")') && r.S.coins === 99999 - r.run('Looks.price("skin","tiger_eye")'), "buying it from Planets opens it for both, charged once");
  const C = r.CONFIG;
  ok(Math.abs(C.PLANET_R / C.SHOOTER_R - 3) < 0.2 && C.PLANET_RING_FRAC <= 1, `shooter ≈ a third of a full planet (${C.SHOOTER_R} / ${C.PLANET_R}); a planet never reaches past its ring's catch radius`);
  const sizes = r.run("(()=>{ const o=[]; for(const rr of [CONFIG.TARGET_R_BASE,44,CONFIG.TARGET_R_MIN]) o.push(Math.min(CONFIG.PLANET_R,rr*CONFIG.PLANET_RING_FRAC)/rr); return o; })()");
  ok(sizes.every(f => f <= C.PLANET_RING_FRAC + 1e-9), `planet / ring radius at full, mid and smallest ring: ${sizes.map(f => f.toFixed(2)).join(", ")}`);
}

console.log(fails ? "PLANETS TEST: FAIL" : "PLANETS TEST: OK");
process.exit(fails ? 1 : 0);
