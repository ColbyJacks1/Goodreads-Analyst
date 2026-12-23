# Roast video

Source for the 25-second video in the main README. All lines and numbers come from the demo library in `lib/demo-data.ts`.

- `script.md`: scene times and sound effects
- `graphics/world.html`: the animation
- `make_music.py`: makes the music track, `music.wav`
- `style.json`: colors

It is built with the `video-explainer` skill for Claude Code. Run `make_music.py music.wav` first (it needs numpy), then the skill's `render.py` on this folder.

The font in `media/` is Bricolage Grotesque, Copyright 2022 The Bricolage Grotesque Project Authors (https://github.com/ateliertriay/bricolage), used under the [SIL Open Font License 1.1](https://openfontlicense.org).
