"""Cuts the letters that translations use out of Noto Sans Bold (SIL Open Font License 1.1).

    uv run --no-project --with pillow python tools/glyphs.py <folder with the fonts> [ja|zh]

The folder holds NotoSansJP[wght].ttf and NotoSansSC[wght].ttf, from github.com/google/fonts: ofl/notosansjp and ofl/notosanssc.
Writes src/pixel/i18n/glyphs-{ja,zh}.json: a letter to 24 rows of six hex digits. A letter has two dots to a game pixel, each
either on or off. Run it again whenever ja.json or zh.json has changed; a test says so when it has been forgotten.
"""
import json, pathlib, re, sys
from PIL import Image, ImageDraw, ImageFont

HERE = pathlib.Path(__file__).resolve().parent.parent / 'src/pixel'
DOTS = 24
SIZE = 23  # a little under the full square, so that neighbours and lines stay apart
WEIGHT = 700
LINE = 20  # the row the letters stand on: the foot of the capitals in letters.ts
fonts = pathlib.Path(sys.argv[1])


def cut(font, ch):
    # On a larger sheet first, to see whether anything falls outside the square.
    sheet = Image.new('L', (DOTS * 3, DOTS * 3))
    ImageDraw.Draw(sheet).text((DOTS, DOTS + LINE), ch, font=font, fill=255, anchor='ls')
    dots = sheet.point(lambda v: 255 if v >= 128 else 0)
    x0, y0, x1, y1 = dots.getbbox() or (DOTS, DOTS, DOTS, DOTS)
    # Pushed back in by a dot or two where a stroke would be lost at the edge.
    dx = max(0, DOTS - x0) - max(0, x1 - 2 * DOTS)
    dy = max(0, DOTS - y0) - max(0, y1 - 2 * DOTS)
    if x1 - x0 > DOTS or y1 - y0 > DOTS or max(abs(dx), abs(dy)) > 2:
        print(f'{ch} does not fit')
    dots = dots.crop((DOTS - dx, DOTS - dy, 2 * DOTS - dx, 2 * DOTS - dy))
    return ''.join(f"{sum(1 << (DOTS - 1 - x) for x in range(DOTS) if dots.getpixel((x, y))):06x}" for y in range(DOTS))


for lang, name in (('ja', 'JP'), ('zh', 'SC')):
    if len(sys.argv) > 2 and sys.argv[2] != lang:
        continue
    words = json.loads((HERE / f'i18n/{lang}.json').read_text())
    label = re.search(rf"{lang}: '([^']+)'", (HERE / 'i18n/index.ts').read_text()).group(1)
    want = {c for t in [*words.values(), label] for c in t if ord(c) > 0x2E7F}
    font = ImageFont.truetype(str(fonts / f'NotoSans{name}[wght].ttf'), SIZE)
    font.set_variation_by_axes([WEIGHT])
    missing = cut(font, '\U0010ffff')  # the box shown for what a font does not have
    out = {c: cut(font, c) for c in sorted(want)}
    lost = [c for c in out if out[c] == missing or not int(out[c], 16)]
    for c in lost:
        del out[c]
    print(lang, len(out), 'letters; not in the font:', ''.join(lost) or 'none')
    (HERE / f'i18n/glyphs-{lang}.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n')
