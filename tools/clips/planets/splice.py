"""Planets chain splice (job 261221-1425). Takes filmed by planets/film.mjs (identical play, one look each).
Beats (planned on a 100 ms timeline, written to <out>.beats.txt before encoding):
  hook    clip starts LEAD frames before the window's landing 1 (shooter orbiting on frame 0, first flash < 0.6 s);
          hook text eases in over frames 0-5, full to 1.3 s, gone by 1.55 s
  anchor  look 1 holds landings 1-3; it switches at the flash peak of landing 3
  pivots  then a new look every 2 landings (3 if 2 landings would hold the look under 1.2 s), at the flash peak
  payoff  the last look (the combo list's last = the most striking) gets the last 2-3 landings, to 0.5 s past the last
  CTA     CTA_FRAMES moving end card: the planets used turning in a ring, the shooters used orbiting inside it
With fewer landings than 5 looks need, the later looks are dropped (minimum 3); a hold is never shortened.
usage: python splice.py <clip dir> <out_EN.mp4> <out_clean.mp4> <skins dir> --hook "text" --planets 21 --worlds 17
Final language cuts (job 261221-1615): --lang EN|ES|PT-BR sets the end card's words (counts from the game's own
STR words, last line from strings.json bio), --pill <PNG> burns the yellow CTA pill (make.mjs/overlay.html look,
rendered per language) from --pill-from s until the end card starts, in the same one encode as the hook.
<out_clean.mp4> "-" skips the clean file (the existing clean stays as it is).
Waiting series (job 261222-1435): --hook "" draws no hook, --card-line replaces the end card's last line."""
import sys, os, json, glob, math, shutil, subprocess, argparse
# Linux: cloud/film-hour.sh names free stand-ins for the Windows fonts; unset = the laptop's own
BLACK = os.environ.get("FILM_FONT_BLACK", "C:/Windows/Fonts/ariblk.ttf"); BOLD = os.environ.get("FILM_FONT_BOLD", "C:/Windows/Fonts/segoeuib.ttf")
from PIL import Image, ImageFilter, ImageDraw, ImageFont, ImageStat
ap = argparse.ArgumentParser(); ap.add_argument("dir"); ap.add_argument("out"); ap.add_argument("clean"); ap.add_argument("skins")
ap.add_argument("--hook", required=True); ap.add_argument("--planets", type=int, default=21); ap.add_argument("--worlds", type=int, default=17)
ap.add_argument("--lead", type=int, default=24); ap.add_argument("--cta", type=int, default=54); ap.add_argument("--tail", type=int, default=30)
ap.add_argument("--lang", default="EN", choices=["EN", "ES", "PT-BR"]); ap.add_argument("--pill"); ap.add_argument("--pill-from", type=float, default=3.0)
ap.add_argument("--card-line")
ap.add_argument("--cuts", help="picture numbers of the look changes, fixed in advance; without it the brightest of 8 pictures is picked, which can move with the renderer")
a = ap.parse_args(); G = a.dir
# end card words: the game's own STR words (looks_planets, looks_shooters, looks_worlds) in lower case; last line per language
CARD = {"EN": ("planets", "shooters", "worlds", "Play free · link in bio"),
        "ES": ("planetas", "disparadores", "mundos", "Juega gratis · enlace en el perfil"),
        "PT-BR": ("planetas", "atiradores", "mundos", "Jogue grátis · link na bio")}[a.lang]
if a.card_line: CARD = CARD[:3] + (a.card_line,)
takes = sorted(glob.glob(os.path.join(G, "take-*")))
looks = [json.load(open(os.path.join(G, "look-%s.json" % os.path.basename(t)[5:]))) for t in takes]
sc = json.load(open(os.path.join(G, "script-01.json")))
W = sc["plan"]["lands"]                 # the window's landing frames (event frame f = picture f-1)
HOLD = 72                               # 1.2 s at 60 fps
pic = lambda t, i: os.path.join(takes[t], "frames", "%05d.png" % i)
def lum(t, i): return ImageStat.Stat(Image.open(pic(t, i)).convert("L").resize((108, 192))).mean[0]
# --- plan the pivots (landing indices, 0-based) ---
piv, cur = [], 2
while len(piv) < len(takes) - 1 and cur < len(W):
    nxt = cur + 2
    if nxt < len(W) and W[nxt] - W[cur] < HOLD: nxt = cur + 3   # SUPER pace: 2 landings < 1.2 s, hold 3
    piv.append(cur)
    # the look after this pivot needs room: 2+ landings and 1.2 s before the next pivot or the end
    if nxt >= len(W) - 1: break
    cur = nxt
