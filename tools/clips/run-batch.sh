#!/usr/bin/env bash
# Orbit Rush calm-HD batch (Git Bash), frame-stepped. One command, no input needed:
#   bash tools/clips/run-batch.sh <week, e.g. or-looks-1> [output folder name, default the week]
# Films tools/clips/clips-<week>.json with CLIP_PROFILE=calm-hd in every language of
# strings.json, clip by clip (all languages of a clip before the next clip). A second run
# films only the clips that don't have every language yet. CLIP_DEADLINE="HH:MM" (today)
# stops starting new clips after that time; the checks still run on what exists.
# Run it from a worktree of tools/clip-pipeline. Films origin/main, pushes nothing.
# Result: <main repo>/output/clips/<name>/ (mp4s, sheet.jpg, handoff.md, _check/, summary.txt, verify.txt)
set -uo pipefail
WEEK="${1:?week name, e.g. or-looks-1}"
WT="$(cd "$(dirname "$0")/../.." && pwd)"
MAIN="$(dirname "$(git -C "$WT" rev-parse --path-format=absolute --git-common-dir)")"
OUT="$MAIN/output/clips/${2:-$WEEK}"
SRC="$WT/output/clips/$WEEK"
case "$WEEK" in or-*) PRE="";; *) PRE="or-";; esac
mkdir -p "$OUT/_check" "$SRC"
say() { echo "== $(date +%H:%M:%S) $*"; }
cd "$WT" || exit 1
export CLIP_PROFILE=calm-hd CLIP_GPU="${CLIP_GPU:-headless}" CLIP_FPS=60
# a plan with "len": 12 is on the 12 s standard (10–14 s, payoff held 1.5 s)
[ "$(node -e "console.log(JSON.parse(require('fs').readFileSync('tools/clips/clips-$WEEK.json')).len||'')")" = "12" ] && export CLIP_LEN=12
[ -n "${CLIP_DEADLINE:-}" ] && export CLIP_DEADLINE_MS="$(($(date -d "today $CLIP_DEADLINE" +%s) * 1000))"

# clips of the plan that don't have every language yet
TODO="$(node -e "
const fs=require('fs'),d='tools/clips/';
const plan=JSON.parse(fs.readFileSync(d+'clips-$WEEK.json')),langs=plan.langs||Object.keys(JSON.parse(fs.readFileSync(d+'strings.json')).langs);
let m={clips:[]};try{m=JSON.parse(fs.readFileSync('output/clips/$WEEK/manifest.json'))}catch{}
console.log(plan.clips.filter(c=>{const id='$PRE$WEEK-'+c.nn+'-'+c.moment,e=m.clips.find(x=>x.id===id);
 return !(e&&langs.every(L=>e.langs.includes(L)&&fs.existsSync('output/clips/$WEEK/'+id+'/'+id+'_'+L+'.mp4')))}).map(c=>c.nn).join(','))")"
if [ -n "$TODO" ]; then
  say "filming clips $TODO, stepped clock"
  node tools/clips/make.mjs --week "$WEEK" --only "$TODO" --tries 4 2>&1 | tee -a "$OUT/run.log"; MAKE=${PIPESTATUS[0]}
else
  say "every clip already has every language: checks only"
  node tools/clips/make.mjs --week "$WEEK" --only none 2>&1 | tee -a "$OUT/run.log"; MAKE=${PIPESTATUS[0]}
fi
say "verify"
node tools/clips/verify.mjs --week "$WEEK" > "$OUT/verify.txt" 2>&1; cat "$OUT/verify.txt"

say "copy to $OUT"
for f in "$SRC/$PRE$WEEK"-*/"$PRE$WEEK"-*_*.mp4; do [ -f "$f" ] && cp -f "$f" "$OUT/"; done
for f in sheet.jpg handoff.md manifest.json; do [ -f "$SRC/$f" ] && cp -f "$SRC/$f" "$OUT/"; done

say "numbers"
{
  echo "make exit: $MAKE · week $WEEK · profile calm-hd${CLIP_LEN:+ · ${CLIP_LEN} s standard} · stepped clock, 60 fps"
  echo "takes (from manifest; repeats = repeated pictures among the lossless source frames):"
  node -e "const m=require(process.argv[1]);console.log(' filmed',m.filmed);for(const c of m.clips)for(const L of c.langs){const t=c.takes[L],f=t.captureFps||{};console.log(' ',c.id,L,t.len+'s','try '+t.tries,'repeats '+f.repeats,'sound '+f.soundJitterMs+' ms',f.msPerFrame+' ms/frame',t.note)}" "$SRC/manifest.json" 2>/dev/null
  echo "smoothness (every decoded frame compared with the one before):"
  node tools/clips/smooth.mjs "$OUT"
  grep -E "FAIL|SELF-CHECK" "$OUT/verify.txt"
} > "$OUT/summary.txt" 2>&1
tail -n 4 "$OUT/summary.txt"
say "done"
