#!/usr/bin/env bash
# From the repository root, with Blender 4.3 and ImageMagick 6.
set -euo pipefail
mkdir -p www/assets/hero
blender -b -P _art/hero/render.py
for part in frame rail orb; do
  pixels=512
  if [ "$part" = orb ]; then pixels=256; fi
  convert "renders/$part.png" -filter Lanczos -resize "${pixels}x${pixels}" -strip -quality 94 -define webp:method=6 "www/assets/hero/$part.webp"
done
