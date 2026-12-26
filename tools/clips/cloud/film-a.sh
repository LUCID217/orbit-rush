#!/usr/bin/env bash
# Film A, "Flight delayed", English, seed 83: five takes of the same scripted run (one look each), then the splice, the
# departures board and the checks. One take each. Called by film-hour.sh, which sets the tools, the mode and the fonts.
#   film-a.sh <www of the planets build 63d49d7> <out dir> <EN pill picture>
# Out: or-waiting-flight_EN.mp4, or-waiting-flight_clean.mp4 (no words), _strip.jpg, result.json. Exit 0, 1, or 42 (no card).
# This is the 22 Dec edit in waiting.json. The later "beat that" edit is not in the kit; the clean film is what it is cut from.
set -u
WWW="$1"; D="$2"; PILL="$3"; HERE="$(cd "$(dirname "$0")" && pwd)"; KIT="$(cd "$HERE/.." && pwd)"
B=or-waiting-flight; SC="$KIT/scripts/waiting/$B-01.json"; CFG="$KIT/waiting/waiting.json"
mkdir -p "$D"; T0=$(date +%s); F=0; E=0
finish() {  # <exit code> <reason>
  node "$HERE/check-a.mjs" "$D" "$SC" "$1" "$2" "$F" "$E" "$(($(date +%s) - T0))"; local rc=$?
  [ -n "${FILM_KEEP_FRAMES:-}" ] || rm -rf "$D"/take-*/frames "$D/_seq" "$D/_seq_words"
  exit $rc; }
J=$((${FILM_CPUS:-2} / 2)); [ $J -lt 1 ] && J=1; [ $J -gt 5 ] && J=5
LOOKS="$(node -p "require('$CFG').clips.flight.looks.join(' ')")"
echo "filming 5 takes, $J at once"
PLANETS_WWW="$WWW" PLANETS_JOBS=$J node "$KIT/planets/film.mjs" "$SC" "$D" $LOOKS > "$D/film.log" 2>&1; rc=$?
F=$(($(date +%s) - T0)); cat "$D/film.log"
grep -q "NOT ON THE NVIDIA CARD" "$D/film.log" && finish 42 "the browser is not on the NVIDIA card"
[ $rc = 0 ] || finish 1 "a take failed, see logs/a.log"
T1=$(date +%s)
# --cuts: the look changes on the same pictures as the laptop's film of 22 Dec (109, 187, 267 and 349 frames in)
python3 "$KIT/planets/splice.py" "$D" "$D/_base.mp4" - "$WWW/assets/catalog/skins" --hook "" --tail "$(node -p "require('$CFG').defaults.tail")" \
  --card-line "$(node -p "require('$CFG').defaults.card_line")" --planets 21 --worlds 17 --cuts 158,236,316,398 || finish 1 "splice failed"
python3 "$KIT/waiting/board.py" "$D" "$D/_base.json" flight "$D/${B}_EN.mp4" --pill "$PILL" --clean "$D/${B}_clean.mp4" || finish 1 "departures board failed"
E=$(($(date +%s) - T1)); finish 0 ""
