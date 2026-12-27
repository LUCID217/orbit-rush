#!/usr/bin/env bash
# Orbit Rush: films the next clips once, clean, on a rented Linux machine with an NVIDIA card. One command, also straight after
# Solar Surfer's film-six.sh on the same machine (own folder, own tools, nothing shared):
#   git clone --depth 1 -b film/linux-gpu https://github.com/LUCID217/orbit-rush /workspace/or-film
#   nohup bash /workspace/or-film/tools/clips/cloud/film-next.sh > /workspace/or-next.log 2>&1 &
# Takes: or-next-565 (world flip) and or-next-380 (gold burst). Same install, card proof, hard stop and rules as film-hour.sh:
# one go each, the second failure ends the run, stops itself at 20 minutes, sends nothing, doesn't delete the machine.
# Writes in $FILM_ROOT (default /workspace/or-next): films/<take>.layers/{clean.mp4,sfx.wav,mix.wav,layers.json}, films/<take>_strip.jpg,
# films/films.sha256, results.json, logs/, and FINISHED last, always.
# Each film is compared, picture by picture, with its approved rough before it may pass (film-take.mjs, same-as-rough.py). Do not delete the
# machine until FINISHED says ok, results.json says "same as the rough" for every take, and somebody has looked at the strips.
# Words and card go on afterwards with the designer's or_titles.py.
# Rehearsal on the processor: film-next.sh --software --width 216 --minutes 60 [--no-install]
set -u
if [ -z "${FILM_ROOT:-}" ]; then [ -d /workspace ] && FILM_ROOT=/workspace/or-next || FILM_ROOT="$HOME/or-next-film"; fi; export FILM_ROOT; mkdir -p "$FILM_ROOT"
exec bash "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/film-hour.sh" --takes or-next-565,or-next-380 --minutes 20 "$@"
