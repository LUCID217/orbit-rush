// Planets chain (job 261221-1425): the planets build (or/planets-shooters-2026-12-21, 63d49d7) puts a painted PLANET
// in every ring (save looks.planet) and flies a separate SHOOTER (looks.skin, "" = Classic); a world is looks.world.
// Save schema 2 (no lastDn/lastT: the game derives them from lastDay, so no streak toast). A look = { planet, shooter, world }; the test save is level 60 (every painted look open by level,
// looks.peak 60), so no look is ever bought or locked. Only the look fields differ between takes of one seed.
export const WWW_DEFAULT = "../wt-film-planets/www";
export function planetsSave(look = {}) {
  const level = 60, xp = n => Math.round(90 * Math.pow(n, 1.5));
  let life = 15; for (let k = 1; k < level; k++) life += xp(k);
  const d = new Date(), today = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  return {
    v: 2, level, xpInLevel: 15, lifetimeXP: life, rebirths: 0, best: 400, lastRun: 240,
    runsPlayed: 40, ringsTotal: 900, perfectsTotal: 300, deaths: 40,
    streak: 1, lastDay: today, missions: [], missionSeed: 1, coins: 0, removeAds: false, iapGranted: [],
    owned: { trail: [0], skin: [0], bg: [0], sound: [0], fx: [0] },
    equip: { trail: 0, skin: 0, bg: 0, sound: 0, fx: 0 },
    shopSeen: { trail: 99, skin: 99, bg: 99, sound: 99, fx: 99 },
    looks: { skin: look.shooter ?? "", world: look.world || "violet_magenta_gold", planet: look.planet || "obsidian_gold", have: [], peak: level, ownTrail: false },
    gift: { day: today, n: 1, dn: -1, t: 0 },
    muted: false, lowFX: false, musicOn: true, lang: "",
    crew: { sess: 0, last: -99, closes: 2, done: true }, saveCount: 1, refund: null,
    daily: { day: -1, t: 0, score: 0, combo: 1, tier: 0, perf: 0, rings: 0, best: 0 },
  };
}
export const lookKey = l => `${l.planet}+${l.shooter || "classic"}+${l.world}`;