# the payoff (last look shown) must get the last 2-3 landings: drop pivots that leave it under 2 landings
while piv and len(W) - piv[-1] < 2: piv.pop()
NL = len(piv) + 1
assert NL >= 3, f"only {NL} looks fit {len(W)} landings"
use = list(range(NL - 1)) + [len(takes) - 1]    # dropped looks come out of the middle; the payoff stays last
S = W[0] - 1 - a.lead; E = W[-1] - 1 + a.tail
assert S >= 6, "clip start inside the run intro"
cuts = []
for j, li in enumerate(piv):
    p0 = W[li] - 1
    cand = [(lum(use[j], i) + lum(use[j + 1], i), i) for i in range(p0, p0 + 8)]
    cuts.append(max(cand)[1])
if a.cuts:
    fixed = [int(x) for x in a.cuts.split(",")]
    assert len(fixed) == len(piv) and all(W[li] - 1 <= c < W[li] + 7 for li, c in zip(piv, fixed)), f"--cuts {fixed} don't sit on the landings (picked: {cuts})"
    cuts = fixed
E = max(E, cuts[-1] + HOLD + 3 - 1)   # the payoff look also holds >= 1.2 s (the take runs 75 frames past the last landing)
bounds = [S] + cuts + [E + 1]
holds = [(bounds[k + 1] - bounds[k]) / 60 for k in range(NL)]
# --- beats file (100 ms timeline) ---
fr = lambda f: (f - S) / 60
lines = [f"clip {os.path.basename(a.out)} · seed {sc['seed']} · landings {len(W)} · looks {NL} · play {(E + 1 - S) / 60:.2f} s + CTA {a.cta / 60:.2f} s = {(E + 1 - S + a.cta) / 60:.2f} s",
         "looks: " + " | ".join(f"{k + 1}. {looks[use[k]]['planet']} / {looks[use[k]]['shooter'] or 'classic'} / {looks[use[k]]['world']} ({holds[k]:.2f} s)" for k in range(NL)), ""]
marks = {}
def mark(t, s): marks.setdefault(round(t * 10), []).append(s)
mark(0, "hook text eases in (frames 0-5); shooter orbiting"); mark(1.3, "hook text fades"); mark(1.55, "hook text gone")
for n, f in enumerate(W): mark(fr(f - 1), f"landing {n + 1}" + (" (SUPER)" if any(e['type'] == 'landing' and e['f'] == f and e.get('super') for e in sc['expect']) else ""))
for k, c in enumerate(cuts): mark(fr(c), f"PIVOT to look {k + 2} at flash peak")
mark(fr(E + 1), "end card (CTA) dissolves in")
total = E + 1 - S + a.cta
for i in range(int(math.ceil(total / 6))):
    t = i / 10; lk = next((k for k in range(NL) if fr(bounds[k + 1]) > t), None)
    seg = "CTA" if lk is None else f"look {lk + 1}"
    lines.append(f"{t:4.1f}s  {seg:7s} {'; '.join(marks.get(i, []))}")
open(os.path.splitext(a.out)[0] + ".beats.txt", "w", encoding="utf-8").write("\n".join(lines) + "\n")
# --- picture sequence ---
seq = os.path.join(G, "_seq"); os.makedirs(seq, exist_ok=True)
for x in glob.glob(seq + "/*.png"): os.remove(x)
k = 0
for j in range(NL):
    for i in range(bounds[j], bounds[j + 1]):
        shutil.copyfile(pic(use[j], i), os.path.join(seq, "%05d.png" % k)); k += 1
play = k
# --- moving end card: blurred last frame, the planets used turning, the shooters used orbiting inside ---
last = Image.open(pic(use[-1], E)).convert("RGB")
bg = last.filter(ImageFilter.GaussianBlur(28)).point(lambda v: int(v * 0.42))
ld = lambda sk, s: Image.open(os.path.join(a.skins, sk + ".webp")).convert("RGBA").resize((s, s), Image.LANCZOS)
pl = [ld(looks[u]["planet"], 190) for u in use]
sh = [ld(looks[u]["shooter"], 96) if looks[u]["shooter"] else None for u in use]
f1, f2, f3 = (ImageFont.truetype(BLACK, 118), ImageFont.truetype(BOLD, 64),
              ImageFont.truetype(BOLD, 48))
def ctext(d, y, s, f, fill):
    w = d.textlength(s, font=f)
    if w > 1000: f = f.font_variant(size=int(f.size * 1000 / w)); w = d.textlength(s, font=f); y += 6   # shrink to fit (Waiting series)
    d.text(((1080 - w) / 2, y), s, font=f, fill=fill, stroke_width=4, stroke_fill=(10, 6, 30))
def put(im, o, cx, cy, s, al):
    oo = o.resize((max(1, int(o.width * s)), max(1, int(o.height * s))), Image.LANCZOS)
    if al < 1: oo.putalpha(oo.getchannel("A").point(lambda v: int(v * al)))
    im.alpha_composite(oo, (int(cx - oo.width / 2), int(cy - oo.height / 2)))
