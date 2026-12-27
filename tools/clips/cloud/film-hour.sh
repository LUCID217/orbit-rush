#!/usr/bin/env bash
# Orbit Rush: the one-hour filming test on a rented Linux machine with an NVIDIA card. One command, no input:
#   git clone --depth 1 -b film/linux-gpu https://github.com/LUCID217/orbit-rush /workspace/or-film
#   nohup bash /workspace/or-film/tools/clips/cloud/film-hour.sh > /workspace/film-hour.log 2>&1 &
# Does: install, prove the card, film A (Flight delayed), film B one after another, then B side by side, check every
# film. Writes, in $FILM_ROOT (default /workspace/film-hour):
#   results.json   rewritten after every step, so a stopped run still tells its story
#   films/         finished films, strips        logs/  one log per step
#   FINISHED       written last, always (one line: ok | partial | two-failures | no-nvidia | setup-failed | hard-stop)
# One take per film, no retries. A failed film is logged and skipped; the second failure ends the run. The script stops
# itself at 50 minutes. It sends nothing anywhere, holds no secrets and does NOT delete the machine.
# Rehearsal without a card (CPU drawing, never for a finished film):  film-hour.sh --software
# Options: --only 01,02   some of B    --no-a   --no-side   --minutes 50   --no-install (tools are already here)
# --takes or-next-565,or-next-380  clean scripted takes of the live game instead of A and B (cloud/film-next.sh sets this up)
# The machine must be created with NVIDIA_DRIVER_CAPABILITIES=all (graphics, not just compute). 40 GB disk or more.
set -uo pipefail
SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/film-hour.sh"
ARGS=("$@"); SOFT=0; ONLY="01,02,03,04,05,06"; DO_A=1; DO_SIDE=1; MIN=50; INSTALL=1; TAKES=""; WIDTH=1080
while [ $# -gt 0 ]; do case "$1" in
  --software) SOFT=1;; --only) ONLY="$2"; shift;; --no-a) DO_A=0;; --no-side) DO_SIDE=0;; --minutes) MIN="$2"; shift;; --no-install) INSTALL=0;;
  --takes) TAKES="$2"; DO_A=0; DO_SIDE=0; shift;; --width) WIDTH="$2"; shift;;
  *) echo "unknown option $1"; exit 2;; esac; shift; done
if [ -z "${FILM_ROOT:-}" ]; then [ -d /workspace ] && FILM_ROOT=/workspace/film-hour || FILM_ROOT="$HOME/film-hour"; fi
export FILM_ROOT; R="$FILM_ROOT"

# ── outer shell: the hard stop and the finished marker ──────────────────────────────────────────
if [ -z "${FILM_INNER:-}" ]; then
  rm -rf "$R/work" "$R/films" "$R/logs" "$R/results.json" "$R/FINISHED" "$R/state"; mkdir -p "$R/work" "$R/films" "$R/logs" "$R/state"
  export FILM_T0; FILM_T0="$(date +%s)"
  FILM_INNER=1 timeout --signal=TERM --kill-after=20 "$((MIN * 60))" bash "$SELF" "${ARGS[@]}"; RC=$?
  # nothing of this run stays behind: only its own node, ffmpeg and python, never a shell someone is watching from
  pkill -TERM -f "^([^ ]*/)?(node|ffmpeg|python3) .*$R/(work|tools|state)" 2>/dev/null
  case $RC in 0) S=ok;; 3) S=partial;; 4) S=two-failures;; 42) S=no-nvidia;; 5) S=setup-failed;; 124|137|143) S=hard-stop;; *) S="error-$RC";; esac
  echo "$S" > "$R/state/status"
  NODE="$(command -v "$R/tools/node/bin/node" || command -v node || true)"
  [ -n "$NODE" ] && "$NODE" "$(dirname "$SELF")/results.mjs" "$R" "$S"
  echo "$S $(date -u +%FT%TZ) after $((($(date +%s) - FILM_T0) / 60)) min" > "$R/FINISHED"
  echo "== FINISHED: $(cat "$R/FINISHED")"; exit $RC
