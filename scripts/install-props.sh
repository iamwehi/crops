#!/usr/bin/env bash
# Scale cut-out props to their size on the plates and write them where the game loads them.
#   scripts/install-props.sh <dir of PNG cutouts> name=height [name=height ...]
# Height is in plate pixels (a standing adult is 250).
set -euo pipefail
dir=$1; shift
root=$(cd "$(dirname "$0")/.." && pwd)
out=$root/src/v2/assets/props
mkdir -p "$out"
for pair in "$@"; do
  name=${pair%%=*}; h=${pair##*=}
  cwebp -quiet -q 88 -alpha_q 100 -exact -resize 0 "$h" "$dir/$name.png" -o "$out/$name.webp"
  echo "$name -> src/v2/assets/props/$name.webp ($h px)"
done
