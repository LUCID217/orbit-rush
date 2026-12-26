"""Waiting series board layer (job 261222-1435). Puts the waiting board over a spliced planets-style clip.
Reads the splice's _seq/ frames, _sound.f32 and <base>.json (pivots, play frames) and one clip of waiting.json:
  0.0 s       big board centre-top, already flipping to the opening words; a two-note synthesised chime at 0.0
  shrink_at   the board shrinks into a slim strip at strip_y (done by shrink_end)
  pivots 1-3  the strip flips to strips[0..2]; pivot 4 (the payoff look) flips to the payoff words in payoff_ink
  +then_after the strip flips to the "then" words
Each change is a ~0.2 s flip (per cell 0.13 s, staggered). The PLAY FREE pill is burnt in from pill_from to the end
card in the same encode (CRF 15). Writes <out>.beats.txt (100 ms timeline) and <out>.board.json.
usage: python board.py <clip dir> <base.json> <clip id> <out.mp4> --pill <pill.png> [--clean <clean.mp4>] [--config waiting.json]"""
import sys, os, json, glob, math, random, struct, subprocess, argparse
from PIL import Image, ImageDraw, ImageFont
ap = argparse.ArgumentParser(); ap.add_argument("dir"); ap.add_argument("base"); ap.add_argument("clip"); ap.add_argument("out")
ap.add_argument("--pill", required=True); ap.add_argument("--clean"); ap.add_argument("--config", default=os.path.join(os.path.dirname(__file__), "waiting.json"))
a = ap.parse_args()
cfg = json.load(open(a.config, encoding="utf-8")); D = cfg["defaults"]; C = cfg["clips"][a.clip]; ST = C["style"]
info = json.load(open(a.base)); FPS = 60; PLAY = info["play_frames"]; TOTAL = info["total_frames"]
seq = os.path.join(a.dir, "_seq"); outseq = os.path.join(a.dir, "_seq_words"); os.makedirs(outseq, exist_ok=True)
for x in glob.glob(outseq + "/*.png"): os.remove(x)
tup = lambda c: tuple(c) + (255,)
INK, PAY, CELL, PANEL = tup(ST["ink"]), tup(ST["payoff_ink"]), tup(ST["cell"]), tup(ST["panel"])
KIND = ST["kind"]

# --- the timeline of words: (time s, text, ink) ---
piv = info["pivots_s"]
assert len(piv) >= 4, f"needs 4 pivots, the splice has {len(piv)}"
changes = [(piv[0], C["strips"][0], INK), (piv[1], C["strips"][1], INK), (piv[2], C["strips"][2], INK),
           (piv[3], C["payoff"], PAY), (piv[3] + D["then_after"], C["then"], PAY)]
assert changes[-1][0] < PLAY / FPS - 0.5, "the 'then' words land too close to the end card"

