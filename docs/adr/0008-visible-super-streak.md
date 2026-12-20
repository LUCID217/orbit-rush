# 0008: SUPER, a visible streak reward

**Date:** 2026-12-18 · **Status:** Accepted (Eugene's decision, 22:25)

**Decision:** When a PERFECT lifts the combo to a trigger value (`SUPER_TRIGGER_COMBOS`), a roll (`SUPER_CHANCE`) may start SUPER, at most once per `SUPER_COOLDOWN_S`. SUPER lasts a random `SUPER_HITS_MIN`..`SUPER_HITS_MAX` landings. During it each release homes onto the ring's centre, so it can't fail and always scores PERFECT, and points (and so coins) are multiplied by `SUPER_SCORE_MULT`.

**Why it fits ADR 0006:** it isn't hidden. SUPER is announced on screen ("SUPER!", flash, burst, sound), the HUD counts down the landings left, the orb and target glow gold, and the flight visibly homes. Outside SUPER nothing about hits, odds or difficulty changes. It rewards playing well (it only starts from a PERFECT streak).

**Don't:** use casino wording or items (no jackpot, chips, cards, slots, money signs, VIP). Don't make SUPER trigger on losses or near-misses, and don't hide it.
