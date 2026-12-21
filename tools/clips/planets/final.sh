#!/usr/bin/env bash
# Planets chain final language cut (job 261221-1615): re-splice from the filmed takes with the hook, the PLAY FREE
# pill and the end card in one language, check it, copy it out. usage: final.sh NN LANG "hook text"
set -u
cd "/c/Users/eugen/Documents/Claude/Orbit Rush/output/clip-calm-hd"
NN=$1; L=$2; HOOK=$3; D=output/planets-chain/c$NN; F=output/planets-chain/_final
SHOTS=/c/Users/eugen/Documents/Claude/_manager/shots/or-planets-chain; OUT=/c/Users/eugen/Documents/Claude/_manager/shots/or-planets-chain/final
B=or-planets-chain-${NN}_${L}
mkdir -p $F $OUT
[ -f $F/${L}_pill.png ] || cp output/clips/or-newlook-v3/_overlays/${L}_pill.png $F/
python tools/clips/planets/splice.py $D $F/${B}_final.mp4 - ../wt-film-planets/www/assets/catalog/skins --hook "$HOOK" --planets 21 --worlds 17 \
  --lang $L --pill $F/${L}_pill.png > $F/$B.splice.out 2>&1 || { echo "SPLICE FAILED $NN"; exit 4; }
bash tools/clips/planets/finalcheck.sh $F/${B}_final.mp4 $SHOTS/or-planets-chain-${NN}_clean.mp4 $F/${B}_final.json $F/$B > $F/$B.check 2>&1
cat $F/$B.check
HOLDS=$(python -c "import json;print(','.join(str(h) for h in json.load(open('$F/${B}_final.json'))['holds_s']))")
CTA=$(python -c "import json;print(json.load(open('$F/${B}_final.json'))['cta_frames']/60)")
python tools/clips/beatcheck.py $F/${B}_final.mp4 $F/${B}_beatgrid.jpg --cta $CTA --holds $HOLDS > $F/$B.beat.txt; echo "beatcheck exit $?"
tail -8 $F/$B.beat.txt
cp $F/${B}_final.mp4 $OUT/; cp $F/${B}_pill.jpg $OUT/${B}_pill.jpg; cp $F/${B}_end.jpg $OUT/${B}_end.jpg
echo "SHIPPED $NN $L"
