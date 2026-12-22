"""Draws every prop of every overlay on a plate at once, with a figure-height bar beside each,
so placement, overlap and scale can be judged by eye. Usage: props-sheet.py <plate> <out.png> [x0 y0 x1 y1]"""
import json, sys
from PIL import Image, ImageDraw

plate, out = sys.argv[1], sys.argv[2]
box = [int(v) for v in sys.argv[3:7]] if len(sys.argv) >= 7 else None
only = set(sys.argv[7].split(',')) if len(sys.argv) >= 8 else None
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
items = []
for oid, ps in d['props'].items():
    if only and oid not in only: continue
    for p in ps:
        items.append((p.get('over', p['at'][1]) if not (p.get('flat') or p.get('patch')) else -1, oid, p))
items.sort(key=lambda t: t[0])
dr = ImageDraw.Draw(im)
rows = []
for _, oid, p in items:
    x, y = p['at']
    for poly in p.get('paint', []):
        dr.polygon([tuple(q) for q in poly], fill=p.get('color', '#b9b0a0'))
    if p.get('prop'):
        s = Image.open(f"src/v2/assets/props/{p['prop']}.webp").convert('RGBA')
        sc = 1 if p.get('patch') else p.get('scale', 1) * fig_at(p['at']) / 250
        s = s.resize((max(1, round(s.width * sc)), max(1, round(s.height * sc))), Image.LANCZOS)
        if p.get('flip'): s = s.transpose(Image.FLIP_LEFT_RIGHT)
        im.alpha_composite(s, (max(0, round(x - s.width / 2)), max(0, round(y - s.height))))
        rows.append((oid, p['prop'], x, y, s.width, s.height, round(s.height / fig, 2)))
        dr = ImageDraw.Draw(im)
        if not p.get('patch'):
            dr.line([(x + s.width / 2 + 6, y), (x + s.width / 2 + 6, y - fig)], fill=(255, 0, 255, 255), width=3)
    dr.text((x + 4, y + 4), oid, fill=(255, 255, 0, 255), stroke_width=2, stroke_fill=(0, 0, 0, 255))
for name, a in d['anchors'].items():
    x, y = a['at']
    dr.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(0, 255, 255, 255))
    dr.text((x + 6, y - 14), name, fill=(0, 255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0, 255))
if box: im = im.crop(box)
im.convert('RGB').save(out)
for r in rows: print(*r)
