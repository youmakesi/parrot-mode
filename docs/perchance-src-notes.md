# Parrot Mode — static-image voice chat + video takes

Dark-slate mobile-friendly build. Four classic scripts share window globals
(load order matters: gv → gm → gc-voices → gc, each with a `?v=` cache-buster):

- `src/gv.js` — voice synthesis only: Paradee (heart/isabella/puck/fable),
  SAM retro (robohigh/termretro/termretrohi/retro82), meSpeak librarian,
  device voices via speechSynthesis (live-only, no clips), plus shared audio
  helpers (`padVoiceBlobTail`, `pitchShiftWavBlob`, `wavBlobToMp3` via lamejs,
  pitch plumbing). NOTE: its legacy `geminiRestSynth`/`geminiSynthBlob` are
 Kept for reference only — nothing calls them; all Gemini TTS goes through
  `directGeminiTts` in `gc-voices.js`.
- `src/gm.js` — static canvas stage (`src/images/parrot-mode.jpg`, cover-fit),
  AudioContext → MediaStreamDestination graph, FLUX prompt helpers
  (Polish via generateText + Make via generateImage), and the MediaRecorder
  pipeline (`startChatTake` / `playChatUrl`, MP4 preferred with WebM fallback,
  recorder starts on `playing` + 1.0s trailing buffer).
- `src/gc-voices.js` — voice selection, pitch, Gemini key UI/storage, AND the
  single Gemini TTS function `directGeminiTts(text, voiceName, apiKey)` used by
  BOTH Test and Send (see below). Voice grid + select persist to
  `pm_selected_voice`; pitch slider 0.80–1.25 persisted; key box Save/Clear/Test.
- `src/gc.js` — Chat, Parrot echo mode, personas (Wingman/Hype/80s/Roast/Custom),
  `speakText` playback, `addReplyTakes` downloads (Video.MP4 + Audio.MP3/WAV),
  Say-hi welcome MP3, `loadDefault()`.

## Gemini TTS: the single path (`directGeminiTts`)

`Test`, Chat `Send`, and Parrot `Send` all call the same function — no
secondary fetch exists anywhere:

```js
directGeminiTts("Voice check.", selectedVoice, apiKey)   // Test button
directGeminiTts(clean, gv, _gkey)                         // speakText (Chat + Parrot)
```

What it does: trims/validates the key (falls back to the saved/input key),
normalizes the voice to Title Case (`Aoede…Zephyr`), then POSTs to
`.../models/gemini-2.5-flash-preview-tts:generateContent?key=ENCODED_KEY` with
`Content-Type: application/json` only and body
`{ contents: [{ parts: [{ text: "Read the following transcript aloud verbatim,
with no extra words or commentary:\n\n" + text }] }],
generationConfig: { responseModalities: ["AUDIO"],
speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } } }`
(no `role` field — the transcript prefix stops the model from answering
instead of reading). On HTTP 200 it finds the part with
`parts.find(p => p.inlineData?.data)` (never assumes `parts[0]`), wraps the
24 kHz mono 16-bit PCM in a 44-byte WAV header, and returns a WAV `Blob`.
On failure it throws `Error("HTTP <status>: <Google's exact message>")`, and
both `catch` blocks display the FULL message in the red banner (never sliced).

## Red banner + dismiss

`gemWarnBanner` is rendered by `showGemWarn` (`gv.js`) / `showChatGemWarn`
(`gc-voices.js`) as `<span>message</span><button class="gemx">✕</button>`.
Clicking `✕` calls `hideGemWarn()`/`hideChatGemWarn()` immediately (text
cleared, `hidden = true`). Banner text stays selectable so the full Google
error can be copied.

## Floating Telegram button

`#tgFloatBtn` (in `index.html`): fixed 52 px circle, bottom-right, z-index 60,
Telegram-blue gradient + shadow + hover scale, inline white paper-plane SVG,
opens `https://t.me/parrot_mode_bot` in a new tab. Mobile-safe via
`env(safe-area-inset-bottom)` and extra body bottom padding under 520 px.

## How-tos

- **Enable a Gemini voice:** pick e.g. Aoede → paste free key from Google AI
  Studio → Save → Test (hears "Voice check."-style line via the same path as
  Send). Key stays on-device (`pm_gemini_api_key`).
- **Chat vs Parrot:** Chat = AI persona reply (≤500 chars). Parrot toggle =
  speaks your exact pasted text (≤4000 chars), no AI reply.
- **Personas** shape Chat wording only; the voice always renders the selected
  voice at the pitch-slider rate. Pitch tap-label resets to 1.00x.
- **Downloads:** every reply arms Video.MP4/WebM + Audio.MP3/WAV takes.
- **An error appears?** Read the red banner — it shows Google's full message
  now. Fix the cause (usually key/phrasing), then `✕` to dismiss.
- **Stale JS after saving?** Bump the `?v=` query on the `<script>` tags in
  `index.html` (current: `v=102`).

## Session debrief (what changed, in order)

1. Root-caused `Test` failing 400: it used a separate `new Audio()` playback
   path and the header-auth + `role:"user"` payload. Unified everything onto
   one `geminiRestSynth` (`?key=`, no role), wired Test to it + `playChatUrl`,
   removed the `"Gemini Test failed"` branch, cache-busted (`?v=99`).
2. Split `src/gc.js` (~48 KB) into `src/gc-voices.js` (~34 KB: voices, pitch,
   key UI, Test) + `src/gc.js` (~25 KB: chat/parrot/personas/playback),
   load order gv → gm → gc-voices → gc (`?v=100`).
3. Replaced the `gv.js` call chain with self-contained `directGeminiTts`
   (bypasses `gv.js` entirely); Test + `speakText` both use it; full error
   messages in the banner (`?v=101`).
4. Fixed the "model tried to generate text" 400: transcript-prefix
   instruction + `find(inlineData)` extraction; added the banner `✕` button
   (`?v=102`).
5. Added the floating Telegram button (`#tgFloatBtn`).
6. Debug: static verification green — all 4 scripts parse, exactly one
   `directGeminiTts` definition, both call sites correct, zero legacy
   `geminiSynthBlob(`/`geminiRestSynth(` calls outside `gv.js`, zero error
   truncations, banner/button/markup present, load order ascending.
   (Live `page_eval` browser testing was skipped throughout per instructions —
   worth one real Test-tap + Send on device when convenient.)
