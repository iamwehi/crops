"""A plate (or a box of it) with a coordinate grid, the walk mesh, anchors and optionally props: for placing things by eye.
Usage: plate-grid.py <plate> <out.png> x0 y0 x1 y1 [zoom] [props: all | none | id,id]"""
import json, sys
from PIL import Image, ImageDraw
plate, out = sys.argv[1], sys.argv[2]
x0, y0, x1, y1 = [int(v) for v in sys.argv[3:7]]
zoom = float(sys.argv[7]) if len(sys.argv) > 7 else 1
which = sys.argv[8] if len(sys.argv) > 8 else 'none'
d = json.load(open(f'src/v2/content/plates/{plate}.json'))
im = Image.open(f'src/v2/assets/plates/{plate}.webp').convert('RGBA')
fig = d['figure']
def fig_at(p):
    dp = d.get('depth')
    if not dp: return fig
    (nx, ny, nf), (fx, fy, ff) = dp['near'], dp['far']
    vx, vy = fx - nx, fy - ny
    t = max(-0.15, min(1.15, ((p[0] - nx) * vx + (p[1] - ny) * vy) / (vx * vx + vy * vy)))
    return nf + (ff - nf) * t
if which != 'none':
    items = []
    for oid, ps in d['props'].items():
        if which != 'all' and oid not in which.split(','): continue
        for p in ps: items.append((p.get('over', p['at'][1]) if not (p.get('flat') or p.get('patch')) else -1, oid, p))
    for _, oid, p in sorted(items, key=lambda t: t[0]):
        if not p.get('prop'): continue
        s = Image.open(f"src/v2/assets/props/{p['prop']}.webp").convert('RGBA')
        sc = 1 if p.get('patch') else p.get('scale', 1) * fig_at(p['at']) / 250
        s = s.resize((max(1, round(s.width * sc)), max(1, round(s.height * sc))), Image.LANCZOS)
        if p.get('flip'): s = s.transpose(Image.FLIP_LEFT_RIGHT)
        im.alpha_composite(s, (max(0, round(p['at'][0] - s.width / 2)), max(0, round(p['at'][1] - s.height))))
if which == 'fig' or len(sys.argv) > 9:
    f0 = Image.open('src/assets/figures/ruler.webp').convert('RGBA')
    for name, a in sorted(d['anchors'].items(), key=lambda t: t[1]['at'][1]):
        x, y = a['at']; fh = round(fig_at(a['at']))
        f = f0.resize((round(f0.width * fh / f0.height), fh), Image.LANCZOS)
        if 0 <= x - f.width / 2 and y - fh >= 0: im.alpha_composite(f, (round(x - f.width / 2), round(y - fh)))
im = im.crop((x0, y0, x1, y1)).resize((round((x1 - x0) * zoom), round((y1 - y0) * zoom)), Image.LANCZOS)
dr = ImageDraw.Draw(im, 'RGBA')
T = lambda p: ((p[0] - x0) * zoom, (p[1] - y0) * zoom)
for poly in d['walk']:
    dr.line([T(p) for p in poly] + [T(poly[0])], fill=(0, 255, 0, 200), width=2)
for poly in d.get('holes', []):
    dr.line([T(p) for p in poly] + [T(poly[0])], fill=(255, 80, 0, 200), width=2)
step = 100
for gx in range((x0 // step + 1) * step, x1, step):
    dr.line([T((gx, y0)), T((gx, y1))], fill=(255, 0, 0, 90), width=1); dr.text((T((gx, y0))[0] + 2, 2), str(gx), fill=(255, 255, 0, 255), stroke_width=2, stroke_fill=(0, 0, 0, 255))
for gy in range((y0 // step + 1) * step, y1, step):
    dr.line([T((x0, gy)), T((x1, gy))], fill=(255, 0, 0, 90), width=1); dr.text((2, T((x0, gy))[1] + 2), str(gy), fill=(255, 255, 0, 255), stroke_width=2, stroke_fill=(0, 0, 0, 255))
for name, a in d['anchors'].items():
    x, y = T(a['at']); dr.ellipse([x - 4, y - 4, x + 4, y + 4], fill=(0, 255, 255, 255)); dr.text((x + 5, y - 12), name, fill=(0, 255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0, 255))
im.convert('RGB').save(out)
