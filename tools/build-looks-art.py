import sys, os, glob
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out+'/skins', exist_ok=True); os.makedirs(out+'/worlds', exist_ok=True)
for f in sorted(glob.glob(src+'/skins/cut/*_s1111.png')):
    sid = os.path.basename(f).replace('_s1111.png','')
    im = Image.open(f).convert('RGBA'); bb = im.split()[-1].getbbox(); c = im.crop(bb)
    s = max(c.size); sq = Image.new('RGBA',(s,s),(0,0,0,0)); sq.paste(c,((s-c.size[0])//2,(s-c.size[1])//2))
    sq.resize((256,256),Image.LANCZOS).save(f'{out}/skins/{sid}.webp','WEBP',quality=84,method=6)
for f in sorted(glob.glob(src+'/worlds/*.jpg')):
    wid = os.path.basename(f)[:-4]
    im = Image.open(f).convert('RGB')
    im.save(f'{out}/worlds/{wid}.webp','WEBP',quality=90,method=6)
    im.resize((144,256),Image.LANCZOS).save(f'{out}/worlds/{wid}_thumb.webp','WEBP',quality=78,method=6)
