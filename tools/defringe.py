"""Take what the cut-out left behind off a figure's feet: the grey ground strokes the painter put
under a shoe, a patch of backdrop between two feet, wisps of soft edge that hang off the line,
and islands no bigger than a shoelace end.

  python tools/defringe.py            # the figures listed below, in place
  python tools/defringe.py --check    # print what would go, change nothing

Boxes are in the figure's own pixels. Only grey (unsaturated), light pixels inside a box go; the
wisp pass runs over the whole figure and only touches pixels that are already mostly transparent.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

FIG = 'src/assets/figures/%s.webp'
# name -> [(x0, y0, x1, y1, max saturation, min value)]
BOXES = {
    'teo': [(100, 1100, 470, 1175, 0.11, 0.45)],
    'noor': [(285, 1100, 365, 1135, 0.08, 0.30)],
    'noor-plain': [(270, 1100, 355, 1135, 0.08, 0.30)],
}

def clean(name: str, check: bool) -> None:
    im = Image.open(FIG % name).convert('RGBA')
    a = np.array(im).astype(np.float32)
    rgb = a[..., :3] / 255
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    gone = np.zeros(a.shape[:2], bool)
    for x0, y0, x1, y1, smax, vmin in BOXES.get(name, []):
        box = np.zeros_like(gone)
        box[y0:y1, x0:x1] = True
        gone |= box & (sat < smax) & (mx > vmin) & (a[..., 3] > 0)
    # Wisps: soft pixels more than two pixels from anything solid.
    solid = Image.fromarray(((a[..., 3] > 200) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
    gone |= (a[..., 3] > 0) & (a[..., 3] < 150) & (np.array(solid) == 0)
    # One pixel round what went, so no pale rim is left where a stroke met the sole.
    rim = np.array(Image.fromarray((gone * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 0
    soft = rim & ~gone & (sat < 0.16) & (mx > 0.4)
    # Islands: what is left of a stroke once its light half has gone hangs in the air by itself.
    left = (a[..., 3] > 24) & ~gone
    lab, n = ndimage.label(left, structure=np.ones((3, 3)))
    if n > 1:
        area = ndimage.sum(left, lab, range(1, n + 1))
        small = np.isin(lab, [i + 1 for i, v in enumerate(area) if v < 900])
        gone |= small
        soft &= ~small
    print(name, 'pixels cleared:', int(gone.sum()), 'rim softened:', int(soft.sum()))
    if check:
        return
    a[gone, 3] = 0
    a[soft, 3] *= 0.4
    Image.fromarray(a.astype(np.uint8)).save(FIG % name, quality=92, alpha_quality=100, method=6)

if __name__ == '__main__':
    for n in BOXES:
        clean(n, '--check' in sys.argv)
