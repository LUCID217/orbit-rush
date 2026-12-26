"""Beat check (job 261221-0720): is every 100 ms of a clip alive?
Activity = mean absolute difference from the previous frame on a 135x240 grey copy (ffmpeg scale flags=area,
the same box filter as OpenCV INTER_AREA; no numpy/cv2 needed), averaged per 100 ms (6 frames at 60 fps).
Rules (job 261221-1425): (a) first slice >= 0.5 and some slice >= 3.0 within the first 0.6 s; (b) before the
CTA, no slice under 0.1 (a frozen frame) and no run longer than 800 ms with activity < 1.0 (--low-run-ms; an orbit wait
reads 0.5-0.9, so a normal wait passes); (c) removed (no SUPER timing rule); (d) every CTA slice >= 1.0;
(e) with --holds (seconds each look is on screen, from the splice's .json): every look >= 1.2 s. Writes a 10-column grid of 100 ms thumbnails labelled time + activity
(green >= 3, amber 1-3, red < 1). Low reading/text moments are reported with timestamps, never hidden.
usage: python beatcheck.py clip.mp4 grid.jpg --cta <s from the end> [--holds 1.6,1.3,...] [--low-run-ms 800] [--super <s>] [--fps 60]"""
import sys, os, subprocess, json, argparse
from PIL import Image, ImageDraw, ImageFont
ap = argparse.ArgumentParser(); ap.add_argument("clip"); ap.add_argument("grid")
ap.add_argument("--super", type=float, default=None); ap.add_argument("--cta", type=float, required=True); ap.add_argument("--fps", type=int, default=60)
ap.add_argument("--holds", default=None); ap.add_argument("--low-run-ms", type=int, default=800)
a = ap.parse_args(); W, H, N = 135, 240, a.fps // 10
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", a.clip, "-vf", f"scale={W}:{H}:flags=area,format=gray", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
fs = W * H; frames = [raw[i:i + fs] for i in range(0, len(raw) - fs + 1, fs)]
diff = [0.0] + [sum(abs(x - y) for x, y in zip(frames[i], frames[i - 1])) / fs for i in range(1, len(frames))]
# frame 0 has no previous frame: the first slice averages frames 1..N-1 (not a zero for frame 0)
sl = [(sum(diff[1:N]) / (N - 1)) if i == 0 else sum(diff[i:i + N]) / len(diff[i:i + N]) for i in range(0, len(diff), N)]
dur = len(frames) / a.fps; cta0 = dur - a.cta; ncta = int(round(cta0 * 10))
strip = "".join("." if v < 1 else "-" if v < 3 else "#" for v in sl)
res = {}
early = sl[:6]; pk = max(range(len(early)), key=lambda i: early[i])
res["a_open"] = (sl[0] >= 0.5 and early[pk] >= 3.0, f"first slice {sl[0]:.2f} (>= 0.5); best in 0-0.6 s {early[pk]:.2f} at {pk / 10:.1f}s (>= 3.0)")
runs, cur = [], None
for i, v in enumerate(sl[:ncta]):
    if v < 1.0: cur = cur or [i, i]; cur[1] = i
    else:
        if cur: runs.append(cur); cur = None
if cur: runs.append(cur)
long = [(r[0] / 10, (r[1] + 1) / 10) for r in runs if (r[1] - r[0] + 1) * 100 > a.low_run_ms]
frozen = [i / 10 for i, v in enumerate(sl[:ncta]) if v < 0.1]
res["b_no_frozen_no_low_run"] = (not long and not frozen, f"frozen slices: {', '.join(f'{t:.1f}s' for t in frozen) or 'none'}; low runs > {a.low_run_ms} ms: " + ("; ".join(f"{s:.1f}-{e:.1f}s" for s, e in long) or "none"))
low = [i / 10 for i, v in enumerate(sl[ncta:], ncta) if v < 1.0]
res["d_cta_slices_ge_1"] = (not low, ", ".join(f"{t:.1f}s" for t in low) or "none")
if a.holds:
    hs = [float(x) for x in a.holds.split(",")]
    res["e_every_look_ge_1.2s"] = (all(h >= 1.2 for h in hs), " / ".join(f"{h:.2f}" for h in hs) + " s")
ok = all(v[0] for v in res.values())
# grid of thumbnails
tw, th = 108, 192; cols = 10
# thumbnails in colour (the activity itself is measured on the grey copy above)
rgb = subprocess.run(["ffmpeg", "-v", "error", "-i", a.clip, "-vf", f"scale={tw}:{th}:flags=area,format=rgb24", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
cs = tw * th * 3; cframes = [rgb[i:i + cs] for i in range(0, len(rgb) - cs + 1, cs)]; rows = (len(sl) + cols - 1) // cols
grid = Image.new("RGB", (cols * tw, rows * (th + 22)), (20, 20, 20)); d = ImageDraw.Draw(grid)
font = ImageFont.truetype(os.environ.get("FILM_FONT_BOLD", "C:/Windows/Fonts/segoeuib.ttf"), 14)
for i, v in enumerate(sl):
    fi = min(len(frames) - 1, i * N + N // 2)
    t = Image.frombytes("RGB", (tw, th), cframes[min(fi, len(cframes) - 1)])
    x, y = (i % cols) * tw, (i // cols) * (th + 22); grid.paste(t, (x, y))
    col = (40, 200, 60) if v >= 3 else (230, 160, 20) if v >= 1 else (220, 40, 40)
    d.rectangle([x, y + th, x + tw - 1, y + th + 21], fill=col); d.text((x + 4, y + th + 2), f"{i / 10:.1f}s {v:.1f}", fill=(0, 0, 0), font=font)
grid.save(a.grid, quality=90)
out = {"pass": ok, "super_s": a.super, "cta_from_s": round(cta0, 2), "duration": round(dur, 3), "rules": {k: {"pass": v[0], "detail": v[1]} for k, v in res.items()}, "strip": strip, "slices": [round(v, 2) for v in sl]}
print(json.dumps(out, indent=1))
print("strip (100 ms: . <1  - 1-3  # >=3):", strip)
for k, v in res.items(): print(f"{k}: {'PASS' if v[0] else 'FAIL'} ({v[1]})")
sys.exit(0 if ok else 1)
