# Parrot Mode

Parrot Mode is an à la carte spin-off version of Sinfinite and Anime Gold SI: a static-image voice chat where you pick a voice, chat or paste a script in Parrot mode, and download every spoken reply as a video clip.

Live: [youmakesi.github.io/parrot-mode](https://youmakesi.github.io/parrot-mode/) · Perchance: [perchance.org/parrot-mode](https://perchance.org/parrot-mode)

## How it is built

This repo is the source of truth for the page. Perchance loads one line:

```html
<script src="https://youmakesi.github.io/parrot-mode/src/boot/boot.js?v=20261214g" charset="utf-8"></script>
```

`src/boot/boot.js` checks the host (this Pages site or the official `parrot-mode` generator), sets `window.PARROT_MODE_BASE`, then loads the styles, injects the HTML partials and runs the scripts in order. `index.html` runs the same boot for the standalone Pages site.

```
index.html              Pages entry
main.pjs                Perchance lists panel (stays in Perchance)
src/boot/boot.js        host gate + loader
src/css/                base, components, overlays, footer
src/partials/           app, help, footer markup
src/js/                 safety-filter (SFW word filter, same list as Sinfinite) → gv (voices) → gm (stage, recorder) → gc-voices (voice UI, Gemini TTS) → gc (chat) → ui-toggles
src/assets/             parrot artwork and audio
docs/                   original Perchance file notes
```

## Perchance-only parts

Chat, Polish and Make image use `root.generateText` and `root.generateImage` from the plugins imported in `main.pjs` (`ai-text-plugin`, `text-to-image-plugin`, `kv-plugin`). They only exist inside Perchance. On the standalone Pages site the built-in voices, Parrot echo, uploads, Gemini voices (your own key) and video takes still work.

## Updating

After any change, bump `?v=` in `src/boot/boot.js` (`VERSION`) and `index.html`, then the Perchance loader line.

The app footer is the Sinfinite footer without the music info and the copying or license notices.
