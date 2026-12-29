#!/usr/bin/env bash
# Starts a built image and checks that it serves the game.
#   scripts/smoke-container.sh <image>       ENGINE=docker to use Docker instead of Podman
set -euo pipefail

image=${1:?usage: smoke-container.sh <image>}
engine=${ENGINE:-podman}

id=$("$engine" run -d --read-only --tmpfs /tmp --cap-drop ALL -p 127.0.0.1::8080 "$image")
trap 'status=$?; [ $status -eq 0 ] || "$engine" logs "$id"; "$engine" rm -f "$id" >/dev/null; exit $status' EXIT
base="http://$("$engine" port "$id" 8080/tcp | head -n1)"

curl -fsS --retry 20 --retry-delay 1 --retry-all-errors -o /dev/null "$base/"

fail() { echo "FAIL: $*" >&2; exit 1; }

for page in "" v1.html v2.html; do
  html=$(curl -fsS "$base/$page")
  script=$(grep -oE 'assets/[^"]+\.js' <<<"$html" | head -n1) || fail "/$page has no script"
  headers=$(curl -fsS -D - -o /dev/null "$base/$script")
  grep -qi '^content-type: .*javascript' <<<"$headers" || fail "/$script is not served as JavaScript"
  grep -qi '^cache-control: max-age=31536000' <<<"$headers" || fail "/$script is not cached"
done

headers=$(curl -fsS -D - -o /dev/null "$base/")
grep -qi '^cache-control: no-cache' <<<"$headers" || fail "/ may be cached"
grep -qi '^x-content-type-options: nosniff' <<<"$headers" || fail "/ has no nosniff header"
headers=$(curl -fsS -D - -o /dev/null "$base/crops.webmanifest")
grep -qi '^content-type: application/manifest+json' <<<"$headers" || fail "the manifest has the wrong type"
code=$(curl -sS -o /dev/null -w '%{http_code}' "$base/no-such-page")
[ "$code" = 404 ] || fail "a missing page answers $code"

echo "OK: $image"
