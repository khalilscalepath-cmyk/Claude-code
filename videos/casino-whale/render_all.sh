#!/bin/bash
# render_all.sh timeline.json out_dir  -> renders the video in 8 pieces, 4 at a time (picture only)
set -e; T=$1; O=$2; mkdir -p $O; N=$(node -e "console.log(Math.round(JSON.parse(require('fs').readFileSync('$T')).dur*30))"); K=8
seq 0 $((K-1)) | xargs -P 4 -I{} sh -c 'node render.js video '$T' '$O'/p{}.mp4 $(({}*'$N'/'$K')) $((({}+1)*'$N'/'$K'))'
for i in $(seq 0 $((K-1))); do echo "file 'p$i.mp4'"; done > $O/list.txt
ffmpeg -v error -y -f concat -safe 0 -i $O/list.txt -c copy $O/picture.mp4; echo "frames $N ok"
