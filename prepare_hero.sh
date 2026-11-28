#!/usr/bin/env bash
# Kullanım: bash prepare_hero.sh   (ffmpeg ve python3 gerekir)
set -euo pipefail
FFMPEG_BIN=$(command -v ffmpeg || echo "./node_modules/.pnpm/ffmpeg-static@5.3.0/node_modules/ffmpeg-static/ffmpeg")
SRC="public/hero/src"; OUT="public/hero/frames"
Q_DESKTOP=86; Q_MOBILE=84; W_DESKTOP=1920; W_MOBILE=1080
CLIPS="intro open_1 open_2 open_3 open_4"

for c in $CLIPS; do
  [ -f "$SRC/$c.mp4" ] || { echo "EKSIK: $SRC/$c.mp4"; exit 1; }
  for set in "desktop:$W_DESKTOP:$Q_DESKTOP" "mobile:$W_MOBILE:$Q_MOBILE"; do
    name=${set%%:*}
    rest=${set#*:}
    w=${rest%%:*}
    q=${rest#*:}
    mkdir -p "$OUT/$name/$c"; rm -f "$OUT/$name/$c/"*.webp
    if [ "$c" = "open_1" ]; then
      if [ "$name" = "desktop" ]; then
        VF="fps=16,scale=${w}:-2:flags=lanczos,unsharp=5:5:0.45:5:5:0.0"
      else
        VF="fps=16,scale=${w}:-2:flags=lanczos"
      fi
    else
      VF="fps=8,scale=${w}:-2:flags=lanczos"
    fi
    "$FFMPEG_BIN" -y -loglevel error -i "$SRC/$c.mp4" -an \
      -vf "$VF" \
      -c:v libwebp -quality "$q" -compression_level 6 "$OUT/$name/$c/%04d.webp"
  done
done

python3 - <<'PY'
import os, json
out = "public/hero/frames"
clips = ["intro", "open_1", "open_2", "open_3", "open_4"]
data = {"fps": 16, "clips": {c: len(os.listdir(f"{out}/desktop/{c}")) for c in clips}}
json.dump(data, open("public/hero/frames.json", "w"), indent=2)
print(data)
PY
