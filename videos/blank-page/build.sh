#!/bin/bash
# build.sh <long|short> <work_dir> <out_dir>   renders in 4 parallel parts, then joins and adds the sound at -14 LUFS
set -e; N=$1; W=$2; O=$3; cd "$(dirname "$0")"; mkdir -p "$O"
D=$(node -p "JSON.parse(require('fs').readFileSync('$W/$N.json')).dur"); : > "$W/$N.txt"; pids=()
for i in 0 1 2 3; do
  a=$(node -p "Math.round($D*30*$i/4)/30"); b=$(node -p "Math.round($D*30*($i+1)/4)/30")
  [ -n "$JOIN_ONLY" ] || { node render.js $N "$W" video "$W/${N}_$i.mp4" $a $b & pids+=($!); }; echo "file '$W/${N}_$i.mp4'" >> "$W/$N.txt"
done
[ -n "$JOIN_ONLY" ] || for p in "${pids[@]}"; do wait $p; done
# level to -14 LUFS with a true-peak limiter (4x oversampled) so nothing crackles
I=$(ffmpeg -hide_banner -i "$W/${N}_mix.wav" -af ebur128 -f null - 2>&1 | grep "I:" | tail -1 | awk '{print $2}')
ffmpeg -v error -y -i "$W/${N}_mix.wav" -af "volume=$(node -p "(-13.8-($I)).toFixed(2)")dB,aresample=192000,alimiter=limit=0.76:attack=4:release=80:level=false,aresample=48000" -c:a pcm_s16le "$W/${N}_final.wav"
ffmpeg -v error -y -f concat -safe 0 -i "$W/$N.txt" -i "$W/${N}_final.wav" -map 0:v -map 1:a -c:v libx264 -preset medium -crf 24 -pix_fmt yuv420p -c:a aac -b:a 256k -movflags +faststart -shortest "$O/blank-page-$N.mp4"
echo BUILT $N