for j in range(a.cta):
    al = min(1.0, (j + 1) / 8)
    im = Image.blend(last, bg, al).convert("RGBA")
    A = j * (2 * math.pi / 150)        # planets: a turn every 2.5 s
    B = -j * (2 * math.pi / 75)        # shooters: the other way, twice as fast
    for m, o in enumerate(pl):
        an = A + m * 2 * math.pi / len(pl) - math.pi / 2
        put(im, o, 540 + 300 * math.cos(an), 960 + 300 * math.sin(an), 1 + 0.07 * math.sin(j / 6 + m), al)
    for m, o in enumerate(sh):
        if o is None: continue
        an = B + m * 2 * math.pi / len(sh)
        put(im, o, 540 + 130 * math.cos(an), 960 + 130 * math.sin(an), 1, al)
    d = ImageDraw.Draw(im); ai = int(255 * al)
    ctext(d, 380, "ORBIT RUSH", f1, (255, 215, 90, ai))
    ctext(d, 1330, f"{a.planets} {CARD[0]} · {a.planets + 1} {CARD[1]} · {a.worlds} {CARD[2]}", f3, (255, 255, 255, ai))
    ctext(d, 1440, CARD[3], f2, (255, 255, 255, ai))
    im.convert("RGB").save(os.path.join(seq, "%05d.png" % k)); k += 1
total = k
# --- sound: the payoff take's game audio from picture S on (identical play in every take) ---
t = takes[use[-1]]
frs = json.load(open(os.path.join(t, "frames.json"))); am = json.load(open(os.path.join(t, "audio.json")))
sr = am["sr"]; raw = open(os.path.join(t, "audio.f32"), "rb").read()
ctx0 = (frs[S]["ts"] - am["epochOfCtxFrame0"]) / 1000 * sr
c0 = am["chunks"][0]; st = int(round(ctx0 - c0["f0"] + c0["at"])); n = int(total / 60 * sr)
wav = os.path.join(G, "_sound.f32"); open(wav, "wb").write(raw[st * 8:(st + n) * 8])
hook = a.hook.replace(":", "\\:").replace("'", "\u2019")
# shrink-to-fit (job 261221-1615): 80 px unless the line is wider than 1000 px (the frame is 1080; longer hooks were cut off)
hsz = 80 if not a.hook else min(80, int(80 * 1000 / ImageFont.truetype(BLACK, 80).getlength(a.hook)))
vf = (f"drawtext=fontfile='{BLACK.replace(":", chr(92) + ":")}':text='{hook}':fontsize={hsz}:fontcolor=white:borderw=6:bordercolor=0x140a2a:"
      f"x=(w-tw)/2:y={330 + (80 - hsz) // 2}:alpha='if(lt(n,6),1-pow(1-(n+1)/6,2),if(lt(t,1.3),1,max(0,1-(t-1.3)/0.25)))':enable='lt(t,1.6)'")
if not a.hook: vf = "null"
pf, pe = a.pill_from, play / 60 - 0.001      # pill: from pill_from to the frame before the end card
filt = (["-loop", "1", "-framerate", "60", "-i", a.pill, "-filter_complex",
         f"[0:v]{vf}[h];[2:v]format=rgba,fade=in:st={pf}:d=0.15:alpha=1[p];[h][p]overlay=enable='between(t,{pf},{pe:.3f})':shortest=1[v]",
         "-map", "[v]", "-map", "1:a"] if a.pill else ["-vf", vf])
for out, filt in ((a.out, filt), (a.clean, [])):
    if out == "-": continue
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-framerate", "60", "-i", os.path.join(seq, "%05d.png"),
                    "-f", "f32le", "-ar", str(sr), "-ac", "2", "-i", wav, *filt,
                    "-af", f"afade=t=out:st={total / 60 - 0.4:.3f}:d=0.4", "-c:v", "libx264", "-preset", "slow", "-crf", "15", "-pix_fmt", "yuv420p",
                    "-r", "60", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out], check=True)
info = {"seed": sc["seed"], "window_landings": W, "start_pic": S, "end_pic": E, "cuts_pic": cuts,
        "pivots_s": [round(fr(c), 3) for c in cuts], "landings_s": [round(fr(f - 1), 3) for f in W],
        "holds_s": [round(h, 3) for h in holds], "play_frames": play, "cta_frames": a.cta, "lang": a.lang, "pill": [a.pill_from, round(play / 60, 3)] if a.pill else None, "total_frames": total, "total_s": round(total / 60, 3),
        "looks": [looks[u] for u in use]}
json.dump(info, open(os.path.splitext(a.out)[0] + ".json", "w"), indent=1); print(json.dumps(info))
