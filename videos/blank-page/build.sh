#!/bin/bash
# build.sh <long|short> <work_dir> <out_dir>   renders in 4 parallel parts, then joins and adds the sound at -14 LUFS
set -e; N=$1; W=$2; O=$3; cd "$(dirname "$0")"; mkdir -p "$O"
D=$(node -p "JSON.parse(require('fs').readFileSync('$W/$N.json')).dur"); : > "$W/$N.txt"; pids=()
for i in 0 1 2 3; do
  a=$(node -p "Math.round($D*30*$i/4)/30"); b=$(node -p "Math.round($D*30*($i+1)/4)/30")
  node render.js $N "$W" video "$W/${N}_$i.mp4" $a $b & pids+=($!); echo "file '$W/${N}_$i.mp4'" >> "$W/$N.txt"
done
for p in "${pids[@]}"; do wait $p; done
M=$(ffmpeg -hide_banner -i "$W/${N}_mix.wav" -af loudnorm=I=-14:TP=-1.2:LRA=11:print_format=json -f null - 2>&1 | sed -n '/{/,/}/p')
g(){ echo "$M" | grep "\"$1\"" | cut -d'"' -f4; }
ffmpeg -v error -y -f concat -safe 0 -i "$W/$N.txt" -i "$W/${N}_mix.wav" -map 0:v -map 1:a -c:v libx264 -preset medium -crf 19 -pix_fmt yuv420p -af "loudnorm=I=-14:TP=-1.2:LRA=11:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset),aresample=48000" -c:a aac -b:a 192k -movflags +faststart -shortest "$O/blank-page-$N.mp4"
echo BUILT $N
