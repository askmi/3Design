#!/bin/bash
# Долгий счёт из замороженной сцены. Готовые файлы пропускаются, поэтому после остановки
# достаточно запустить снова:
# nohup caffeinate -i scripts/blender/night.sh >> .preview/blender/night.log 2>&1 &
cd "$(dirname "$0")/../.." || exit 1
lock=.preview/blender/night.pid
if [ -f "$lock" ] && kill -0 "$(cat "$lock")" 2>/dev/null; then echo "Счёт уже идёт, процесс $(cat "$lock")"; exit 1; fi
echo $$ > "$lock"
trap 'rm -f "$lock"' EXIT

run() {
  local script=$1; shift
  echo "$(date '+%H:%M') $script $*"
  nice -n 10 /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 \
    -P "scripts/blender/$script" -- "$@" 2>&1 | grep --line-buffered -E '^(Кадр|Грань|room|mirror)|Error'
  [ "${PIPESTATUS[0]}" = 0 ] || { failed=1; echo "$(date '+%H:%M') СБОЙ: $script $*"; }
}
final=.preview/realism/final failed=

[ -f $final/proxy.bin ] || run proxy.py $final/proxy.bin
run pano.py --station centre --light lamps,strips --size 512 --exr --out $final/light
frame="--out final --samples 200 --threshold .012 --skip"
run render.py vanity,shower,gallery-mirror,gallery-shower $frame
run render.py vanity,shower --light evening $frame
run render.py door,shelf,drain,wc,switches,shelves,depth,return,divider,wand,sink,rail,grain $frame
for light in day evening; do run pano.py --station centre,basin,door,shower,rail,middle --light $light; done
[ -z "$failed" ] && echo "$(date '+%H:%M') вечер готов"
echo "$(date '+%H:%M') Готово"
