# Glossary

The shared language for Orbit Rush. Use these exact terms in code, docs, commit messages and chat. If a new concept appears, add it here first.

## Play
| Term | Meaning | In code |
| --- | --- | --- |
| **Dot** | The player: orbits a ring, flies off on tap | `Game.dot` |
| **Ring** | A target the dot orbits and lands on | `ring`; current `Game.cur`, next `Game.next` |
| **Release** | The tap that sends the dot off its orbit | |
| **Planet** | The painted orb drawn at the centre of every ring (2026-12-21), picked in Looks > Planets; draw only, sized within the ring's catch radius, under the PERFECT zone | `Look.drawPlanet()`, `S.looks.planet`, `PLANET_*` |
| **Shooter** | The player's orb (the dot as drawn): a painted orb or Classic, about a third of a planet; picked in Looks > Shooters. Hit radius is still `DOT_R` | `Game.drawDot()`, `S.looks.skin`, `SHOOTER_R` |
| **Look** | The presentation layer: baked glow sprites, backdrop, effect tiers and idle frame cap; never changes play | `Look`, `LOOK_*` |
| **Release indicator** | The tangent aim line; shrinks with level | `INDICATOR_*` |
| **Daily Orbit** | One ring sequence per UTC day for everyone (same rings on any screen, FX level or player level: `DAILY_LEVEL` difficulty, its own ring stream `DayRng`). The day comes from `RewardClock` (host Date on the web), never the device clock there. Opened from the home "Daily" chip or a `?daily=YYYYMMDD` link | `Daily`, `DAILY_*`, `Game.startDaily()`, `S.daily` |
| **Counted try / Practice** | The first daily run of a day counts (pays like a normal run, saved as today's score, used the moment it starts); every other daily run is practice: no coins, XP or missions, no continues, marked on the HUD and game over | `Game.practice()`, `Daily.open()` |
| **Ghost marker** | After a miss, a dashed orb on the orbit showing where a release would have landed (green = PERFECT), found by re-flying the shot through the scoring code; presentation only | `Game.ghostRelease()`, `GHOST_*` |
| **Breakdown** | The game-over rows (best combo + tier, perfects, coins, XP, missions) revealing in turn; a tap skips it, the next tap (or Space / Enter) replays | `UI.startOverSeq()`, `OVER_STEP_MS` |
| **Share card** | The text result (and a 1080×1350 PNG where files can be shared) with a challenge link; system share sheet, else copied with a toast | `UI.share()`, `Daily.shareText()` |
| **Landing / Perfect** | Reaching the next ring / reaching it near its centre | `classifyShot()`, `PERFECT_FRACTION` |
| **Rings passed** | Rings landed this run; drives difficulty (not score) | `Game.rings` (n) |
| **Easy rings** | The first few rings: big, static, no flips | `EASY_RINGS` |
| **Flip** | The orbit direction reverses | `FLIP_*` |
| **Moving ring** | A target that drifts side to side | `MOVE_*` |
| **Combo** | Score multiplier built by perfects | `Game.combo`, `COMBO_*` |
| **Fever** | Visual mode at high combo | `JUICE_FEVER_COMBO` |
| **SUPER** | Visible streak reward: a few releases home onto the ring, score ×2 (ADR 0008) | `Game.superLeft`, `maybeSuper()`, `SUPER_*` |
| **Near miss** | A miss within `NEAR_MISS_SHOW_PX`: the "so close" headline, a longer slow-mo and the "N px!" float. (Every game over shows "missed by N px", near or not.) | `NEAR_MISS_*` |
| **Free save** | The first miss each run bounces back ("SAVED!") | `FREE_SAVES_PER_RUN` |
| **Revive** | Continue after a miss: once per run by watching a rewarded ad, or paid in coins (price grows per use in a run) | `Game.revive()`, `Game.revived`, `REVIVE_*` |
| **Traffic-light assist** | The next ring's edge tinted by what a release now would score; exact, moving rings included (green = guaranteed perfect) | `TRAFFIC_LIGHT_ASSIST`, `Game.predictRelease()` |
| **Flight step** | The fixed time step a flying dot moves in; the real flight and the traffic light both run it, so a shot's outcome never depends on frame rate. It also ends a flight that leaves the screen (bounds fixed at release) | `flightStep()`, `FLIGHT_STEP_S`, `FLIGHT_OFF_*` |
| **Play width** | The play area's width, fixed for a run; a screen-size change mid-run pauses the run and keeps it, so both rings stay on screen | `Game.playW` |
| **Juice** | Feedback effects only (hitstop, zoom, shake) | `Juice`, `JUICE_*` |

## Progress
| Term | Meaning | In code |
| --- | --- | --- |
| **XP / Level** | Earned from score; endless levels | `Progress`, `BASE_XP` |
| **Rank** | Title that follows level: a new rank every `RANK_LEVELS_EACH` levels (Pilot from 1 … Singularity from 90), shown in the level-milestone toasts with a flavour adjective | `RANKS`, `rankForLevel()`, `RANK_LEVELS_EACH` |
| **Rebirth** | Reset level for a permanent XP multiplier | `REBIRTH_*` |
| **Streak** | Consecutive days played | `S.streak`, `STREAK_*` |
| **Missions** | Generated goals | `Missions` |
| **Unlock** | A shop item opened by lifetime XP | `unlockCost()` |
| **Coins** | Soft currency from runs and coin packs | `coins`, `COINS_*` |
| **Payout** | What a game over adds: coins and XP for score and perfects earned since the run's last payout, so a revived run pays once in total | `Game.payout()`, `runCoins()` |
| **Bank** | Applying a run's best score and payout coins so far, once. Game over banks; so does leaving a run without a death (pause → Home or Restart, page hidden or closed), and a later death in the same run pays only what's new | `Game.bankRun()`, `Game.leaveRun()` |
| **Shop categories** | trail, skin, bg, sound, fx | `SHOP_CATS` |

## Money and reach
| Term | Meaning | In code |
| --- | --- | --- |
| **Banner / Interstitial / Rewarded** | The three ad formats | `Ads` |
| **Consent gate** | No ad is initialized, shown or loaded unless Google's consent check (UMP) says ads may be requested; re-checked after "Privacy & ad options" | `Ads.checkConsent()`, `Ads.canRequest` |
| **Banner off in play** | The banner shows on home, menus and game over only; it is hidden while a run is on screen (playing, paused, dying) and its space goes back to the game | `Ads.onRunStart()`, `Ads.onMenu()` |
| **Interstitial cap** | At most this many interstitials per session (app launch to close), on top of the every-N-deaths cadence and minimum interval (the interval counts from launch, so none in a new player's first minute) | `ADS_INTERSTITIAL_MAX_PER_SESSION`, `Ads.interstitialsShown` |
| **Web ads** | The browser build's ads: AdSense H5 Games Ads (Ad Placement API, `adBreak`/`adConfig`), never loaded in the app. Same cadence, grace, cap and once-per-run rewards as the app; no banner; consent gate = Google's consent message (AdSense Privacy & messaging) reporting consent data ready; test mode until AdSense approval | `Ads.webOn()`, `Ads.webInit()`, `WEB_ADS_*` |
| **Remove Ads** | Non-consumable purchase | `IAP_REMOVE_ADS_PRODUCT_ID` |
| **Coin pack** | Consumable purchase | `IAP_COIN_PACKS` |
| **Pending purchase** | A purchase whose payment hasn't cleared (cash, convenience store); never granted until it completes | `Billing.completed()`, `iap_pending` |
| **Reconcile** | Silent boot check of `getPurchases()`: pays completed coin packs not yet paid, consumes them, restores Remove Ads | `Billing.reconcile()`, `S.iapGranted` |
| **Crew invite** | Optional web-only email card after a best or LEGENDARY run | `Crew`, `CREW_*` |
| **Save** | Local progress in localStorage | `S`, `DEFAULT_SAVE`, `SAVE_KEY` |
| **Save counter** | +1 on every save write. A tab never writes a copy older than the stored save: it loads the stored one instead (another tab's `storage` event, coming back to the game, or a refused write) | `S.saveCount`, `syncSave()` |
| **Save schema / migration** | `S.v`; a save older than `SAVE_SCHEMA` is stepped forward once by `MIGRATIONS` (v2: retired shape orbs refunded, `S.refund`, notice shown once) | `migrateSave()`, `MIGRATIONS`, `shapeRefund()` |
| **Save backup** | Raw copy of an unreadable save, kept before it is reset; the first one is never overwritten | `SAVE_BACKUP_KEY`, `backupUnreadableSave()` |
