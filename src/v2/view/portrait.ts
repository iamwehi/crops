/**
 * A portrait on a square canvas, with the eyes closed by `blink` (0 open, 1 shut). Shared by the
 * game and the rig tool.
 *
 * Each eye is an ellipse placed in the rig tool. A lid in the face's own skin colour comes down
 * inside it and a lash line closes it, so glasses, hair and brows around the eye are left alone.
 */

/** One eye: centre x, centre y, radius x, radius y as fractions of the square, and a tilt in degrees. */
export type Eye = [number, number, number, number, number?];
export type Eyes = Eye[];

type Picture = CanvasImageSource & { width: number; height: number };
interface Lid {
  skin: string;
  lash: string;
}

const lids = new WeakMap<object, Map<string, Lid>>();
const PATCH = 48;

/** The colours of a closed eye, read off the drawing itself: the skin just under the eye, and its darkest line. */
function lidOf(img: Picture, eye: Eye): Lid {
  let known = lids.get(img);
  if (!known) lids.set(img, (known = new Map()));
  const key = eye.join(',');
  const hit = known.get(key);
  if (hit) return hit;
  const [cx, cy, rx, ry] = eye;
  let lid: Lid = { skin: '#c9a48a', lash: '#2a1f1a' };
  try {
    const cv = document.createElement('canvas');
    cv.width = cv.height = PATCH;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      // The patch covers twice the eye's radii in every direction.
      const sx = (cx - 2 * rx) * img.width;
      const sy = (cy - 2 * ry) * img.height;
      ctx.drawImage(img, sx, sy, 4 * rx * img.width, 4 * ry * img.height, 0, 0, PATCH, PATCH);
      const px = ctx.getImageData(0, 0, PATCH, PATCH).data;
      const under: Array<[number, number, number, number]> = [];
      const inside: Array<[number, number, number, number]> = [];
      for (let y = 0; y < PATCH; y++)
        for (let x = 0; x < PATCH; x++) {
          const i = (y * PATCH + x) * 4;
          if ((px[i + 3] ?? 0) < 200) continue;
          const dx = (x + 0.5) / PATCH - 0.5;
          const dy = (y + 0.5) / PATCH - 0.5;
          const d = Math.hypot(dx, dy) * 4; // 1 = on the ellipse
          const c: [number, number, number, number] = [px[i] ?? 0, px[i + 1] ?? 0, px[i + 2] ?? 0, 0];
          c[3] = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
          if (d < 1) inside.push(c);
          else if (d > 1.15 && d < 1.8 && dy > 0.05) under.push(c);
        }
      const pick = (list: Array<[number, number, number, number]>, at: number): [number, number, number, number] | null => {
        if (list.length < 8) return null;
        list.sort((a, b) => a[3] - b[3]);
        return list[Math.floor((list.length - 1) * at)] ?? null;
      };
      // Past the middle of the ring's brightness: clear of rims, lashes and shadow lines.
      const skin = pick(under, 0.65);
      const lash = pick(inside, 0.06);
      if (skin) lid = { ...lid, skin: `rgb(${skin[0]},${skin[1]},${skin[2]})` };
      if (lash && skin && lash[3] < skin[3] - 40) lid = { ...lid, lash: `rgb(${lash[0]},${lash[1]},${lash[2]})` };
      else if (skin) lid = { ...lid, lash: `rgb(${Math.round(skin[0] * 0.3)},${Math.round(skin[1] * 0.25)},${Math.round(skin[2] * 0.25)})` };
    }
  } catch {
    // A tainted canvas (a drawing from another origin): the defaults will do.
  }
  known.set(key, lid);
  return lid;
}

export function drawPortrait(ctx: CanvasRenderingContext2D, img: Picture, eyes: Eyes | undefined, blink: number, size = 384): void {
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(img, 0, 0, size, size);
  if (!eyes || blink <= 0) return;
  const b = Math.min(1, blink);
  for (const eye of eyes) {
    const lid = lidOf(img, eye);
    const rx = eye[2] * size;
    const ry = eye[3] * size;
    ctx.save();
    ctx.translate(eye[0] * size, eye[1] * size);
    ctx.rotate(((eye[4] ?? 0) * Math.PI) / 180);
    // The lid: the ellipse, filled from the top down to where the lid has got to.
    const edge = -ry + 2 * ry * b;
    // Its rim is feathered a little, so it sits in the drawing instead of on it.
    const soft = ry * 0.45;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-rx - 2 * soft, -ry - 2 * soft, 2 * rx + 4 * soft, b >= 1 ? 2 * ry + 4 * soft : edge + ry + 2 * soft);
    ctx.clip();
    ctx.fillStyle = lid.skin;
    ctx.shadowColor = lid.skin;
    ctx.shadowBlur = soft;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // The lash line along the lid's edge. Shut, it is the lower curve of the eye.
    ctx.strokeStyle = lid.lash;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.2, ry * 0.24);
    ctx.beginPath();
    if (b >= 1) ctx.ellipse(0, -ry * 0.1, rx * 0.94, ry * 0.9, 0, Math.PI * 0.1, Math.PI * 0.9);
    else {
      const half = rx * Math.sqrt(Math.max(0, 1 - (edge / ry) ** 2)) * 0.96;
      ctx.moveTo(-half, edge);
      ctx.quadraticCurveTo(0, edge + ry * 0.35, half, edge);
    }
    ctx.stroke();
    ctx.restore();
  }
}