fi

# ── pinned versions ─────────────────────────────────────────────────────────────────────────────
PLAYWRIGHT=1.63.0            # brings Chrome Headless Shell 153.0.8010.12 (build 1243)
LIVE_COMMIT=90bd5f8d8ef72a943af93aa1b081f8972e29cced   # what --takes film: the live game (b3df47e) with the new in-play lettering (PR #16), same rules
B_COMMIT=868d43f685f6a97aa791009e3705ae8f2cfa3219    # the build or-newlook-v3-01..06 were staged on
A_COMMIT=63d49d7d086742ed37bf3dcc0e57e87cb8217e4b    # the planets build, "Flight delayed" was staged on it
NPM=https://registry.npmjs.org
PINNED=(  # name | address | sha256
 "node.whl|https://files.pythonhosted.org/packages/3e/c5/8befacf4190e03babbae54cb0809fb1a76e1600ec3967ab8ee9f8fc85b65/nodejs_wheel_binaries-22.20.0-py2.py3-none-manylinux_2_17_x86_64.manylinux2014_x86_64.whl|b5c500aa4dc046333ecb0a80f183e069e5c30ce637f1c1a37166b2c0b642dc21"
 "playwright.tgz|$NPM/playwright/-/playwright-$PLAYWRIGHT.tgz|195a5ee9bfed7c6e9c03965950e32e5e4dbedaa02e740e5a530eb4b87dae050c"
 "playwright-core.tgz|$NPM/playwright-core/-/playwright-core-$PLAYWRIGHT.tgz|208593d4e1bcd8f8fe5f869cad1cc332dc7f1d70dc1d58c102dc3ac36e30f26c"
 "open-sans.tgz|$NPM/@expo-google-fonts/open-sans/-/open-sans-0.4.2.tgz|95d4fdbbb2862c4cc05dff55212730394d9af312b685cab740811c1ce7c4e5be"
 "inter.tgz|$NPM/@expo-google-fonts/inter/-/inter-0.4.3.tgz|ce7557da2ece87820d79ca4dc58d6f34765d00292361c303e8311acd3eba8884"
 "archivo-black.tgz|$NPM/@expo-google-fonts/archivo-black/-/archivo-black-0.4.1.tgz|4bb37f397dc92a237e632d01a5414abd84fa2bb2b6e0a608ffb777542672e3be"
)
KIT="$(dirname "$SELF")/.."; KIT="$(cd "$KIT" && pwd)"; REPO="$(cd "$KIT/../.." && pwd)"; CLOUD="$KIT/cloud"; T="$R/tools"; W="$R/work"
say() { echo "== $(date -u +%H:%M:%S) +$((($(date +%s) - FILM_T0) / 60))m $*"; }
mark() { echo "$1 $(($(date +%s) - FILM_T0))" >> "$R/state/marks"; }     # step name, seconds since the start
left() { echo $((MIN * 60 - ($(date +%s) - FILM_T0))); }
report() { node "$CLOUD/results.mjs" "$R" running; }
setup_failed() { say "SETUP FAILED: $*"; echo "$*" > "$R/state/why"; exit 5; }
SUDO=""; [ "$(id -u)" = 0 ] || SUDO="sudo"

# ── 1. install ──────────────────────────────────────────────────────────────────────────────────
mark install
FREE=$(df -BG --output=avail "$R" | tail -1 | tr -dc 0-9); say "free disk ${FREE} GB"; NEED=25; [ -n "$TAKES" ] && NEED=6; [ "$FREE" -ge $NEED ] || setup_failed "only ${FREE} GB free, need $NEED"
if [ $INSTALL = 1 ]; then
  say "system packages"
  export DEBIAN_FRONTEND=noninteractive
  # the browser's libraries, plus the vendor-neutral GL/Vulkan loaders and X libraries the NVIDIA driver files link to
  ASOUND=libasound2; apt-cache show libasound2t64 >/dev/null 2>&1 && ASOUND=libasound2t64
  { timeout 240 $SUDO apt-get -o Acquire::Retries=3 update && [ -n "$(apt-cache policy libasound2t64 2>/dev/null | grep Candidate)" ] && ASOUND=libasound2t64
    timeout 420 $SUDO apt-get -o Acquire::Retries=3 install -y --no-install-recommends ca-certificates curl git unzip xz-utils ffmpeg python3 python3-pil fontconfig \
      fonts-noto-color-emoji fonts-dejavu-core fonts-liberation-sans-narrow libvulkan1 libegl1 libglx0 libgl1 libopengl0 libgles2 libglvnd0 libx11-6 libxext6 libx11-xcb1 libxcb1 \
      libnss3 libnspr4 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libatspi2.0-0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libxkbcommon0 libcairo2 libpango-1.0-0 $ASOUND
  } > "$R/logs/apt.log" 2>&1 || setup_failed "apt, see logs/apt.log"
