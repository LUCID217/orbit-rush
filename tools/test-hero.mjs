// No browser dependency. Exercise actual load / fallback logic and projected dimensions.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {boot} from "./boot-game.mjs";
for(const name of ["frame","rail","orb"]){
  const f=readFileSync(new URL("../www/assets/hero/"+name+".webp",import.meta.url));
  assert.equal(f.toString("ascii",8,12),"WEBP");
  assert.equal(f.toString("ascii",12,16),"VP8X");
  assert.ok(f[20]&16,"transparent WebP");
  const expected=name==="orb"?256:512;
  for(const start of [24,27]) assert.equal(f.readUIntLE(start,3)+1,expected);
}
const paths=[];
let failRail=true;
class Picture {
  set src(url){ this.isRail=url.endsWith("rail.webp"); paths.push(url); queueMicrotask(()=>this.onload()); }
  decode(){ return failRail&&this.isRail?Promise.reject():Promise.resolve(); }
}
const g=boot();
if(g.error)throw g.error;
const L=g.run("Look");
g.ctx.Image=Picture;
L.worldArtId=g.CONFIG.HERO_WORLD;
L.loadHero();
await Promise.all([L.heroPending,L.orbPending]);
assert.ok(!L.hasHero()&&L.heroOrb,"failed rail keeps procedural ring, orb is independent");
failRail=false;
L.loadHero();
await L.heroPending;
assert.ok(L.hasHero(),"retry loads complete ring");
const count=paths.length;
L.loadHero(); assert.equal(paths.length,count,"no new requests after loading");
for(const radius of [g.CONFIG.TARGET_R_MIN,g.CONFIG.TARGET_R_BASE]){
  const calls=[];
  L.plate({drawImage(...args){calls.push(args);}},L.hero.rail,radius);
  const [,x,y,w,h]=calls[0];
  assert.equal(2*x,-w);assert.equal(2*y,-h);
  assert.ok(Math.abs(w/2/g.CONFIG.HERO_HALF-radius)<1e-6);
  assert.ok(Math.abs(h*Math.cos(g.CONFIG.HERO_TILT*Math.PI/180)-w)<1e-6);
}
L.view3=false; assert.ok(!L.hasHero(),"top view uses procedural geometry");
L.view3=true; L.worldArtId="indigo_cyan";
assert.ok(!L.hasHero(),"other worlds retain their colours");
console.log("HERO TEST: OK");
