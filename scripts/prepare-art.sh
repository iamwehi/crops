#!/usr/bin/env bash
# Turn raw art into the files the game loads (src/assets/, see ASSETS.md).
#
#   scripts/prepare-art.sh [source folder=assets]
#
# - A character image (its file name contains the character's name, e.g.
#   "Teo.png") becomes:
#     src/assets/figures/<id>.webp     full-body cutout for the 3D stage
#     src/assets/characters/<id>.webp  head-and-shoulders portrait (circle crop)
# - An image with "city" in its name becomes src/assets/backdrop/city.webp,
#   the painted background of the stage.
#
# Needs rembg (pip install 'rembg[cli]'; the isnet-anime model does the cutout), macOS for
# the Swift helpers, and cwebp (brew install webp).
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
src=${1:-$root/assets}
out=$root/src/assets
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
command -v cwebp >/dev/null || { echo "cwebp not found: brew install webp" >&2; exit 1; }

mkdir -p "$out/figures" "$out/characters" "$out/backdrop"

# Characters: cut out at 1200 px tall, then crop a portrait from the cutout.
"$root/scripts/cutout-characters.sh" "$src" "$tmp" 1200
shopt -s nullglob
for png in "$tmp"/*.png; do
  id=$(basename "$png" .png)
  cwebp -quiet -q 88 -alpha_q 100 -exact "$png" -o "$out/figures/$id.webp"
  swift "$root/scripts/portrait.swift" "$png" "$tmp/$id-portrait.png" 512
  cwebp -quiet -q 88 -alpha_q 100 -exact "$tmp/$id-portrait.png" -o "$out/characters/$id.webp"
done

# Backdrop.
shopt -s nocaseglob
for img in "$src"/*city*.{png,jpg,jpeg,webp}; do
  cwebp -quiet -q 86 -resize 2560 0 "$img" -o "$out/backdrop/city.webp"
  echo "$(basename "$img") -> src/assets/backdrop/city.webp"
  break
done
echo "done. Open the game with ?debug=1 to check every slot."
