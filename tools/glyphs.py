"""Cuts the letters that translations use out of Fusion Pixel 12px (SIL Open Font License 1.1).

    python3 tools/glyphs.py <folder with the unpacked proportional BDF release> [ja|zh]

Writes src/pixel/i18n/glyphs-{ja,zh}.json: a letter to twelve rows of three hex digits. Run it again whenever ja.json
or zh.json has changed; a test says so when it has been forgotten.
"""
import json, pathlib, re, sys

HERE = pathlib.Path(__file__).resolve().parent.parent / 'src/pixel'
fonts = pathlib.Path(sys.argv[1])
drawn = (HERE / 'engine/letters.ts').read_text()
for lang, name in (('ja', 'ja'), ('zh', 'zh_hans')):
    if len(sys.argv) > 2 and sys.argv[2] != lang:
        continue
    words = json.loads((HERE / f'i18n/{lang}.json').read_text())
    label = re.search(rf"{lang}: '([^']+)'", (HERE / 'i18n/index.ts').read_text()).group(1)
    want = {c for t in [*words.values(), label] for c in t if ord(c) > 0x2E7F or c in '「」'}
    out = {}
    for block in (fonts / f'fusion-pixel-12px-proportional-{name}.bdf').read_text().split('STARTCHAR')[1:]:
        code = int(re.search(r'ENCODING (-?\d+)', block).group(1))
        if code < 0 or chr(code) not in want:
            continue
        w, h, x, y = map(int, re.search(r'BBX (-?\d+) (-?\d+) (-?\d+) (-?\d+)', block).groups())
        rows = [0] * 12
        for i, line in enumerate(block.split('BITMAP\n')[1].split('\nENDCHAR')[0].split('\n')[:h]):
            bits = int(line, 16) >> (len(line) * 4 - w)
            row = 10 - (y + h) + i  # the top row stands ten above the line
            shifted = bits << (12 - w - x) if 12 - w - x >= 0 else bits >> (w + x - 12)
            if 0 <= row < 12:
                rows[row] = shifted & 0xFFF
            elif bits:
                print(f'{lang}: {chr(code)} is cut off')
        out[chr(code)] = ''.join(f'{r:03x}' for r in rows)
    print(lang, len(out), 'letters; not in the font:', ''.join(sorted(want - out.keys())) or 'none')
    (HERE / f'i18n/glyphs-{lang}.json').write_text(json.dumps(dict(sorted(out.items())), ensure_ascii=False, separators=(',', ':')) + '\n')
