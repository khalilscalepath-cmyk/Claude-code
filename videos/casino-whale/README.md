# He Won $6 Million. So They Invited Him Back.

A five-minute true story told with playing cards: people are court cards, the casino is a house of cards, money is chips. Drawings, voice, music and sound effects are all made in code, with no paid tools and no stock material.

| File | What it does |
| --- | --- |
| `script.js` | The narration, line by line, and which shot plays under each line. **Start here to change the story.** |
| `look.js` | The card style: court figures, suits, chips, felt |
| `shots.js` | The animated shots |
| `audio.py` | Score and effects for this film. Instruments and mixer come from `../casino-trap/audio.py` |
| `voice.py`, `align.py`, `timeline.py` | Free narration (Kokoro-82M, runs locally), word timing, shot timing and captions |
| `render.js`, `render_all.sh`, `pick.js` | Draw the frames, or preview chosen shots |
| `thumb.js` | Thumbnail |
| `out/` | Finished files. The MP4 is not committed because of its size |

To rebuild, follow the steps in `../casino-trap/README.md`, with two changes: set `VOICE=am_puck` when running `voice.py`, and also install `@fontsource/alfa-slab-one` and `@fontsource/libre-caslon-text`.
