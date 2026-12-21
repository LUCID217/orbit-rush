#!/usr/bin/env bash
# Planets chain, one clip: film (skips takes already filmed), splice, beat check, copy out. usage: ship.sh NN
set -u
cd "/c/Users/eugen/Documents/Claude/Orbit Rush/output/clip-calm-hd"
NN=$1; i=$((10#$NN - 1)); D=output/planets-chain/c$NN; SHOTS=/c/Users/eugen/Documents/Claude/_manager/shots/or-planets-chain
LOOKS=$(node -e "const c=require('./tools/clips/planets/combos.json').clips[$i];console.log(c.looks.map(l=>l.join(':')).join(' '))")
HOOK=$(node -e "console.log(require('./tools/clips/planets/combos.json').clips[$i].hook)")
CLIP_PROFILE=calm-hd CLIP_GPU=headless node tools/clips/planets/film.mjs tools/clips/scripts/planets/or-planets-chain-$NN.json $D $LOOKS || { echo "FILM FAILED $NN"; exit 3; }
python tools/clips/planets/splice.py $D $D/or-planets-chain-${NN}_EN.mp4 $D/or-planets-chain-${NN}_clean.mp4 ../wt-film-planets/www/assets/catalog/skins --hook "$HOOK" --planets 21 --worlds 17 > $D/splice.out || { echo "SPLICE FAILED $NN"; exit 4; }
HOLDS=$(python -c "import json;print(','.join(str(h) for h in json.load(open('$D/or-planets-chain-${NN}_EN.json'))['holds_s']))")
CTA=$(python -c "import json;print(json.load(open('$D/or-planets-chain-${NN}_EN.json'))['cta_frames']/60)")
python tools/clips/beatcheck.py $D/or-planets-chain-${NN}_EN.mp4 $D/or-planets-chain-${NN}_beatgrid.jpg --cta $CTA --holds $HOLDS > $D/beatcheck.txt; echo "beatcheck exit $?"
tail -6 $D/beatcheck.txt
grep -h "repeated" $D/take-*/log.json 2>/dev/null | head -0
mkdir -p $SHOTS
cp $D/or-planets-chain-${NN}_EN.mp4 $D/or-planets-chain-${NN}_clean.mp4 $D/or-planets-chain-${NN}_beatgrid.jpg $D/or-planets-chain-${NN}_EN.beats.txt $SHOTS/
echo "SHIPPED $NN"
