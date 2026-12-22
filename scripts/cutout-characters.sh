#!/usr/bin/env bash
# Cut out every character image in a folder (transparent background) and save
# them as PNG + WebP, named by character id. The cutting is done by rembg with the
# isnet-anime model, then trimmed and scaled by scripts/trim.swift.
#
#   scripts/cutout-characters.sh <folder of downloads> [out dir=art/characters] [height=1024]
#
# Files are matched to characters by the name in the file name, so niji·journey
# downloads ("..._Teo_a_sixteen-year-old_...png") work as they are. A file named
# just "teo.png" works too. Several files for one character become teo.png,
# teo-2.png, teo-3.png...
set -euo pipefail

in_dir=${1:?usage: scripts/cutout-characters.sh <folder> [out dir] [height]}
root=$(cd "$(dirname "$0")/.." && pwd)
out_dir=${2:-$root/art/characters}
height=${3:-1024}
ids=(teo noor brandt hollis ruth dace ruler wren vale ines pau dunya)

command -v rembg >/dev/null || { echo "rembg not found: pip install 'rembg[cli]' (the isnet-anime model downloads on first use)" >&2; exit 1; }
mkdir -p "$out_dir"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
shopt -s nullglob nocaseglob
matched=0
done_ids=" " # every id written so far, once per file (bash 3.2 has no associative arrays)

for file in "$in_dir"/*.{png,jpg,jpeg,webp,heic}; do
  name=$(basename "$file" | tr '[:upper:]' '[:lower:]')
  id=""
  for c in "${ids[@]}"; do
    if [[ $name =~ (^|[^a-z])$c([^a-z]|$) ]]; then id=$c; break; fi
  done
  if [[ -z $id ]]; then echo "skip (no character name): $(basename "$file")"; continue; fi

  done_ids="$done_ids$id "
  n=$(grep -o " $id " <<<"$done_ids" | wc -l | tr -d ' ')
  stem=$id; if (( n > 1 )); then stem="$id-$n"; fi
  # rembg's anime model follows drawn hair and outlines better than a general subject mask.
  rembg i -m isnet-anime "$file" "$tmp/$stem.png"
  swift "$root/scripts/trim.swift" "$tmp/$stem.png" "$out_dir/$stem.png" "$height"
  if command -v cwebp >/dev/null; then
    cwebp -quiet -q 90 -alpha_q 100 -exact "$out_dir/$stem.png" -o "$out_dir/$stem.webp"
  fi
  matched=$((matched + 1))
done

echo "done: $matched image(s) in $out_dir"
