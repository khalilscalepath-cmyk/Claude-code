# The Blank Page
Two animated videos (long 16:9, short 9:16) about Stanislav Petrov and the 1983 false alarm. Everything on screen is drawn in code; music and effects are synthesised.

1. `npm i @napi-rs/canvas world-atlas topojson-client d3-geo @fontsource/nunito @fontsource/caveat @fontsource/oswald @fontsource/ibm-plex-mono`
2. `timeline.py takes_dir work_dir` cuts the narration and writes word times
3. `node render.js long work_dir shots work_dir/long_shots.json`, then `audio.py work_dir long` (same for `short`)
4. `build.sh long work_dir out` renders and joins; `srt.py`, `cover.js` make subtitles and thumbnails

`cast.js` characters, `stage.js` room, camera, props and lens finish, `scenes.js` every picture, `plan.js` which picture goes with which words.
