#!/usr/bin/env bash
# Planets chain final cut check (job 261221-1615). usage: finalcheck.sh <final.mp4> <clean.mp4> <splice json> <outprefix>
# Prints size, frames, fps, repeated frames, picture match to the clean file (PSNR of the play area between
# the hook and the pill, play frames only), and writes <outprefix>_hook.jpg (0.5 s), _pill.jpg (4.0 s),
# _end.jpg (middle of the end card) and _band.jpg (the pill band every 0.25 s from 3.0 s to the end card).
set -u
FIN=$1; CLEAN=$2; JS=$3; OUT=$4
PLAY=$(python -c "import json;print(json.load(open('$JS'))['play_frames'])")
CTA=$(python -c "import json;print(json.load(open('$JS'))['cta_frames'])")
probe() { ffprobe -v error -count_frames -select_streams v -show_entries stream=width,height,r_frame_rate,nb_read_frames -of csv=p=0 "$1"; }
echo "size_bytes $(stat -c %s "$FIN")"
echo "final $(probe "$FIN")"; echo "clean $(probe "$CLEAN")"
echo "duration $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$FIN")"
echo "repeated $(ffmpeg -v error -i "$FIN" -map 0:v -f framemd5 - | grep -v '^#' | awk -F, '{h=$6; if (h==p) n++; p=h} END {print n+0}')"
ffmpeg -hide_banner -nostats -i "$FIN" -i "$CLEAN" -filter_complex \
  "[0:v]trim=end_frame=$PLAY,crop=1080:1290:0:420[a];[1:v]trim=end_frame=$PLAY,crop=1080:1290:0:420[b];[a][b]psnr" -f null - 2>&1 | grep -o "PSNR.*" | sed 's/^/play_area_vs_clean /'
ffmpeg -v error -y -ss 0.5 -i "$FIN" -frames:v 1 -q:v 2 "${OUT}_hook.jpg"
ffmpeg -v error -y -ss 4.0 -i "$FIN" -frames:v 1 -q:v 2 "${OUT}_pill.jpg"
ffmpeg -v error -y -i "$FIN" -vf "select=eq(n\,$((PLAY + CTA / 2)))" -frames:v 1 -q:v 2 "${OUT}_end.jpg"
ffmpeg -v error -y -ss 3.0 -t $(python -c "print($PLAY/60-3.0)") -i "$FIN" -vf "fps=4,crop=1080:420:0:1500,scale=540:210,tile=4x6" -frames:v 1 -q:v 3 "${OUT}_band.jpg"
