#!/usr/bin/env node
// Brief 016: billing order test. Deterministic; no device needed.
// Boots the game with a fake Capacitor NativePurchases plugin that behaves
// like the pinned @capgo/native-purchases 7.19.3 Android code
// (NativePurchasesPlugin.java + PurchaseActionDecider.java):
//   · purchaseProduct({isConsumable:true}) consumes the token BEFORE it
//     resolves; isConsumable:false only acknowledges (token stays owned)
//   · getPurchases() lists owned tokens and never acknowledges
//   · consumePurchase / acknowledgePurchase take {purchaseToken}
// and checks:
//   · a coin pack is bought with isConsumable:false, paid once (saved), then
//     consumePurchase is called with that token
//   · a pack charged but never resolved (the app died) is paid once at the
//     next boot's reconcile and consumed; a later boot pays nothing
//   · a failed consume never pays twice and is retried at the next boot
//   · reconcile acknowledges a completed, unacknowledged Remove Ads purchase
//     once; an acknowledged or pending one is left alone
// Usage: node tools/test-billing.mjs   (exit 1 on failure)
import { boot } from "./boot-game.mjs";

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok:   " : "FAIL: ") + msg); if (!cond) fails++; };

// "Google Play": owned purchases outlive the app, so one store is shared by
// every boot of a scenario.
function fakeStore() {
  let n = 0;
  return {
    owned: [],          // what getPurchases() returns
    calls: [],          // [name, opts]
    die: false,         // purchaseProduct never resolves (app killed under the Play sheet)
    failConsume: false, failAck: false,
    onConsume: null,    // hook: runs when consumePurchase is called
    add(p) { this.owned.push({ purchaseState: "1", isAcknowledged: false, purchaseToken: "tok-" + (++n), ...p }); return this.owned.at(-1); },
  };
}
function fakePlugin(store) {
  const call = (name, opts) => store.calls.push([name, opts]);
  return {
    getProducts: async (o) => { call("getProducts", o); return { products: [] }; },
    getPurchases: async (o) => { call("getPurchases", o); return { purchases: store.owned.map(p => ({ ...p })) }; },
    purchaseProduct: (o) => {
      call("purchaseProduct", o);
      const p = store.add({ productIdentifier: o.productIdentifier });
      const resolved = { ...p, transactionId: p.purchaseToken };  // isAcknowledged as at handlePurchase time
      if (o.isConsumable) store.owned = store.owned.filter(x => x !== p);  // CONSUME before resolve
      else p.isAcknowledged = true;                                       // ACKNOWLEDGE (auto)
      if (store.die) return new Promise(() => {});
      return Promise.resolve(resolved);
    },
    consumePurchase: async (o) => {
      call("consumePurchase", o);
      store.onConsume?.(o);
      if (store.failConsume) throw new Error("Failed to consume purchase: service unavailable");
      store.owned = store.owned.filter(x => x.purchaseToken !== o.purchaseToken);
    },
    acknowledgePurchase: async (o) => {
      call("acknowledgePurchase", o);
      if (store.failAck) throw new Error("Failed to acknowledge purchase: service unavailable");
      const p = store.owned.find(x => x.purchaseToken === o.purchaseToken);
      if (p) p.isAcknowledged = true;
    },
    restorePurchases: async () => { call("restorePurchases"); },
  };
}

async function bootWith(store, local) {
  const Capacitor = { isNativePlatform: () => true, Plugins: { NativePurchases: fakePlugin(store) } };
  const g = boot(local, { globals: { Capacitor } });
  if (g.error) throw g.error;
  g.tick = async (n = 30) => { for (let i = 0; i < n; i++) { g.flushTimers(); await new Promise(r => setImmediate(r)); } };
  await g.tick();
  return g;
}
const calls = (store, name) => store.calls.filter(c => c[0] === name);
const coins = g => g.run("S.coins");
const savedCoins = (g, local) => JSON.parse(local.get(g.CONFIG.SAVE_KEY) || "{}").coins;

// 1. Normal coin-pack purchase: non-consumable buy, grant (saved), then consume.
{
  const store = fakeStore(), local = new Map();
  const g = await bootWith(store, local);
  const pack = g.CONFIG.IAP_COIN_PACKS[0], c0 = coins(g);
  let atConsume = null;
  store.onConsume = (o) => {
    const disk = JSON.parse(local.get(g.CONFIG.SAVE_KEY) || "{}");
    atConsume = { token: o.purchaseToken, coins: coins(g), diskCoins: disk.coins, diskHasToken: (disk.iapGranted || []).includes(o.purchaseToken) };
  };
  g.run("Billing").buyCoinPack(0);
  await g.tick();
  const buy = calls(store, "purchaseProduct")[0]?.[1];
  ok(buy?.productIdentifier === pack.productId && buy?.isConsumable === false, "coin pack is bought with isConsumable:false");
  ok(coins(g) === c0 + pack.coins, `coins paid once (+${pack.coins})`);
  const cons = calls(store, "consumePurchase");
  ok(cons.length === 1 && atConsume?.token === "tok-1", "consumePurchase called once with that purchase's token");
  ok(atConsume?.coins === c0 + pack.coins && atConsume?.diskCoins === c0 + pack.coins && atConsume?.diskHasToken,
    "when consume is called the coins and token are already saved");
  ok(store.owned.length === 0, "pack is consumed (can be bought again)");
  const g2 = await bootWith(store, local);
  ok(coins(g2) === c0 + pack.coins && calls(store, "consumePurchase").length === 1, "next boot pays nothing more");
}

