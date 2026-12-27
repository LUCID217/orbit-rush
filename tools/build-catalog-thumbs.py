# Catalog picker thumbnails: small WebPs the LOOKS picker loads only when it opens.
# Usage: python3 -I tools/build-catalog-thumbs.py   (from the repo root; rerun after the catalog changes)
#   skins:  www/assets/catalog/skins/<id>.webp  (512 alpha)  -> catalog/thumbs/skins/<id>.webp  (128 px, alpha)
#   worlds: www/assets/catalog/worlds/<id>.webp (1080x1920) -> catalog/thumbs/worlds/<id>.webp (144x256)
import json, os
from PIL import Image
base = 'www/assets/catalog'
for kind, size in (('skins', (128, 128)), ('worlds', (144, 256))):
    os.makedirs(f'{base}/thumbs/{kind}', exist_ok=True)
    for e in json.load(open(f'{base}/{kind}.json'))[kind]:
        im = Image.open(f"{base}/{e['file']}")
        im = im.convert('RGBA' if kind == 'skins' else 'RGB').resize(size, Image.LANCZOS)
        im.save(f"{base}/thumbs/{kind}/{e['id']}.webp", 'WEBP', quality=80, method=6)
