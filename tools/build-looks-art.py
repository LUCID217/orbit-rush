# LOOKS art: shrink the approved ComfyUI renders into www/assets/ (WebP).
# Usage: python3 -I tools/build-looks-art.py <catalog dir> www/assets
#   skins: skins/cut/<id>_s1111.png and <id>_p2_s1111.png -> skins/<id>.webp (256 px, cropped square)
#   worlds: worlds/<id>.jpg (space) and luxe/<id>_s<seed>.jpg (luxe) -> worlds/<id>.webp + <id>_thumb.webp
#   Worlds are lifted so the play field reads bright: a gamma lift that pulls dark pictures up
#   towards TARGET mean brightness (never darkens a bright one).
import sys, os, glob, re, math
from PIL import Image, ImageStat
src, out = sys.argv[1], sys.argv[2]
DROP = {"violet_nebula", "black_hole", "crimson_giant"}   # darkest space worlds (Eugene 22:25: "way too dark")
TARGET = 128
os.makedirs(out+'/skins', exist_ok=True); os.makedirs(out+'/worlds', exist_ok=True)
for f in sorted(glob.glob(src+'/skins/cut/*_s1111.png')):
    sid = re.sub(r'(_p2)?_s1111\.png$', '', os.path.basename(f))
    im = Image.open(f).convert('RGBA'); bb = im.split()[-1].getbbox(); c = im.crop(bb)
    s = max(c.size); sq = Image.new('RGBA',(s,s),(0,0,0,0)); sq.paste(c,((s-c.size[0])//2,(s-c.size[1])//2))
    sq.resize((256,256),Image.LANCZOS).save(f'{out}/skins/{sid}.webp','WEBP',quality=84,method=6)
def lift(im):
    mean = ImageStat.Stat(im.convert('L')).mean[0]
    if mean >= TARGET: return im
    g = max(0.6, math.log(TARGET/255)/math.log(max(mean,1)/255))
    lut = [round(255*((i/255)**g)) for i in range(256)]
    return im.point(lut*3)
worlds = [(os.path.basename(f)[:-4], f) for f in sorted(glob.glob(src+'/worlds/*.jpg'))]
SHIP_LUXE = False   # Eugene 22:54: luxe material worlds don't ship; set True only to rebuild them from catalog/luxe
if SHIP_LUXE: worlds += [(re.sub(r'_s\d+\.jpg$','',os.path.basename(f)), f) for f in sorted(glob.glob(src+'/luxe/*.jpg'))]
for wid, f in worlds:
    if wid in DROP: continue
    im = lift(Image.open(f).convert('RGB'))
    if im.size != (1080,1920): im = im.resize((1080,1920), Image.LANCZOS)
    for q in (88, 82, 76, 70, 64):          # best quality that keeps a world under ~200 KB
        im.save(f'{out}/worlds/{wid}.webp','WEBP',quality=q,method=6)
        if os.path.getsize(f'{out}/worlds/{wid}.webp') <= 205_000: break
    im.resize((144,256),Image.LANCZOS).save(f'{out}/worlds/{wid}_thumb.webp','WEBP',quality=78,method=6)

# 5x5: the 24th painted orb is a rose-pink recolour of pearl_moonlight (hue shift + a little saturation, alpha kept)
def recolour(src_id, dst_id, hue_deg, sat=1.5, val=1.0):
    im = Image.open(f'{out}/skins/{src_id}.webp').convert('RGBA'); a = im.split()[-1]
    h, s_, v = im.convert('RGB').convert('HSV').split()
    h = h.point([(i + round(hue_deg / 360 * 255)) % 256 for i in range(256)])
    s_ = s_.point([min(255, round(i * sat + (28 if i < 60 else 0))) for i in range(256)])
    v = v.point([min(255, round(i * val)) for i in range(256)])
    rgb = Image.merge('HSV', (h, s_, v)).convert('RGB'); rgb.putalpha(a)
    rgb.save(f'{out}/skins/{dst_id}.webp', 'WEBP', quality=84, method=6)
recolour('pearl_moonlight', 'rose_pearl', 300)
