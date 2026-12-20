"""Glow-up chain splice (job 261221-0720). Takes filmed by glowup/film.mjs (identical play, one look each).
Switches to the next take at the brightest frame of each landing flash (same index in every take),
adds the hook text, a moving end card (the orbs used, turning in a ring) and the last take's game sound.
usage: python splice.py <glowup dir> <out.mp4> <skins dir>"""
import sys, os, json, glob, math, shutil, subprocess, struct
from PIL import Image, ImageFilter, ImageDraw, ImageFont, ImageStat
G, OUT, SKINS = sys.argv[1], sys.argv[2], sys.argv[3]
takes = sorted(glob.glob(os.path.join(G, "take-*")))
sc = json.load(open(os.path.join(G, "script-01.json")))
lands = [e["f"] for e in sc["expect"] if e["type"] == "landing"]
NT = len(takes); assert NT == len(lands) + 1, f"{NT} takes for {len(lands)} landings: need one look per landing plus the opener"
first = sc["taps"][0]
supAt = next(e["at"] for e in sc["expect"] if e["type"] == "super")
FONT = "C:/Windows/Fonts/ariblk.ttf"; FONT2 = "C:/Windows/Fonts/segoeuib.ttf"
pic = lambda t, i: os.path.join(takes[t], "frames", "%05d.png" % i)
def lum(t, i): return ImageStat.Stat(Image.open(pic(t, i)).convert("L").resize((108, 192))).mean[0]
# flash peak per landing: brightest frame in the 8 frames from the landing picture, read on the take we cut INTO
cuts = []
for n, f in enumerate(lands):
    p0 = f - 1
    cand = [(sum(lum(t, i) for t in (n, n + 1)), i) for i in range(p0, p0 + 8)]
    cuts.append(max(cand)[1])
# r3 scripts (with a "plan") start the clip some frames before landing 1, orb orbiting; the first sample started at the release
S = sc["clip"]["startFrame"] if "plan" in sc else first
E = lands[-1] - 1 + 18  # 0.3 s after the last SUPER landing
CTA = int(os.environ.get("GLOW_CTA", "66"))
seq = os.path.join(G, "_seq"); os.makedirs(seq, exist_ok=True)
for x in glob.glob(seq + "/*.png"): os.remove(x)
k = 0; bounds = [S] + cuts + [E + 1]
for t in range(NT):
    for i in range(bounds[t], bounds[t + 1]):
        shutil.copyfile(pic(t, i), os.path.join(seq, "%05d.png" % k)); k += 1
play = k
# end card: blurred dim last frame, logo, the orbs used turning slowly in a ring, CTA line
last = Image.open(pic(NT - 1, E)).convert("RGB")
bg = last.filter(ImageFilter.GaussianBlur(28)).point(lambda v: int(v * 0.45))
orbs, seen = [], set()
for tk in takes:
    sk = os.path.basename(tk).split("-")[2]
    if sk in seen: continue   # a skin used twice (with two worlds) shows once in the ring
    seen.add(sk)
    o = Image.open(os.path.join(SKINS, sk + ".webp")).convert("RGBA").resize((170, 170), Image.LANCZOS); orbs.append(o)
NW, NO = int(os.environ["GLOW_WORLDS"]), int(os.environ["GLOW_ORBS"])
f1, f2, f3 = ImageFont.truetype(FONT, 118), ImageFont.truetype(FONT2, 64), ImageFont.truetype(FONT2, 50)
def ctext(d, y, s, f, fill):
    w = d.textlength(s, font=f); d.text(((1080 - w) / 2, y), s, font=f, fill=fill, stroke_width=4, stroke_fill=(10, 6, 30))
for j in range(CTA):
    a = min(1.0, (j + 1) / 10)  # 10-frame dissolve from the last play frame into the card
    im = Image.blend(last, bg, a).convert("RGBA")
    ang0 = j * (2 * math.pi / 240)  # a slow turn: a quarter turn a second
    for m, o in enumerate(orbs):
        ang = ang0 + m * 2 * math.pi / len(orbs) - math.pi / 2
        s = 1 + 0.06 * math.sin(j / 9 + m)
        oo = o.resize((int(170 * s), int(170 * s)), Image.LANCZOS)
        if a < 1: oo.putalpha(oo.getchannel("A").point(lambda v: int(v * a)))
        cx, cy = 540 + 300 * math.cos(ang), 960 + 300 * math.sin(ang)
        im.alpha_composite(oo, (int(cx - oo.width / 2), int(cy - oo.height / 2)))
    d = ImageDraw.Draw(im); al = int(255 * a)
    ctext(d, 400, "ORBIT RUSH", f1, (255, 215, 90, al))
    ctext(d, 930, f"{NO} orbs", f3, (255, 255, 255, al)); ctext(d, 985, f"{NW} worlds", f3, (255, 255, 255, al))
    ctext(d, 1420, "Play free · link in bio", f2, (255, 255, 255, al))
    im.convert("RGB").save(os.path.join(seq, "%05d.png" % k)); k += 1
total = k
# sound: the last take's game audio from picture S on (all takes share one sound set and identical play)
fr = json.load(open(os.path.join(takes[-1], "frames.json"))); am = json.load(open(os.path.join(takes[-1], "audio.json")))
sr = am["sr"]; raw = open(os.path.join(takes[-1], "audio.f32"), "rb").read()
ctx0 = (fr[S]["ts"] - am["epochOfCtxFrame0"]) / 1000 * sr
c0 = am["chunks"][0]; start = int(round(ctx0 - c0["f0"] + c0["at"])); n = int(total / 60 * sr)
pcm = raw[start * 8:(start + n) * 8]
wav = os.path.join(G, "_sound.f32"); open(wav, "wb").write(pcm)
hook = f"One tap. {NW} worlds."
vf = (f"drawtext=fontfile='C\\:/Windows/Fonts/ariblk.ttf':text='{hook}':fontsize=84:fontcolor=white:borderw=6:bordercolor=0x140a2a:"
      f"x=(w-tw)/2:y=330:alpha='if(lt(t,0.1),1-pow(1-min(1,(n+1)/6),2),if(lt(t,1.2),1,max(0,1-(t-1.2)/0.3)))':enable='lt(t,1.5)'")
cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-framerate", "60", "-i", os.path.join(seq, "%05d.png"),
       "-f", "f32le", "-ar", str(sr), "-ac", "2", "-i", wav, "-vf", vf,
       "-af", f"afade=t=out:st={total/60-0.5:.3f}:d=0.5", "-c:v", "libx264", "-preset", "slow", "-crf", "15", "-pix_fmt", "yuv420p",
       "-r", "60", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", OUT]
subprocess.run(cmd, check=True)
info = {"seed": sc["seed"], "landings_script": lands, "start_pic": S, "end_pic": E, "cuts_pic": cuts,
        "cuts_out_frame": [c - S for c in cuts], "cuts_s": [round((c - S) / 60, 3) for c in cuts],
        "super_s": round((lands[supAt - 1] - 1 - S) / 60, 3), "landings_s": [round((f - 1 - S) / 60, 3) for f in lands], "play_frames": play, "cta_frames": CTA, "total_frames": total, "total_s": round(total / 60, 3),
        "looks": [os.path.basename(t)[8:] for t in takes]}
json.dump(info, open(OUT + ".json", "w"), indent=1); print(json.dumps(info))
