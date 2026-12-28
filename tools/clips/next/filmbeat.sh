#!/usr/bin/env bash
# "One pixel." and "Listen to it build.": film both runs again and put the clips together. Same scripts, any machine:
#   tools/clips/next/filmbeat.sh <www of the live game> <out dir> <lettering dir> <compass png> [width, 1080]
# On a rented card set up as in cloud/film-hour.sh first (it sets CLIP_GPU, CLIP_ANGLE, fonts); on a processor: CLIP_GPU=software. Needs python3 with numpy, scipy, opencv, pillow.
# Every film is compared picture by picture with the rough Eugene judged (scripts/next/look/*.mp4) before the edit. Look at the clips before the machine goes.
set -euo pipefail
H="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; WWW="$1"; OUT="$2"; LET="$3"; MARK="$4"; W="${5:-1080}"; S="$H/../scripts/next"; export CLIP_PROFILE=calm-hd
for x in pixel:or-pixel-83 listen:or-listen-212763; do n="${x#*:}"; d="$OUT/$n"
  [ -n "${EDIT_ONLY:-}" ] || node "$H/shootbeat.mjs" "$WWW" "$S/$n.json" "$d" --width "$W" --closer 1.7
  ffmpeg -v error -y -framerate 60 -i "$d/main/%05d.jpg" -vf format=yuv420p -c:v libx264 -preset veryfast -crf 12 "$d/main.mp4"
  [ -f "$S/look/$n.mp4" ] || ffmpeg -v error -y -i "$d/main.mp4" -vf scale=54:96:flags=area -c:v libx264 -pix_fmt yuv444p -crf 14 "$S/look/$n.mp4"
  python3 -I "$H/../cloud/same-as-rough.py" "$d/main.mp4" "$S/look/$n.mp4" "$d/look.json"
  python3 "$H/editbeat.py" "${x%%:*}" "$d" "$S/$n.json" "$OUT/$n.mp4" --lettering "$LET" --mark "$MARK"
done
