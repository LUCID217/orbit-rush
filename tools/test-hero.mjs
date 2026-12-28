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
L.worldArtId="violet_magenta_gold";
g.S.looks.skin="";      // the Classic shooter: the only look that needs the rendered orb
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
L.view3=true;
// One visual standard (2026-12-20): every world draws the rendered ring, tinted per world.
const C=g.CONFIG, worlds=g.run("LOOK_WORLDS");
L.worldCol=worlds[0]; L.worldArtId=worlds[0].id; L.tint=null;
const vg=L.ringSet();
assert.ok(L.hasHero(),"Violet Gold draws the rendered ring");
assert.equal(vg.dp,0); assert.equal(vg.db,0);
assert.equal(vg.frame,L.hero.frame,"Violet Gold is the untinted reference (no re-bake)");
const seen=new Set();
for(const w of worlds){
  L.worldCol=w; L.worldArtId=w.id;
  const t=L.ringSet();
  assert.ok(L.hasHero(),w.id+" draws the rendered ring");
  assert.equal(t.key,w.id); assert.ok(t.frame&&t.rail&&t.halo&&t.blue&&t.rim,w.id+" has a full ring set");
  assert.equal(L.ringSet(),t,"cached: the same set on the next frame");
  seen.add(t.dp+"/"+t.db);
}
assert.ok(seen.size>=3,"worlds get different ring tints ("+seen.size+")");
assert.ok(L.tints.size<=C.HERO_TINT_CACHE,"tint cache stays bounded");
L.worldCol=null; L.worldArtId=""; L.tint=null;
assert.equal(L.ringSet().dp,0,"the classic sky uses the reference colours");
// Visual footprint: every layer the rendered ring draws stays inside ringOuter(r),
// and two rings at the minimum spawn distance never touch.
const cos=Math.cos(C.HERO_TILT*Math.PI/180), alphaEnd=C.HERO_FRAME_OUTER/C.HERO_HALF;
for(const r of [C.TARGET_R_MIN,C.TARGET_R_BASE]){
  let far=0;
  const plates=new Set([L.tint.frame,L.tint.rail]);
  const ctx={save(){},restore(){},beginPath(){},fill(){},stroke(){},set globalAlpha(v){},set globalCompositeOperation(v){},
    arc(x,y,rad){ this.r=rad; },
    stroke(){ far=Math.max(far,this.r+this.lineWidth/2); }, fill(){ far=Math.max(far,this.r); },
    drawImage(img,x,y,w,h){
      // plates carry the tilt-cancel stretch and a transparent margin; count only their visible alpha
      const ext=plates.has(img)?Math.max(-x,x+w)*alphaEnd:Math.max(-x,x+w,-y,y+h);
      if(plates.has(img)) assert.ok(Math.abs(Math.max(-y,y+h)*cos-Math.max(-x,x+w))<1e-6);
      far=Math.max(far,ext);
    }};
  L.renderedRing(ctx,r,"#33ff66",2,0);
  assert.ok(far<=L.ringOuter(r)+1e-6,`ring r=${r} draws out to ${far.toFixed(1)} (footprint ${L.ringOuter(r)})`);
}
const outer=L.ringOuter(C.TARGET_R_BASE);
assert.ok(2*outer<C.TARGET_DIST_MIN,`2 × drawn outer radius ${2*outer} < TARGET_DIST_MIN ${C.TARGET_DIST_MIN}`);
console.log(`ok:   footprint: largest ring draws to ${outer}, 2× = ${2*outer} < ${C.TARGET_DIST_MIN}`);
// The precision zone is hollow on every world: a stroked ring with ticks, never a sprite (no second orb).
let sprites=0; const ap={save(){},restore(){},beginPath(){},arc(){},fill(){},stroke(){},drawImage(){ sprites++; }};
L.aperture(ap,20,0.5); assert.equal(sprites,0,"perfect zone draws no sphere sprite");
console.log("HERO TEST: OK");
