# Why You Can't Beat a Casino

A 9-minute animated explainer made entirely in code: drawings, voice, music and sound effects. No paid tools and no stock material.

| File | What it does |
| --- | --- |
| `script.js` | The narration, line by line, and which shot plays under each line. **Start here to change the story.** |
| `lib.js`, `sets.js` | Characters and props; backgrounds |
| `shots1.js`, `shots2.js` | The animated shots |
| `voice.py` | Free narration with Kokoro-82M (Apache 2.0, runs locally) |
| `align.py`, `timeline.py` | Finds when each word is spoken, then builds the shot timing and the captions |
| `audio.py` | Synthesises the score and sound effects, and mixes them under the voice |
| `render.js`, `render_all.sh` | Draws the frames. `render.js sheet` gives a contact sheet for checking |
| `thumb.js` | Thumbnail |
| `out/` | Finished files. The MP4 is not committed because of its size |

## Rebuild

Needs Node, ffmpeg, Python 3.11+, and the Kokoro ONNX model (`model.onnx`, `voices.npz`).

    npm i @napi-rs/canvas @fontsource/luckiest-guy @fontsource/patrick-hand
    pip install kokoro-onnx soundfile faster-whisper scipy
    mkdir -p work/vo && node dump.js work/script.json
    python voice.py work/script.json work/vo model.onnx voices.npz
    python align.py work/script.json work/vo work/al 0 2 & python align.py work/script.json work/vo work/al 1 2; wait
    python timeline.py work
    python audio.py work music & python audio.py work sfx; wait; python audio.py work mix
    CRF=22 PRESET=faster ./render_all.sh work/timeline.json work/pic
    ffmpeg -i work/mix.wav -af "aresample=192000,alimiter=level_in=1.62:limit=0.82:attack=3:release=90:level=0,aresample=48000" work/master.wav
    ffmpeg -i work/pic/picture.mp4 -i work/master.wav -c:v copy -c:a aac -b:a 192k -movflags +faststart out/video.mp4

For a new topic, rewrite `script.js` and reuse or add shots. Everything else re-times itself to the new narration.
