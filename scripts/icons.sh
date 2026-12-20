#!/bin/sh
# Makes the PNG icons from icons/icon.svg with macOS sips. No packages needed.
# Run: npm run icons (after any change to icons/icon.svg).
#
# icon.svg must have a full-bleed background (no transparency) and keep its art
# inside the central 80% circle, because icon-512.png is also the maskable icon.
# sips renders shapes, paths, and gradients well. Draw text as paths: fonts and
# emoji in an SVG may not render.
set -eu
cd "$(dirname "$0")/.."

if ! command -v sips >/dev/null 2>&1; then
  echo "sips not found (it ships with macOS). Make icons/icon-512.png, icon-192.png, and apple-touch-icon.png (180, no transparency) another way." >&2
  exit 1
fi

# Tier 1 keeps icons in icons/; a Vite app (Tier 2) keeps them in public/icons/.
dir=icons
[ -d public/icons ] && dir=public/icons
src=$dir/icon.svg
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

sips -s format png -z 512 512 "$src" --out "$dir/icon-512.png" >/dev/null
sips -s format png -z 192 192 "$src" --out "$dir/icon-192.png" >/dev/null
# iOS shows transparent pixels as black, so the Home Screen icon goes through
# JPEG once to drop the alpha channel.
sips -s format jpeg -s formatOptions 100 -z 180 180 "$src" --out "$tmp/apple.jpg" >/dev/null
sips -s format png "$tmp/apple.jpg" --out "$dir/apple-touch-icon.png" >/dev/null

echo "Wrote $dir/icon-512.png, $dir/icon-192.png, $dir/apple-touch-icon.png"