// 2. App died under the Play sheet: charged, purchaseProduct never resolved.
{
  const store = fakeStore(), local = new Map();
  store.die = true;
  const g = await bootWith(store, local);
  const pack = g.CONFIG.IAP_COIN_PACKS[1], c0 = coins(g);
  g.run("Billing").buyCoinPack(1);
  await g.tick();
  ok(coins(g) === c0 && calls(store, "consumePurchase").length === 0, "died mid-purchase: nothing paid or consumed yet");
  ok(store.owned.length === 1, "the charged pack is still owned on the account (reconcile can find it)");
  store.die = false;
  // Brief 020 (review 019 F1): reconcile, like buyCoinPack, consumes only
  // once the grant (coins + token) is in storage; a kill in between must not lose the pack.
  let atConsume = null;
  store.onConsume = (o) => {
    const disk = JSON.parse(local.get(g.CONFIG.SAVE_KEY) || "{}");
    atConsume = { token: o.purchaseToken, diskCoins: disk.coins, diskHasToken: (disk.iapGranted || []).includes(o.purchaseToken) };
  };
  const g2 = await bootWith(store, local);
  store.onConsume = null;
  ok(coins(g2) === c0 + pack.coins && savedCoins(g2, local) === c0 + pack.coins, `next boot's reconcile pays it once (+${pack.coins}) and saves`);
  const cons = calls(store, "consumePurchase");
  ok(cons.length === 1 && cons[0][1].purchaseToken === "tok-1" && store.owned.length === 0, "…and consumes it");
  ok(atConsume?.token === "tok-1" && atConsume?.diskCoins === c0 + pack.coins && atConsume?.diskHasToken,
    `when reconcile calls consume the coins and token are already saved (disk coins ${atConsume?.diskCoins}, want ${c0 + pack.coins}; token ${atConsume?.diskHasToken ? "saved" : "missing"})`);
  const g3 = await bootWith(store, local);
  ok(coins(g3) === c0 + pack.coins, "a second boot pays nothing");
}

// 3. Consume fails after a normal buy: paid once, consumed at the next boot, never paid twice.
{
  const store = fakeStore(), local = new Map();
  const g = await bootWith(store, local);
  const pack = g.CONFIG.IAP_COIN_PACKS[2], c0 = coins(g);
  store.failConsume = true;
  g.run("Billing").buyCoinPack(2);
  await g.tick();
  ok(coins(g) === c0 + pack.coins && store.owned.length === 1, "consume failed: coins paid once, token still owned");
  const g2 = await bootWith(store, local);
  ok(coins(g2) === c0 + pack.coins, "next boot (consume still failing): not paid again");
  store.failConsume = false;
  const g3 = await bootWith(store, local);
  ok(coins(g3) === c0 + pack.coins && store.owned.length === 0, "later boot: consumed, still paid exactly once");
}

// 4. Remove Ads that cleared after being pending: reconcile acknowledges it once.
{
  const store = fakeStore(), local = new Map();
  const g0 = await bootWith(store, local);
  const RA = g0.CONFIG.IAP_REMOVE_ADS_PRODUCT_ID;
  const p = store.add({ productIdentifier: RA });  // completed, not acknowledged
  const g = await bootWith(store, local);
  const acks = calls(store, "acknowledgePurchase");
  ok(g.run("S.removeAds") === true, "completed Remove Ads found at boot is granted");
  ok(acks.length === 1 && acks[0][1].purchaseToken === p.purchaseToken, "…and acknowledgePurchase is called once with its token");
  await bootWith(store, local);
  ok(calls(store, "acknowledgePurchase").length === 1, "already acknowledged: not called again");
}

// 5. Acknowledged Remove Ads (normal purchase or restore): no acknowledge call.
{
  const store = fakeStore(), local = new Map();
  store.add({ productIdentifier: "orbit_rush_remove_ads", isAcknowledged: true });
  const g = await bootWith(store, local);
  ok(g.run("S.removeAds") === true && calls(store, "acknowledgePurchase").length === 0, "acknowledged Remove Ads: granted, acknowledgePurchase not called");
}

// 6. Still-pending Remove Ads: neither granted nor acknowledged.
{
  const store = fakeStore(), local = new Map();
  store.add({ productIdentifier: "orbit_rush_remove_ads", purchaseState: "2" });
  const g = await bootWith(store, local);
  ok(g.run("S.removeAds") !== true && calls(store, "acknowledgePurchase").length === 0, "pending Remove Ads: not granted, not acknowledged");
}

// 7. Acknowledge fails: warned, retried at the next boot.
{
  const store = fakeStore(), local = new Map();
  store.add({ productIdentifier: "orbit_rush_remove_ads" });
  store.failAck = true;
  const g = await bootWith(store, local);
  ok(g.run("S.removeAds") === true && calls(store, "acknowledgePurchase").length === 1, "acknowledge failed: ads still removed, no crash");
  store.failAck = false;
  await bootWith(store, local);
  ok(calls(store, "acknowledgePurchase").length === 2 && store.owned[0].isAcknowledged, "next boot retries and acknowledges");
}

console.log(fails ? `BILLING TEST: ${fails} FAILED` : "BILLING TEST: OK");
process.exit(fails ? 1 : 0);