fi
for c in curl git unzip ffmpeg ffprobe python3 fc-match; do command -v $c >/dev/null || setup_failed "$c is missing"; done
say "pinned tools"
mkdir -p "$T/dl" "$T/node/bin" "$T/node_modules/playwright" "$T/node_modules/playwright-core" "$T/fonts"
for line in "${PINNED[@]}"; do IFS='|' read -r n u h <<< "$line"
  [ -f "$T/dl/$n" ] && echo "$h  $T/dl/$n" | sha256sum -c --quiet 2>/dev/null && continue
  curl -fsSL --retry 3 --connect-timeout 20 --max-time 180 -o "$T/dl/$n" "$u" || setup_failed "download $n"
  echo "$h  $T/dl/$n" | sha256sum -c --quiet || setup_failed "$n is not the pinned file"
done
unzip -oqj "$T/dl/node.whl" nodejs_wheel/bin/node -d "$T/node/bin" && chmod +x "$T/node/bin/node" || setup_failed "node"
tar xzf "$T/dl/playwright.tgz" -C "$T/node_modules/playwright" --strip-components=1 && tar xzf "$T/dl/playwright-core.tgz" -C "$T/node_modules/playwright-core" --strip-components=1 || setup_failed "playwright"
tar xzf "$T/dl/open-sans.tgz" -C "$T/fonts" --wildcards --strip-components=2 'package/[4-8]*/OpenSans_[4-8]00[A-Za-z]*.ttf' && tar xzf "$T/dl/archivo-black.tgz" -C "$T/fonts" --wildcards --strip-components=2 '*.ttf' && tar xzf "$T/dl/inter.tgz" -C "$T/fonts" --wildcards --strip-components=2 'package/[4-9]*/Inter_[4-9]00[A-Za-z]*.ttf' || setup_failed "fonts"
rm -f "$T"/fonts/*Italic*
export PATH="$T/node/bin:$PATH" NODE_PATH="$T/node_modules"
STAND="Open Sans"; [ -n "$TAKES" ] && STAND=Inter      # the live takes were approved with Inter in the game's words
# the game and the kit ask for Segoe UI (Windows). It can't be shipped: Open Sans (nearest free shapes, up to ExtraBold) stands in
cat > "$T/fonts.conf" <<EOF
<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig>
<include ignore_missing="yes">/etc/fonts/fonts.conf</include><dir>$T/fonts</dir><cachedir>$T/fontcache</cachedir>
$(for f in "Segoe UI" "Segoe UI Variable Display" "Inter" "system-ui"; do echo "<match target=\"pattern\"><test name=\"family\"><string>$f</string></test><edit name=\"family\" mode=\"assign\" binding=\"same\"><string>$STAND</string></edit></match>"; done)
</fontconfig>
EOF
export FONTCONFIG_FILE="$T/fonts.conf"; fc-cache -f > /dev/null 2>&1
case "$(fc-match 'Segoe UI:weight=210')" in *OpenSans*ExtraBold*|*Inter*Black*) ;; *) setup_failed "text font: $(fc-match 'Segoe UI:weight=210')";; esac
export FILM_FONT_BLACK="$T/fonts/ArchivoBlack_400Regular.ttf" FILM_FONT_BOLD="$T/fonts/OpenSans_700Bold.ttf" CLIP_FONT="$T/fonts/OpenSans_700Bold.ttf"
FILM_FONT_NARROW="$(find /usr/share/fonts -name LiberationSansNarrow-Bold.ttf | head -1)"; export FILM_FONT_NARROW   # A's departures board, same font as the laptop
[ -n "$FILM_FONT_NARROW" ] || setup_failed "Liberation Sans Narrow is missing"
if [ -z "${FILM_BROWSERS:-}" ]; then
  say "browser"; export PLAYWRIGHT_BROWSERS_PATH="$T/browsers"
  timeout 300 node "$T/node_modules/playwright/cli.js" install chromium-headless-shell > "$R/logs/browser.log" 2>&1 || setup_failed "browser download, see logs/browser.log"
else export PLAYWRIGHT_BROWSERS_PATH="$FILM_BROWSERS"; fi
say "game builds"
build() { [ -d "$W/$1/www" ] || { { git -C "$REPO" cat-file -e "$2^{commit}" 2>/dev/null || git -C "$REPO" fetch -q --depth 1 origin "$2"; } && git -C "$REPO" archive --prefix="$1/" "$2" www | tar x -C "$W"; }; [ -f "$W/$1/www/index.html" ]; }
if [ -n "$TAKES" ]; then build game-live $LIVE_COMMIT > "$R/logs/git.log" 2>&1 || setup_failed "game build $LIVE_COMMIT"; else
build game-b $B_COMMIT > "$R/logs/git.log" 2>&1 || setup_failed "game build $B_COMMIT"
build game-a $A_COMMIT >> "$R/logs/git.log" 2>&1 || setup_failed "game build $A_COMMIT"; fi

# how many processors this container may really use (nproc shows the whole host)
CPUS=$(nproc); if [ -r /sys/fs/cgroup/cpu.max ]; then read -r q p < /sys/fs/cgroup/cpu.max; [ "$q" != max ] && CPUS=$((q / p)); elif [ -r /sys/fs/cgroup/cpu/cpu.cfs_quota_us ]; then q=$(cat /sys/fs/cgroup/cpu/cpu.cfs_quota_us); [ "$q" -gt 0 ] && CPUS=$((q / $(cat /sys/fs/cgroup/cpu/cpu.cfs_period_us))); fi
[ "$CPUS" -ge 1 ] || CPUS=1
export CLIP_PROFILE=calm-hd CLIP_FPS=60 CLIP_LEN=12 CLIP_ONE_TAKE=1 CLIP_FRAME_TIMEOUT_MS=30000
# the save's "today" must not change while a take plays: put the clock's zone where it is about noon now
H=$((10#$(date -u +%H))); O=$((12 - H)); [ $O -ge 0 ] && export TZ="Etc/GMT-$O" || export TZ="Etc/GMT+$((-O))"
{ echo "node $(node -v)"; ffmpeg -version | head -1; echo "playwright $PLAYWRIGHT"; . /etc/os-release; echo "$PRETTY_NAME"; echo "cpus $CPUS (host $(nproc))"; free -g | sed -n 2p; echo "kit $(git -C "$REPO" rev-parse --short HEAD)"; } > "$R/state/machine"
cat "$R/state/machine"

# ── 2. prove the card ───────────────────────────────────────────────────────────────────────────
mark prove
ICDS=()
nvidia_files() {   # find or write the two small files that point the loaders at the NVIDIA driver
  mkdir -p "$T/icd"; ICDS=()
  for l in libGLX_nvidia.so.0 libEGL_nvidia.so.0; do ldconfig -p | grep -q "$l" || continue
    echo "{\"file_format_version\":\"1.0.0\",\"ICD\":{\"library_path\":\"$l\",\"api_version\":\"1.3.0\"}}" > "$T/icd/$l.json"; ICDS+=("$T/icd/$l.json"); done
  if ldconfig -p | grep -q libEGL_nvidia.so.0; then echo '{"file_format_version":"1.0.0","ICD":{"library_path":"libEGL_nvidia.so.0"}}' > "$T/icd/egl_nvidia.json"; export __EGL_VENDOR_LIBRARY_FILENAMES="$T/icd/egl_nvidia.json"; fi
}
prove() { node "$CLOUD/prove-gpu.mjs" "$R/state/gpu.json" "${ICDS[@]}" 2>&1 | tee -a "$R/logs/gpu.log"; return "${PIPESTATUS[0]}"; }
if [ $SOFT = 1 ]; then
  export CLIP_GPU=software; say "REHEARSAL: drawing on the CPU"; prove || exit 42
else
  export CLIP_GPU=headless
  nvidia-smi > "$R/logs/nvidia-smi.log" 2>&1 || { echo "nvidia-smi does not run" > "$R/state/why"; exit 42; }
  V="$(nvidia-smi --query-gpu=driver_version --format=csv,noheader | head -1 | tr -d ' ')"; say "$(nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv,noheader | head -1)"
  nvidia_files
  if ! prove; then
    # the usual reason: the container was given the compute half of the driver only. Fetch NVIDIA's own package of the
    # SAME version and add the missing graphics files (no kernel part, nothing already there is replaced). Once.
    say "graphics driver files missing or unusable, adding them for $V"
    ( cd "$T/dl" && F="NVIDIA-Linux-x86_64-$V.run"
      for d in XFree86/Linux-x86_64 tesla; do curl -fsSL --retry 2 --connect-timeout 15 --max-time 200 -o "$F" "https://us.download.nvidia.com/$d/$V/$F" && break; done
      sh "$F" --check && rm -rf nv && sh "$F" --extract-only --target nv && cd nv &&
      for f in lib*.so."$V"; do [ -e "/usr/lib/x86_64-linux-gnu/$f" ] || $SUDO cp "$f" /usr/lib/x86_64-linux-gnu/; done
      cd /usr/lib/x86_64-linux-gnu && for l in GLX EGL; do $SUDO ln -sf "lib${l}_nvidia.so.$V" "lib${l}_nvidia.so.0"; done; $SUDO ldconfig ) > "$R/logs/driver.log" 2>&1
    nvidia_files
    prove || { echo "the browser can't draw on the NVIDIA card, see state/gpu.json" > "$R/state/why"; exit 42; }
  fi
  eval "$(node -e 'const p=require(process.argv[1]).pick;console.log(`export CLIP_ANGLE=${p.way}`);if(p.icd)console.log(`export VK_ICD_FILENAMES="${p.icd}" VK_DRIVER_FILES="${p.icd}"`)' "$R/state/gpu.json")"
  nvidia-smi --query-gpu=timestamp,utilization.gpu,memory.used,power.draw --format=csv -l 5 > "$R/logs/gpu-use.csv" 2>/dev/null & trap "kill $! 2>/dev/null" EXIT
fi
OV="$W/overlays"; FILM="$CLOUD/film-clip.mjs"; WEEK=or-newlook-v3
[ -n "$TAKES" ] || node "$FILM" --week $WEEK --overlays "$OV" --overlays-only > "$R/logs/overlays.log" 2>&1 || setup_failed "text pictures, see logs/overlays.log"
report

# ── films ───────────────────────────────────────────────────────────────────────────────────────
FAILS=0; BAD=""
keep() { cp -f "$1"/*_EN.mp4 "$1"/*_clean.mp4 "$1"/*_strip.jpg "$2/" 2>/dev/null; true; }
count() {  # <exit code> <name>: log a failure; the second one ends the run
  [ "$1" = 0 ] && return; if [ "$1" = 42 ]; then echo "$2: the browser left the NVIDIA card" > "$R/state/why"; exit 42; fi
  FAILS=$((FAILS + 1)); BAD="$BAD $2"; say "FAILED $2 (failure $FAILS)"
  if [ $FAILS -ge 2 ]; then echo "two failures:$BAD" > "$R/state/why"; report; exit 4; fi; }
LIMIT=300; [ $SOFT = 1 ] && LIMIT=1500        # longest one film may take, seconds
one() { timeout --kill-after=10 $LIMIT node "$FILM" --week $WEEK --nn "$1" --www "$W/game-b/www" --overlays "$OV" --out "$W/$2/$1" > "$R/logs/$2-$1.log" 2>&1; }

if [ -n "$TAKES" ]; then      # clean takes: one after another, one go each
  mark takes
  for n in ${TAKES//,/ }; do say "take $n"; timeout --kill-after=10 $((LIMIT * 2)) node "$CLOUD/film-take.mjs" "$W/game-live/www" "$KIT/scripts/next/$n.json" "$W/takes/$n" --width $WIDTH > "$R/logs/take-$n.log" 2>&1; rc=$?
    tail -1 "$R/logs/take-$n.log"; D="$R/films"; [ $rc = 0 ] || D="$R/films/FAILED"; mkdir -p "$D"; cp -rf "$W/takes/$n/$n.layers" "$W/takes/$n/${n}_strip.jpg" "$D/" 2>/dev/null; count $rc "$n"; report; done
  ( cd "$R/films" && find . -type f ! -name films.sha256 -exec sha256sum {} + > films.sha256 ); mark end; [ $FAILS = 0 ] && exit 0; exit 3
fi
A="$CLOUD/film-a.sh"
if [ $DO_A = 1 ] && [ -f "$A" ]; then
  mark a; say "A: Flight delayed, English, seed 83"; mkdir -p "$R/films/a"
  export FILM_CPUS=$CPUS
  timeout --kill-after=10 $((LIMIT * 2)) bash "$A" "$W/game-a/www" "$W/a" "$OV/EN_pill.png" > "$R/logs/a.log" 2>&1; rc=$?
  keep "$W/a" "$R/films/a"; count $rc A; report
elif [ $DO_A = 1 ]; then say "A: NOT READY, its code is not in this branch"; echo "A not ready" > "$R/state/a-missing"; fi

mark b-alone; mkdir -p "$R/films/b-alone"
export CLIP_FF_THREADS=$((CPUS > 16 ? 16 : CPUS))
for n in ${ONLY//,/ }; do
  [ $SOFT = 1 ] || [ "$(left)" -gt 420 ] || { say "no time left to start $n"; echo "$n not started, out of time" >> "$R/state/skipped"; continue; }
  say "B $n alone"; one "$n" alone; rc=$?; tail -1 "$R/logs/alone-$n.log"; keep "$W/alone/$n" "$R/films/b-alone"; count $rc "$n"; report
done

if [ $DO_SIDE = 1 ]; then
  if [ $SOFT = 0 ] && [ "$(left)" -lt 480 ]; then say "no time left for side by side"; echo "side by side not started, out of time" >> "$R/state/skipped"
  else
    TODO=(); for n in ${ONLY//,/ }; do [[ " $BAD " == *" $n "* ]] || TODO+=("$n"); done
    K=$((CPUS / 2)); [ $K -lt 2 ] && K=2; [ $K -gt ${#TODO[@]} ] && K=${#TODO[@]}
    export CLIP_FF_THREADS=$((CPUS / K > 0 ? CPUS / K : 1))
    echo "$K" > "$R/state/side"; mark b-side; mkdir -p "$R/films/b-side"; say "B side by side, $K at once"
    slot() { local i; for ((i = $1; i < ${#TODO[@]}; i += K)); do one "${TODO[$i]}" side; echo $? > "$W/side/${TODO[$i]}.rc"; done; }
    mkdir -p "$W/side"; PIDS=(); for ((s = 0; s < K; s++)); do slot $s & PIDS+=($!); done; wait "${PIDS[@]}"
    mark b-side-end
    for n in "${TODO[@]}"; do tail -1 "$R/logs/side-$n.log"; keep "$W/side/$n" "$R/films/b-side"; done
    for n in "${TODO[@]}"; do count "$(cat "$W/side/$n.rc" 2>/dev/null || echo 1)" "$n-side"; done
  fi
fi
mark end; [ $FAILS = 0 ] && [ ! -e "$R/state/skipped" ] && [ ! -e "$R/state/a-missing" ] && exit 0; exit 3
