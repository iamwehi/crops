"""Draws the tab icon, the Ruler's night lamp on 16x16 pixels, into public/. Run: python3 tools/favicon.py"""
import struct, zlib
INK = {'.': None, 'n': '#241e54', 'N': '#3a3478', 'k': '#0d0a24', 'g': '#a4601e', 'G': '#f2bc3c', 'y': '#fcdc6c', 'o': '#e8544a', 'O': '#f2a63c', 'w': '#fff4b4'}
ART = """
..nnnnnnnnnnnn..
.nnnnnkkkknnnnn.
nnnnnkGggGknnnnn
nnnnnkGkkGknnnnn
nnnnkkkGgkkknnnn
nnnkGGGGGgggknnn
nnkyGGGGGggggknn
nnnkkkkkkkkkknnn
nNNkGowOOoGgkNNn
nNNkGOwwyOGgkNNn
nNNkGOwwwOGgkNNn
nNNkGoywyoGgkNNn
nnNkkkkkkkkkkNnn
nnkyGGGGGggggknn
.nkkkkkkkkkkkkn.
..nnnnnnnnnnnn..
""".split()
assert len(ART) == 16 and all(len(r) == 16 for r in ART)
rects = []
for y, row in enumerate(ART):
    x = 0
    while x < 16:
        n = 1
        while x + n < 16 and row[x + n] == row[x]: n += 1
        if INK[row[x]]: rects.append(f'<path fill="{INK[row[x]]}" d="M{x} {y}h{n}v1h-{n}z"/>')
        x += n
open('public/favicon.svg', 'w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' + ''.join(rects) + '</svg>\n')

def png(path, k):
    raw = b''
    for row in ART:
        line = b''.join((bytes.fromhex(INK[c][1:]) + b'\xff' if INK[c] else b'\0' * 4) * k for c in row)
        raw += (b'\0' + line) * k
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 16 * k, 16 * k, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))
png('public/favicon.png', 2)
# For a phone's home screen.
png('public/icon-192.png', 12)
png('public/icon-512.png', 32)
import sys
if len(sys.argv) > 1: png(sys.argv[1], 24)
