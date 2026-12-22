#!/usr/bin/env bash
# Change-state drawings of a character (docs/shotlist.md, section 4): assets/variants/<id>.png,
# e.g. noor-plain.png, brandt-sash.png. Each becomes
#   src/assets/figures/<id>.webp     the cut-out for the stage
#   src/assets/characters/<id>.webp  the portrait
# with the same tools as the main drawings (rembg isnet-anime, trim.swift, portrait.swift).
#   scripts/install-variants.sh [folder=assets/variants]
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
src=${1:-$root/assets/variants}
out=$root/src/assets
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
command -v rembg >/dev/null || { echo "rembg not found: pip install 'rembg[cli]'" >&2; exit 1; }
shopt -s nullglob
for file in "$src"/*.png; do
  id=$(basename "$file" .png)
  rembg i -m isnet-anime "$file" "$tmp/$id-cut.png"
  swift "$root/scripts/trim.swift" "$tmp/$id-cut.png" "$tmp/$id.png" 1200
  cwebp -quiet -q 88 -alpha_q 100 -exact "$tmp/$id.png" -o "$out/figures/$id.webp"
  swift "$root/scripts/portrait.swift" "$tmp/$id.png" "$tmp/$id-portrait.png" 512
  cwebp -quiet -q 88 -alpha_q 100 -exact "$tmp/$id-portrait.png" -o "$out/characters/$id.webp"
  echo "$id -> figures/$id.webp, characters/$id.webp"
done
