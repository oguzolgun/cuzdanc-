#!/usr/bin/env bash
# Kullanım: bash prepare_hero.sh   (ffmpeg ve python3 gerekir)
set -euo pipefail
FFMPEG_BIN=$(command -v ffmpeg || echo "./node_modules/.pnpm/ffmpeg-static@5.3.0/node_modules/ffmpeg-static/ffmpeg")
SRC="public/hero/src"; OUT="public/hero/frames"; HERO_SRC="public/assets/hero-src"
Q_DESKTOP=86; Q_MOBILE=84; W_DESKTOP=1920; W_MOBILE=1080
CLIPS="intro open_1 open_2 open_3 open_4"

# Her klip için ölü başlangıç/bitiş beklemelerini atlayıp net 36 kare çıkar
clip_params() {
  case "$1" in
    intro)  echo "0.90 3.55 10.44" ;;
    open_1) echo "0.65 6.95 5.22" ;;
    open_2) echo "1.10 6.80 5.30" ;;
    open_3) echo "0.85 7.05 5.15" ;;
    open_4) echo "1.65 6.25 5.77" ;;
  esac
}

for c in $CLIPS; do
  [ -f "$SRC/$c.mp4" ] || { echo "EKSIK: $SRC/$c.mp4"; exit 1; }
  read -r SS DUR EX_FPS <<< "$(clip_params "$c")"
  for set in "desktop:$W_DESKTOP:$Q_DESKTOP" "mobile:$W_MOBILE:$Q_MOBILE"; do
    name=${set%%:*}
    rest=${set#*:}
    w=${rest%%:*}
    q=${rest#*:}
    mkdir -p "$OUT/$name/$c"; rm -f "$OUT/$name/$c/"*.webp
    "$FFMPEG_BIN" -y -loglevel error -ss "$SS" -t "$DUR" -i "$SRC/$c.mp4" -an \
      -vf "fps=${EX_FPS},scale=${w}:-2:flags=lanczos" \
      -frames:v 36 -c:v libwebp -quality "$q" -compression_level 6 "$OUT/$name/$c/%04d.webp"
    # Dinlenme ve başlangıç karelerini doğrudan ultra-net s0.png ile eşitle
    if [ -f "$HERO_SRC/s0.png" ]; then
      if [ "$c" = "intro" ]; then
        "$FFMPEG_BIN" -y -loglevel error -i "$HERO_SRC/s0.png" \
          -vf "scale=${w}:-2:flags=lanczos" -c:v libwebp -quality "$q" -compression_level 6 "$OUT/$name/$c/0036.webp"
      else
        "$FFMPEG_BIN" -y -loglevel error -i "$HERO_SRC/s0.png" \
          -vf "scale=${w}:-2:flags=lanczos" -c:v libwebp -quality "$q" -compression_level 6 "$OUT/$name/$c/0001.webp"
      fi
    fi
  done
done

python3 - <<'PY'
import os, json
out = "public/hero/frames"
clips = ["intro", "open_1", "open_2", "open_3", "open_4"]
data = {"fps": 24, "clips": {c: len(os.listdir(f"{out}/desktop/{c}")) for c in clips}}
json.dump(data, open("public/hero/frames.json", "w"), indent=2)
print(data)
PY
