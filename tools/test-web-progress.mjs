// Regression checks for the hosted game. No network or real storage required.
import assert from "node:assert/strict";
import {boot} from "./boot-game.mjs";

function start(local=new Map(),options={}){
  const g=boot(local,options);
  if(g.error) throw g.error;
  return g;
}

// Closing a blocked tab must never advance the revision before the owner's
// queued save. Exercise both UI paths from the original reproduction.
for(const leave of ["UI.gameOver()","UI.pause(); UI.home()"]){
  const store=new Map(), a=start(store,{seed:1});
  a.Game.startRun(); a.flushTimers();
  const key=a.CONFIG.SAVE_KEY, before=store.get(key);
  const b=start(store,{seed:2});
  assert.equal(b.run("Session.owner"),false);
  assert.equal(store.get(key),before);
  b.Game.startRun(); assert.equal(b.Game.state,"menu");
  assert.equal(b.run("Looks.claimGift()"),null);
  a.run("Game.capture(0);"+leave);
  const earned=a.run("S");
  assert.ok(earned.coins>0&&earned.lifetimeXP>JSON.parse(before).lifetimeXP);
  b.run("save()"); b.flushTimers();
  b.ctx.document.hidden=true;
  b.fire("visibilitychange",{},"document"); b.fire("pagehide");
  assert.equal(store.get(key),before);
  a.flushTimers();
  const after=JSON.parse(store.get(key));
  for(const k of ["coins","lifetimeXP","best"]) assert.equal(after[k],earned[k],k);
  b.run("Session.takeOver()");
  assert.equal(b.run("S.coins"),after.coins);
  // Simulate delayed delivery of the lock storage event to A.
  b.run("S.coins+=7;saveNow()");
  a.fire("pagehide");
  assert.equal(a.run("Session.owner"),false);
  assert.equal(JSON.parse(store.get(key)).coins,after.coins+7);
}
console.log("ok: blocked tab closes, queued saves, takeover before storage event");

// A sandbox can throw just reading window.localStorage.
{
  const g=start(new Map(),{denyStorage:true});
  assert.equal(g.run("Session.on()"),false);
  g.run("Game.startRun(); Game.capture(0); UI.gameOver(); saveNow()");
  assert.ok(g.run("S.coins")>0);
  g.fire("pagehide"); g.fire("visibilitychange",{},"document");
  assert.ok(g.run("Session.owner"));
}
console.log("ok: denied storage getter at boot, game over and lifecycle events");

const day=86400000;
let host=new Date(2026,11,20,12).getTime(), device=host, mono=10, source="ok";
class WallClock extends Date {
  constructor(...args){super(...(args.length?args:[device]));}
  static now(){return device;}
}
const web={location:{protocol:"https:",search:"",hostname:"example.test"}, Date:WallClock,
  performance:{now:()=>mono},AbortController,
  fetch:async (url,opts)=>{
    if(source==="offline")throw Error("offline");
    return {ok:source!=="error",headers:{get:()=>source==="bad"?"invalid":new Date(host).toUTCString()}};
  }};
const store=new Map();
let g=start(store,{globals:web});
const claim=()=>g.run("Looks.claimGift()");
assert.equal(claim(),null,"no unverified claims before the response");
await g.run("RewardClock.pending");
assert.ok(claim()); const coins=g.run("S.coins"), xp=g.run("S.lifetimeXP");
for(let n=1;n<=5;n++){
  device+=day;
  g.run("Progress.checkDaily()");
  assert.equal(claim(),null);
  g.fire("pagehide");
  g=start(store,{globals:web});
  await g.run("RewardClock.pending");
  assert.equal(claim(),null);
  assert.equal(g.run("S.coins"),coins);
  assert.equal(g.run("S.lifetimeXP"),xp);
}
device-=100*day; mono+=day;
assert.ok(claim(),"real elapsed day permits the next gift even with device clock behind");
assert.equal(claim(),null);
g.run("Progress.checkDaily()");
assert.equal(g.run("S.streak"),2);
host+=day;
await g.run("RewardClock.sync()");
assert.equal(claim(),null);
console.log("ok: five device-date advances and reloads, rollback, real midnight and streak");

for(source of ["bad","offline","error"]){
  g=start(new Map(),{globals:web});
  await g.run("RewardClock.pending");
  assert.equal(claim(),null);
  assert.equal(g.run("S.streak"),0);
  g.Game.startRun(); assert.equal(g.Game.state,"playing");
  await g.run("RewardClock.pending");                            // run start re-checks the host date (E3); still failing
  assert.equal(claim(),null);
}
source="ok"; g.fire("online"); await g.run("RewardClock.pending");
assert.ok(claim()); assert.equal(claim(),null);
console.log("ok: malformed and offline time responses, reconnection");
// On wake, an old anchor must not issue yesterday's gift before the
// response for the resumed tab arrives.
g=start(new Map(),{globals:web});
await g.run("RewardClock.pending");
host+=day; source="offline";
g.fire("visibilitychange",{},"document");
assert.equal(claim(),null);
await g.run("RewardClock.pending"); assert.equal(claim(),null);
source="ok"; g.fire("online"); await g.run("RewardClock.pending");
assert.ok(claim()); assert.equal(g.run("S.streak"),2);
assert.equal(g.run("S.gift.dn"),g.run("S.lastDn"));
console.log("ok: waking with a suspended timer rechecks host time");
// review 3 E3: the first check fails and nothing else happens (no online/visibility event):
// the backoff retry still lands the host date, so the day's streak is recorded; never the device clock meanwhile
source="offline";
g=start(new Map(),{globals:web});
await g.run("RewardClock.pending");
assert.equal(g.run("RewardClock.now()"),null); assert.equal(g.run("S.streak"),0); assert.equal(claim(),null);
assert.ok(g.run("RewardClock.retryTimer")>0,"a retry is scheduled after a failed check");
g.flushTimers(); await g.run("RewardClock.pending");               // still offline: retried, failed, backs off again
assert.equal(g.run("S.streak"),0); assert.equal(g.run("RewardClock.retryN"),2);
source="ok"; g.flushTimers(); await g.run("RewardClock.pending");
assert.equal(g.run("S.streak"),1,"the retry records the day's streak"); assert.equal(g.run("RewardClock.retryN"),0);
assert.ok(claim());
console.log("ok: a failed first host-date check retries with backoff and records the streak");
console.log("WEB PROGRESS TEST: OK");
