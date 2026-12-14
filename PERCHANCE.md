# Perchance setup

Lists panel (left): keep the contents of [main.pjs](main.pjs) unchanged. The three `{import:...}` plugins and `$meta` only work inside Perchance.

HTML panel (right): replace everything with this one line:

```html
<script src="https://youmakesi.github.io/parrot-mode/src/boot/boot.js?v=20261214b" charset="utf-8"></script>
```

Save, then open perchance.org/parrot-mode. Saved voices, pitch, persona and Gemini key live in the generator's own localStorage, so they carry over.
