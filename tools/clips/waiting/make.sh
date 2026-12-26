#!/usr/bin/env bash
# Waiting series, one clip from waiting.json (job 261222-1435): script (once), film the 5 looks (skips takes already
# filmed), splice, board layer + chime + pill, beat check, repeated-frame count, phone-size sheet, copy out.
# usage: bash tools/clips/waiting/make.sh <flight|dentist|school|smoko>
# Before a new seed: check the strip band (strip_y in waiting.json) is clear of the rings on that seed's frames.
set -u
cd "/c/Users/eugen/Documents/Claude/Orbit Rush/output/clip-calm-hd"
ID=$1; CFG=tools/clips/waiting/waiting.json; D=output/waiting/$ID; B=or-waiting-$ID
OUT=/c/Users/eugen/Documents/Claude/_manager/shots/or-waiting
SEED=$(node -e "console.log(require('./$CFG').clips['$ID'].seed)")
LOOKS=$(node -e "console.log(require('./$CFG').clips['$ID'].looks.join(' '))")
SC=tools/clips/scripts/waiting/$B-01.json
mkdir -p $D $OUT
if [ ! -f $SC ]; then
  node tools/clips/planets/plan.mjs --out output/waiting/all-picks.json > /dev/null
  python -c "import json;p=json.load(open('output/waiting/all-picks.json'));q=[x for x in p['picks'] if x['seed']==$SEED];assert q,'seed $SEED has no 11-landing window';json.dump({'tier':p['tier'],'picks':q},open('$D/picks.json','w'))" || exit 2
  node tools/clips/planets/mkscript.mjs $D/picks.json --dir tools/clips/scripts/waiting --prefix $B || { echo "SCRIPT FAILED"; exit 2; }
fi
CLIP_PROFILE=calm-hd CLIP_GPU=headless node tools/clips/planets/film.mjs $SC $D $LOOKS > $D/film.log 2>&1 || { echo "FILM FAILED (see $D/film.log)"; exit 3; }
TAIL=$(node -e "console.log(require('./$CFG').defaults.tail)"); LINE=$(node -e "console.log(require('./$CFG').defaults.card_line)")
python tools/clips/planets/splice.py $D $D/_base.mp4 - ../wt-film-planets/www/assets/catalog/skins --hook "" --tail $TAIL --card-line "$LINE" --planets 21 --worlds 17 > $D/splice.out 2>&1 || { echo "SPLICE FAILED"; exit 4; }
[ -f output/waiting/EN_pill.png ] || cp output/clips/or-newlook-v3/_overlays/EN_pill.png output/waiting/
python tools/clips/waiting/board.py $D $D/_base.json $ID $D/${B}_EN.mp4 --pill output/waiting/EN_pill.png --clean $D/${B}_clean.mp4 || { echo "BOARD FAILED"; exit 5; }
HOLDS=$(python -c "import json;print(','.join(str(h) for h in json.load(open('$D/_base.json'))['holds_s']))")
python tools/clips/beatcheck.py $D/${B}_EN.mp4 $D/${B}_beatgrid.jpg --cta 0.9 --holds $HOLDS > $D/beatcheck.txt; echo "beatcheck exit $?"; tail -5 $D/beatcheck.txt
PLAY=$(python -c "import json;print(json.load(open('$D/_base.json'))['play_frames'])")
echo "repeated before end card: $(ffmpeg -v error -i $D/${B}_EN.mp4 -map 0:v -vf trim=end_frame=$PLAY -f framemd5 - | grep -v '^#' | awk -F, '{h=$6; if (h==p) n++; p=h} END {print n+0}')"
mkdir -p $D/chk
python - "$D" "$B" <<'EOF'
import sys, json, subprocess
from PIL import Image, ImageDraw, ImageFont
D, B = sys.argv[1:3]; bj = json.load(open(f"{D}/{B}_EN.board.json")); ch = bj["changes_s"]
ts = [(0.0, "0.0 s"), (1.3, "1.3 s"), (ch[1] + 0.3, "pivot 2"), (ch[3] + 0.3, "payoff"), (ch[4] + 0.4, "then"), (bj["play_frames"] / 60 + 0.45, "end card")]
s = Image.new("RGB", (370 * 6, 670), (20, 20, 20)); d = ImageDraw.Draw(s); f = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 18)
for i, (t, l) in enumerate(ts):
    n = round(t * 60); p = f"{D}/chk/k{n}.png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{D}/{B}_EN.mp4", "-vf", f"select=eq(n\\,{n})", "-frames:v", "1", p], check=True)
    s.paste(Image.open(p).resize((360, 640), Image.LANCZOS), (i * 370, 0)); d.text((i * 370 + 6, 645), f"{t:.1f} s {l}", font=f, fill=(255, 255, 255))
s.save(f"{D}/{B}_360.jpg", quality=90)
EOF
cp $D/${B}_EN.mp4 $D/${B}_clean.mp4 $D/${B}_beatgrid.jpg $D/${B}_360.jpg $OUT/; cp $D/${B}_EN.beats.txt $OUT/$B.beats.txt; cp $D/beatcheck.txt $OUT/$B.beatcheck.txt
echo "SHIPPED $ID -> $OUT (look at ${B}_360.jpg: the strip must not cover a ring)"
