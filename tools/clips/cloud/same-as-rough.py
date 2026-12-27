#!/usr/bin/env python3
"""Every picture of a film against the same picture of the approved rough. No extra packages, only ffmpeg.
  same-as-rough.py <film> <rough or small reference> [<out.json>]     exit 0 the same show, 1 something is drawn wrong, 2 can't compare
Both are shrunk to 54x96. A spot counts as wrong when its colour lies outside everything the rough shows within 2 spots of it (40 pixels
of the real film, so screen shake and drifting sparks pass) by more than 40 of 255. A picture fails with over 1% of its spots wrong;
the film fails on 3 or more such pictures, or one with over 6%. Why: 27 Dec 2026, a rented card drew yellow blocks over or-next-380
from picture 35 on, and size, count, black and repeat checks all passed it."""
import json, subprocess, sys
W, H, R, OFF, BAD, WORST, MANY = 54, 96, 2, 40, 1.0, 6.0, 3
def small(f):
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-an", "-vf", f"scale={W}:{H}:flags=area,format=rgb24", "-fps_mode", "passthrough", "-f", "rawvideo", "-"], capture_output=True)
    n = W * H * 3
    if p.returncode or p.stderr or not p.stdout or len(p.stdout) % n: print("can't read", f, p.stderr.decode()[:200]); sys.exit(2)
    return [p.stdout[i:i + n] for i in range(0, len(p.stdout), n)]
def spread(ch, pick):   # smallest or largest value within R spots, rows then columns
    rows = [ch[y * W:(y + 1) * W] for y in range(H)]
    rows = [[pick(r[max(0, x - R):x + R + 1]) for x in range(W)] for r in rows]
    return [v for y in range(H) for v in map(pick, zip(*rows[max(0, y - R):y + R + 1]))]
def wrong(a, b):
    out = bytearray(W * H)
    for c in range(3):
        q = b[c::3]
        for i, (v, lo, hi) in enumerate(zip(a[c::3], spread(q, min), spread(q, max))):
            if v < lo - OFF or v > hi + OFF: out[i] = 1
    return 100 * sum(out) / (W * H)
if __name__ == "__main__":
    a, b = small(sys.argv[1]), small(sys.argv[2])
    if len(a) != len(b): print(f"{len(a)} pictures, the rough has {len(b)}"); sys.exit(1)
    w = [round(wrong(x, y), 2) for x, y in zip(a, b)]; bad = [i for i, v in enumerate(w) if v > BAD]; top = sorted(range(len(w)), key=lambda i: -w[i])[:5]
    ok = len(bad) < MANY and max(w) <= WORST
    if len(sys.argv) > 3: json.dump(dict(ok=ok, wrong_percent=w, worst=top), open(sys.argv[3], "w"))
    print(("same as the rough" if ok else "DRAWN WRONG") + f": {len(bad)} of {len(w)} pictures off (first {bad[0] if bad else '-'}), worst " + ", ".join(f"{w[i]}% at {i}" for i in top)); sys.exit(0 if ok else 1)
