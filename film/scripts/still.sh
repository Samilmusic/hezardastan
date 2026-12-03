#!/bin/bash
# usage: scripts/still.sh <Composition> <frame> [scale] → out/stills/<Composition>-<frame>.jpg
HS=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell
cd "$(dirname "$0")/.."; mkdir -p out/stills
npx remotion still src/index.ts "$1" "out/stills/$1-$2.jpg" --frame="$2" --scale="${3:-1}" --browser-executable=$HS --gl=swangle --image-format=jpeg --jpeg-quality=88 --log=error ${BUNDLE:+--bundle-cache=true} 2>&1 | grep -v -E '^\s*$' | tail -5
