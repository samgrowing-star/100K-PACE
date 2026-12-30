#!/bin/bash
set -eu
cd "$(dirname "$0")"
node build.mjs
app="${1:-100K PACE.app}/Contents"
mkdir -p "$app/MacOS" "$app/Resources"
if [ ! -f 100K-PACE.icns ] || [ brand/Icon.svg -nt 100K-PACE.icns ] || [ Logo.swift -nt 100K-PACE.icns ]; then
 swift Logo.swift
 mkdir -p Pace.iconset
 for size in 16 32 128 256 512; do
   sips -z $size $size Logo.png --out "Pace.iconset/icon_${size}x${size}.png" >/dev/null
   n=$((size*2))
   sips -z $n $n Logo.png --out "Pace.iconset/icon_${size}x${size}@2x.png" >/dev/null
 done
 iconutil -c icns Pace.iconset -o 100K-PACE.icns
fi
cp index.html Licenses.txt 100K-PACE.icns "$app/Resources"
cp Info.plist "$app"
swiftc -module-name HundredKPace -target arm64-apple-macosx14.0 ${FLAGS:--O} App.swift Accessories.swift -o "$app/MacOS/100K PACE"
codesign --force --sign - "$app/.."