# --- cell layout ---
def layout(text_len, max_w, cell_h):
    """cell width/height and font size so text_len cells fit max_w; letters ~0.62 of the cell height."""
    gap = max(3, cell_h // 22); cw = min(int(cell_h * 0.66), (max_w - gap * (text_len - 1)) // text_len)
    return cw, cell_h, gap
FONT = os.environ.get("FILM_FONT_NARROW") if os.environ.get("FILM_FONT_NARROW") and "Narrow" in ST["font"] else ST["font"]   # Linux: the same Liberation Sans Narrow, from its own package
def font_for(cw, ch):
    size = int(ch * 0.86)
    f = ImageFont.truetype(FONT, size)
    while size > 10 and (f.getbbox("W")[2] - f.getbbox("W")[0] > cw - 4 or f.getbbox("H")[3] - f.getbbox("H")[1] > ch * 0.66): size -= 2; f = ImageFont.truetype(FONT, size)
    return f
_cache = {}
def cell_img(ch, ink, cw, chh):
    k = (ch, ink, cw, chh)
    if k in _cache: return _cache[k]
    im = Image.new("RGBA", (cw, chh), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    r = max(3, cw // 9)
    if KIND == "flap":
        d.rounded_rectangle([0, 0, cw - 1, chh - 1], r, fill=CELL)
        d.rounded_rectangle([0, 0, cw - 1, chh // 2], r, fill=tuple(min(255, v + 6) for v in CELL[:3]) + (255,))
    elif KIND == "led":
        d.rectangle([0, 0, cw - 1, chh - 1], fill=CELL)
    else:
        d.rounded_rectangle([0, 0, cw - 1, chh - 1], r, fill=CELL)
    if ch.strip():
        f = font_for(cw, chh); bb = f.getbbox("H")      # cap height box: every letter shares one baseline
        tw = d.textlength(ch, font=f); y = (chh - (bb[3] - bb[1])) / 2 - bb[1]
        d.text(((cw - tw) / 2, y), ch, font=f, fill=ink)
    if KIND == "flap":
        d.line([0, chh // 2, cw, chh // 2], fill=tuple(ST["rule"]) + (255,), width=max(2, chh // 45))
    if KIND == "led":   # dot screen over the letters
        for yy in range(0, chh, 4): d.line([0, yy, cw, yy], fill=(0, 0, 0, 90))
    _cache[k] = im; return im

def flip_cell(a_ch, b_ch, a_ink, b_ink, p, cw, chh):
    """split-flap flip from a to b, p in 0..1 (other kinds: a quick roll)."""
    A, B = cell_img(a_ch, a_ink, cw, chh), cell_img(b_ch, b_ink, cw, chh)
    if p <= 0: return A
    if p >= 1: return B
    h2 = chh // 2; out = Image.new("RGBA", (cw, chh))
    if KIND != "flap":   # roll: old moves up and out, new comes in from below
        off = int(chh * p); out.alpha_composite(A.crop((0, off, cw, chh)), (0, 0)); out.alpha_composite(B.crop((0, 0, cw, off)), (0, chh - off)); return out
    out.alpha_composite(B.crop((0, 0, cw, h2)), (0, 0)); out.alpha_composite(A.crop((0, h2, cw, chh)), (0, h2))
    if p < 0.5:      # the old top flap folds down onto the middle
        s = 1 - 2 * p; fh = max(1, int(h2 * s)); flap = A.crop((0, 0, cw, h2)).resize((cw, fh))
        flap = Image.blend(flap, Image.new("RGBA", flap.size, (0, 0, 0, 255)), 0.35 * (1 - s)); out.alpha_composite(flap, (0, h2 - fh))
    else:            # the new bottom flap falls from the middle
        s = 2 * p - 1; fh = max(1, int(h2 * s)); flap = B.crop((0, h2, cw, chh)).resize((cw, fh))
        flap = Image.blend(flap, Image.new("RGBA", flap.size, (0, 0, 0, 255)), 0.35 * (1 - s)); out.alpha_composite(flap, (0, h2))
    return out

def board(lines_from, lines_to, ink_from, ink_to, t_since, cw, chh, gap, ncols, pad, stagger=0.006, dur=0.13):
    """a panel of len(lines) rows x ncols cells, flipping from lines_from to lines_to, t_since s after the change."""
    rows = len(lines_to); W = ncols * cw + (ncols - 1) * gap + 2 * pad; H = rows * chh + (rows - 1) * gap + 2 * pad
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, W - 1, H - 1], max(8, pad), fill=PANEL[:3] + (236,), outline=(90, 90, 96, 255) if KIND == "flap" else None, width=2)
    n = 0
    for r in range(rows):
        fa, fb = lines_from[r].center(ncols), lines_to[r].center(ncols)
        for c in range(ncols):
            p = (t_since - n * stagger) / dur; n += 1
            if fa[c] == fb[c] and ink_from == ink_to: p = 1
            im.alpha_composite(flip_cell(fa[c], fb[c], ink_from, ink_to, p, cw, chh), (pad + c * (cw + gap), pad + r * (chh + gap)))
    return im

def wrap(text, maxc):
    out, cur = [], ""
    for w in text.split():
        if cur and len(cur) + 1 + len(w) > maxc: out.append(cur); cur = w
        else: cur = (cur + " " + w).strip()
    return out + [cur]

# big opening board: words wrapped to <= 9 cells a line (two to three lines), cells 118 px high
big_lines = wrap(C["opening"], 9); BN = max(len(l) for l in big_lines); bcw, bch, bgap = layout(BN, 1000, 118)
# strip: one line, all strip texts share one cell count so the panel never jumps
SH = D["strip_h"]; spad = 9; sch = SH - 2 * spad
strip_texts = [C["opening"]] + [c[1] for c in changes]
SN = max(len(s) for s in strip_texts); scw, _, sgap = layout(SN, 1040 - 2 * spad, sch)
two_line = False
if font_for(scw, sch).getbbox("H")[3] - font_for(scw, sch).getbbox("H")[1] < 44: two_line = True   # long words: say so in the report
cap = lambda cw, ch: font_for(cw, ch).getbbox("H")[3] - font_for(cw, ch).getbbox("H")[1]
rnd = random.Random(7); junk = lambda n: "".join(rnd.choice("ABCDEFGHKLMNPRSTUVWXYZ0123456789") for _ in range(n))
big_from = [junk(BN) for _ in big_lines]
def strip_at(t):
    """the strip picture at time t (after the shrink)."""
    prev_t, prev, prev_ink = None, C["opening"], INK
    for (ct, txt, ink) in changes:
        if t < ct: break
        prev_t, last, last_ink = ct, prev, prev_ink; prev, prev_ink = txt, ink
    if prev_t is None: return board([C["opening"]], [C["opening"]], INK, INK, 9, scw, sch, sgap, SN, spad)
    return board([last], [prev], last_ink, prev_ink, t - prev_t, scw, sch, sgap, SN, spad)
def big_at(t): return board(big_from, big_lines, INK, INK, t + 0.17, bcw, bch, bgap, BN, 16, stagger=0.01, dur=0.1)   # frame 0: line 1 landed, line 2 mid-flip; all landed by 0.13 s
strip_full = strip_at(0)
SX = (1080 - strip_full.width) // 2; SY = D["strip_y"]
big0 = big_at(9); BX = (1080 - big0.width) // 2; BY = D["big_y"]
ease = lambda x: x * x * (3 - 2 * x)
def overlay_at(t):
    if t < D["shrink_at"]:
        return [(big_at(t), BX, BY, 1.0)]
    if t < D["shrink_end"]:
        k = ease((t - D["shrink_at"]) / (D["shrink_end"] - D["shrink_at"]))
        w = big0.width + (strip_full.width - big0.width) * k; h = big0.height + (strip_full.height - big0.height) * k
        x = BX + (SX - BX) * k; y = BY + (SY - BY) * k
        return [(big0.resize((int(w), int(h))), int(x), int(y), 1 - k), (strip_full.resize((int(w), int(h))), int(x), int(y), k)]
    return [(strip_at(t), SX, SY, 1.0)]
for i in range(TOTAL):
    src = os.path.join(seq, "%05d.png" % i); dst = os.path.join(outseq, "%05d.png" % i)
    if i >= PLAY: os.link(src, dst) if not os.path.exists(dst) else None; continue
    fr = Image.open(src).convert("RGBA"); t = i / FPS
    for im, x, y, al in overlay_at(t):
        if al < 1: im = im.copy(); im.putalpha(im.getchannel("A").point(lambda v: int(v * al)))
        fr.alpha_composite(im, (x, y))
    fr.convert("RGB").save(dst, compress_level=1)
# --- sound: game sound + the chime at 0.0 (two soft bell-ish notes, synthesised here) ---
sr = json.load(open(sorted(glob.glob(os.path.join(a.dir, "take-*")))[-1] + "/audio.json"))["sr"]   # the splice cut the payoff take's sound
raw = open(os.path.join(a.dir, "_sound.f32"), "rb").read(); n = len(raw) // 4
FADE = min(TOTAL / FPS, n / 2 / sr) - 0.4   # fade the sound out before the game sound runs out
smp = list(struct.unpack("<%df" % n, raw))
need = int(math.ceil(TOTAL / FPS * sr)) * 2   # the take's sound can end before the end card: pad with silence (else -shortest drops frames)
if n < need: smp += [0.0] * (need - n); n = need
for k, (hz, t0) in enumerate(zip(C["chime"], (0.0, 0.32))):
    for j in range(int(1.1 * sr)):
        tt = j / sr; env = min(1, tt / 0.008) * math.exp(-tt * 3.2)
        v = 0.16 * env * (math.sin(2 * math.pi * hz * tt) + 0.35 * math.sin(2 * math.pi * hz * 2 * tt) * math.exp(-tt * 6) + 0.12 * math.sin(2 * math.pi * hz * 3.01 * tt) * math.exp(-tt * 9))
        q = int((t0 + tt) * sr) * 2
        if q + 1 < n: smp[q] += v; smp[q + 1] += v
open(os.path.join(a.dir, "_sound_pad.f32"), "wb").write(raw + b"\0" * (need * 4 - len(raw)) if need * 4 > len(raw) else raw)
wav = os.path.join(a.dir, "_sound_chime.f32"); open(wav, "wb").write(struct.pack("<%df" % n, *smp))
pf, pe = D["pill_from"], PLAY / FPS - 0.001
if a.clean:   # the clean version (no words, no pill) from the same pictures and padded sound
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-framerate", "60", "-i", os.path.join(seq, "%05d.png"),
                    "-f", "f32le", "-ar", str(sr), "-ac", "2", "-i", os.path.join(a.dir, "_sound_pad.f32"), "-af", f"afade=t=out:st={FADE:.3f}:d=0.4",
                    "-c:v", "libx264", "-preset", "slow", "-crf", "15", "-pix_fmt", "yuv420p", "-r", "60", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", a.clean], check=True)
subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-framerate", "60", "-i", os.path.join(outseq, "%05d.png"),
                "-f", "f32le", "-ar", str(sr), "-ac", "2", "-i", wav, "-loop", "1", "-framerate", "60", "-i", a.pill, "-filter_complex",
                f"[2:v]format=rgba,fade=in:st={pf}:d=0.15:alpha=1[p];[0:v][p]overlay=enable='between(t,{pf},{pe:.3f})':shortest=1[v]",
                "-map", "[v]", "-map", "1:a", "-af", f"afade=t=out:st={FADE:.3f}:d=0.4", "-c:v", "libx264", "-preset", "slow", "-crf", "15",
                "-pix_fmt", "yuv420p", "-r", "60", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", a.out], check=True)
# --- beats file ---
marks = {}
def mark(t, s): marks.setdefault(round(t * 10), []).append(s)
mark(0, f"big board flipping to '{C['opening']}' (first frame); chime note 1"); mark(0.3, "chime note 2"); mark(0.13, "opening words landed")
mark(D["shrink_at"], "board shrinks"); mark(D["shrink_end"], f"strip in place (y {SY}-{SY + strip_full.height})")
for n_, s in enumerate(info["landings_s"]): mark(s, f"landing {n_ + 1}")
for k, c in enumerate(info["pivots_s"]): mark(c, f"PIVOT to look {k + 2}")
for (ct, txt, ink) in changes: mark(ct, f"strip flips to '{txt}'")
mark(pf, "PLAY FREE pill in"); mark(PLAY / FPS, f"end card: '{D['card_line']}'")
looks = info["looks"]; holds = info["holds_s"]
lines = [f"clip {os.path.basename(a.out)} · seed {info['seed']} · landings {len(info['landings_s'])} · looks {len(looks)} · play {PLAY / FPS:.2f} s + end card {(TOTAL - PLAY) / FPS:.2f} s = {TOTAL / FPS:.2f} s",
         "looks: " + " | ".join(f"{k + 1}. {l['planet']} / {l['shooter'] or 'classic'} / {l['world']} ({holds[k]:.2f} s)" for k, l in enumerate(looks)),
         f"strip: x {SX}-{SX + strip_full.width}, y {SY}-{SY + strip_full.height} ({strip_full.height} px), {SN} cells of {scw}x{sch}, cap height {cap(scw, sch)} px; big board y {BY}-{BY + big0.height}, cap height {cap(bcw, bch)} px", ""]
bounds = [0] + info["pivots_s"] + [PLAY / FPS]
for i in range(int(math.ceil(TOTAL / 6))):
    t = i / 10; lk = next((k for k in range(len(looks)) if bounds[k + 1] > t + 1e-9), None)
    lines.append(f"{t:4.1f}s  {'CTA' if lk is None else 'look %d' % (lk + 1):7s} {'; '.join(marks.get(i, []))}")
open(os.path.splitext(a.out)[0] + ".beats.txt", "w", encoding="utf-8").write("\n".join(lines) + "\n")
json.dump({"strip": [SX, SY, strip_full.width, strip_full.height], "strip_cap_px": cap(scw, sch), "big": [BX, BY, big0.width, big0.height],
           "changes_s": [round(c[0], 3) for c in changes], "words": [c[1] for c in changes], "two_line_needed": two_line,
           "play_frames": PLAY, "total_frames": TOTAL}, open(os.path.splitext(a.out)[0] + ".board.json", "w"), indent=1)
print("\n".join(lines[:3]))
