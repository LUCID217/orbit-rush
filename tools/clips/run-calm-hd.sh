#!/usr/bin/env bash
# Orbit Rush calm-HD clips (Git Bash), frame-stepped. One command, no input needed:
#   bash tools/clips/run-calm-hd.sh [output folder name, default calm-hd]
# Run it from a worktree of tools/clip-pipeline. Films origin/main, pushes nothing.
# Result: <main repo>/output/clips/<name>/ (6 mp4s, sheet.jpg, _check/ stills, summary.txt, verify.txt)
set -uo pipefail
WT="$(cd "$(dirname "$0")/../.." && pwd)"
MAIN="$(dirname "$(git -C "$WT" rev-parse --path-format=absolute --git-common-dir)")"
OUT="$MAIN/output/clips/${1:-calm-hd}"
SRC="$WT/output/clips/calm-hd"
mkdir -p "$OUT/_check" "$SRC"
say() { echo "== $(date +%H:%M:%S) $*"; }
cd "$WT" || exit 1
export CLIP_PROFILE=calm-hd CLIP_GPU="${CLIP_GPU:-headless}" CLIP_FPS=60

say "filming (EN, ES, PT-BR × 2 clips), stepped clock"
node tools/clips/make.mjs --week calm-hd --tries 4 2>&1 | tee "$OUT/run.log"; MAKE=${PIPESTATUS[0]}
say "verify"
node tools/clips/verify.mjs --week calm-hd > "$OUT/verify.txt" 2>&1; cat "$OUT/verify.txt"

say "copy to $OUT"
for f in "$SRC"/or-calm-hd-*/*_EN.mp4 "$SRC"/or-calm-hd-*/*_ES.mp4 "$SRC"/or-calm-hd-*/*_PT-BR.mp4; do [ -f "$f" ] && cp -f "$f" "$OUT/"; done
for f in sheet.jpg handoff.md manifest.json; do [ -f "$SRC/$f" ] && cp -f "$SRC/$f" "$OUT/"; done

say "stills (full size) and numbers"
for f in "$OUT"/or-calm-hd-01-perfects_EN.mp4 "$OUT"/or-calm-hd-02-record_EN.mp4 "$OUT"/or-calm-hd-02-record_ES.mp4; do
  [ -f "$f" ] || continue; b=$(basename "$f" .mp4)
  ffmpeg -hide_banner -loglevel error -y -ss 6 -i "$f" -frames:v 1 "$OUT/_check/${b}_6s.png"
  ffmpeg -hide_banner -loglevel error -y -ss 11 -i "$f" -frames:v 1 "$OUT/_check/${b}_11s.png"
done
{
  echo "make exit: $MAKE · profile calm-hd · stepped clock, 60 fps"
  echo "takes (from manifest):"
  node -e "const m=require(process.argv[1]);for(const c of m.clips)for(const L of c.langs)console.log(' ',c.id,L,JSON.stringify(c.takes[L].captureFps),c.takes[L].len+'s',c.takes[L].note)" "$SRC/manifest.json" 2>/dev/null
  echo "smoothness (every decoded frame hashed):"
  node tools/clips/smooth.mjs "$OUT"
  grep -E "FAIL|SELF-CHECK" "$OUT/verify.txt"
} > "$OUT/summary.txt" 2>&1
cat "$OUT/summary.txt"
say "done"
