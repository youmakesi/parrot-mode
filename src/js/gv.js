/* Parrot Mode part 1: voice synthesis (Paradee / SAM retro / meSpeak / Gemini / device). */
var PITCH_LS = "parrotmode_pitch";
/* Single main intro audio for the "Say hi" button: exact pre-rendered welcome MP3.
   Played directly every time at native 1.0 speed/pitch (no TTS, no stitching). */
var WELCOME_AUDIO_URL = ((window.PARROT_MODE_BASE||"")+"src/assets/audio/parrot_mode.mp3");
/* Primary Gemini key storage (unmasked real key). Secondary legacy key
   GEMINI_KEY_LS ("parrotmode_gemkey") is kept in sync for TTS compat.
   Never store the "**** (Saved...)" display mask. */
var GEMINI_KEY_PRIMARY = "pm_gemini_api_key";
var savedGeminiApiKey = "";
function parrotEchoOn() {
  try { if (typeof parrotMode !== "undefined" && parrotMode) return true; } catch (e) {}
  try { if (typeof window !== "undefined" && window.parrotMode) return true; } catch (e2) {}
  try { var m = document.getElementById("modeParrot"); if (m && m.checked) return true; } catch (e3) {}
  return false;
}
function getPitchVal() {
  try {
    var el = document.getElementById("pitchRange");
    var v = el ? parseFloat(el.value) : NaN;
    if (!(v >= 0.8 && v <= 1.25)) {
      try { v = parseFloat(window.localStorage.getItem(PITCH_LS)); } catch (eS) { v = NaN; }
    }
    if (!(v >= 0.8 && v <= 1.25)) v = 1;
    return Math.round(v * 100) / 100;
  } catch (e) { return 1; }
}
function applyPitchToAudio(a) {
  try {
    if (!a) return;
    var p = getPitchVal();
    var shifted = (typeof p === "number" && isFinite(p) && Math.abs(p - 1) > 0.005);
    try { a.playbackRate = shifted ? p : 1; } catch (eR) {}
    try { a.preservesPitch = !shifted; } catch (eP) {}
    try { a.mozPreservesPitch = !shifted; } catch (eM) {}
    try { a.webkitPreservesPitch = !shifted; } catch (eWk) {}
  } catch (e) {}
}
var PARADEE_URL = "https://user.uploads.dev/file/91f283a1bf1d6e318062d04ca4ef3cc6.js";
var PARADEE_LAME_URL = "https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.all.js";
var paradeePromise = null, aiVoiceExt = "mp3";
function cleanSpeech(t, max) {
  var lim = (+max > 0) ? Math.floor(+max) : 1200;
  return String(t || "").split("\n").map(function (ln) {
    return ln.replace(/^\s*(?:[\d]+[.)\]]|[-*#>•–—])\s+/, "").replace(/[*_`#]/g, "").replace(/https?:\S+/g, "").trim();
  }).filter(Boolean).join("\n").slice(0, lim);
}
function ensureParadee() {
  if (!paradeePromise) {
    paradeePromise = import(PARADEE_URL).then(function (m) { return m.createParadee({ urls: { lame: PARADEE_LAME_URL } }); })
      .catch(function (e) { paradeePromise = null; throw e; });
  }
  return paradeePromise;
}
var VOICE_TAIL_SEC = 0;
function voiceTailWavBlob(samples, sr) {
  try {
    var n = samples.length, wav = new ArrayBuffer(44 + n * 2), dv = new DataView(wav);
    var w4 = function (o, s) { for (var q = 0; q < 4; q++) dv.setUint8(o + q, s.charCodeAt(q)); };
    w4(0, "RIFF"); dv.setUint32(4, 36 + n * 2, true); w4(8, "WAVE"); w4(12, "fmt ");
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    w4(36, "data"); dv.setUint32(40, n * 2, true);
    for (var j = 0; j < n; j++) { var v = Math.round(samples[j] * 32767); if (v > 32767) v = 32767; else if (v < -32768) v = -32768; dv.setInt16(44 + j * 2, v, true); }
    return new Blob([wav], { type: "audio/wav" });
  } catch (e) { return null; }
}
function wavNativeRate(ab) {
  try {
    if (!ab || ab.byteLength < 44) return 0;
    var dv = new DataView(ab);
    var riff = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    var wave = String.fromCharCode(dv.getUint8(8), dv.getUint8(9), dv.getUint8(10), dv.getUint8(11));
    if (riff !== "RIFF" || wave !== "WAVE") return 0;
    var sr = dv.getUint32(24, true);
    if (sr >= 8000 && sr <= 96000) return sr;
  } catch (e) {}
  return 0;
}
function newDecodeContext(ab) {
  try {
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    var sr = wavNativeRate(ab);
    if (sr) { try { return new Ctor({ sampleRate: sr }); } catch (eH) {} }
    return new Ctor();
  } catch (e) { return null; }
}
function padVoiceBlobTail(blob) {
  return new Promise(function (resolve) {
    try {
      if (!blob || blob._tailPadded) { resolve(null); return; }
      var abP = null;
      try { abP = blob.arrayBuffer(); } catch (eA) { resolve(null); return; }
      var decode = function (ab) {
        try {
          if (!ab || !ab.byteLength) { resolve(null); return; }
          var tmp = null;
          try { tmp = newDecodeContext(ab); } catch (eN) { tmp = null; }
          if (!tmp) { resolve(null); return; }
          var finishTmp = function () { try { var p = tmp.close(); if (p && p.catch) p.catch(function () {}); } catch (eC) {} };
          var onBuf = function (buf) {
            try {
              if (!buf || !(buf.length > 0)) { finishTmp(); resolve(null); return; }
              var sr = buf.sampleRate || 24000, chs = buf.numberOfChannels || 1, len = buf.length;
              var mono = new Float32Array(len), c, i;
              try {
                if (chs === 1) { mono.set(buf.getChannelData(0)); }
                else { for (c = 0; c < chs; c++) { var d = buf.getChannelData(c); for (i = 0; i < len; i++) mono[i] += d[i] / chs; } }
              } catch (eM) { try { mono.set(buf.getChannelData(0)); } catch (eM2) { finishTmp(); resolve(null); return; } }
              var out = new Float32Array(len + Math.floor(sr * VOICE_TAIL_SEC));
              out.set(mono, 0);
              finishTmp();
              var w = null;
              try { w = voiceTailWavBlob(out, sr); } catch (eW) { w = null; }
              if (w) { try { w._tailPadded = true; } catch (eF) {} }
              resolve(w || null);
            } catch (eB) { try { finishTmp(); } catch (eC2) {} resolve(null); }
          };
          try {
            var pr = tmp.decodeAudioData(ab.slice(0), onBuf, function () { try { finishTmp(); } catch (eC3) {} resolve(null); });
            if (pr && pr.then) pr.then(onBuf, function () { try { finishTmp(); } catch (eC4) {} resolve(null); });
          } catch (eD) { try { finishTmp(); } catch (eC5) {} resolve(null); }
        } catch (eDec) { resolve(null); }
      };
      if (abP && abP.then) abP.then(decode, function () { resolve(null); });
      else decode(abP);
    } catch (e) { resolve(null); }
  });
}
var samPromise = null;
function ensureSam() {
  if (samPromise) return samPromise;
  samPromise = import("https://cdn.jsdelivr.net/npm/sam-js@0.3.1/dist/samjs.esm.min.js").then(function (m) { return m.default || m.SamJs || m; }).catch(function () {
    return import("https://esm.sh/sam-js@0.3.1").then(function (m2) { return m2.default || m2.SamJs || m2; }).catch(function (e2) { samPromise = null; throw e2; });
  });
  return samPromise;
}
function withTimeout(promise, ms, label) {
  return new Promise(function (resolve, reject) {
    var done = false;
    var to = setTimeout(function () { if (!done) { done = true; reject(new Error(label || "timed out")); } }, ms || 150000);
    promise.then(function (v) { if (!done) { done = true; try { clearTimeout(to); } catch (e) {} resolve(v); } },
      function (e) { if (!done) { done = true; try { clearTimeout(to); } catch (e2) {} reject(e); } });
  });
}
function paradeeSayWav(tts, text, voice) {
  try { aiVoiceExt = "wav"; } catch (eX) {}
  if (tts && typeof tts.sayWav === "function") return tts.sayWav(text, { voice: voice || "heart" });
  try { aiVoiceExt = "mp3"; } catch (eY) {}
  return tts.say(text, { voice: voice || "heart" });
}
function samWavBlob(samples, sr) {
  var n = samples.length, peak = 0, i;
  for (i = 0; i < n; i++) { var a = samples[i] < 0 ? -samples[i] : samples[i]; if (a > peak) peak = a; }
  var g = (peak > 0.01) ? (0.89 / peak) : 1;
  var fade = Math.min(n >> 2, Math.floor(sr * 0.005));
  for (i = 0; i < fade; i++) { var k = i / fade; samples[i] *= k; samples[n - 1 - i] *= k; }
  var wav = new ArrayBuffer(44 + n * 2), dv = new DataView(wav);
  var w4 = function (o, s) { for (var q = 0; q < 4; q++) dv.setUint8(o + q, s.charCodeAt(q)); };
  w4(0, "RIFF"); dv.setUint32(4, 36 + n * 2, true); w4(8, "WAVE"); w4(12, "fmt ");
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  w4(36, "data"); dv.setUint32(40, n * 2, true);
  for (var j = 0; j < n; j++) { var v = Math.round(samples[j] * g * 32767); if (v > 32767) v = 32767; else if (v < -32768) v = -32768; dv.setInt16(44 + j * 2, v, true); }
  return new Blob([wav], { type: "audio/wav" });
}
var SAM_PRESETS = {
  termretro: { pitch: 48, speed: 72, mouth: 150, throat: 150 },
  termretrohi: { pitch: 42, speed: 74, mouth: 150, throat: 155 },
  retro82: { pitch: 36, speed: 76, mouth: 145, throat: 145 }
};
function chunkWords(text) {
  var words = String(text || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean), chunks = [], cur = "", w;
  for (w = 0; w < words.length; w++) {
    var add = String(words[w]).replace(/[^A-Za-z0-9.,?'!\-]/g, "") || String(words[w]).replace(/[^\x20-\x7E]/g, "");
    if (!add) continue;
    var trial = cur ? (cur + " " + add) : add;
    if (trial.length > 150) { if (cur) chunks.push(cur); cur = add; } else cur = trial;
  }
  if (cur) chunks.push(cur);
  if (!chunks.length) chunks.push("Hello.");
  return chunks;
}
function synthRetroVoice(text, mode) {
  var clean = String(text || "").replace(/\s+/g, " ").trim().slice(0, 4000) || "Hello.";
  var opts = SAM_PRESETS[mode] || { pitch: 114, speed: 72, mouth: 150, throat: 110 };
  return ensureSam().then(function (Sam) {
    var chunks = chunkWords(clean), sr = 22050, gap = Math.floor(sr * 0.12), parts = [], c;
    var realLog = null;
    try { realLog = console.log; console.log = function () {}; } catch (eL) {}
    try {
      var voice = null;
      try { voice = new Sam(opts); } catch (eI) { voice = null; }
      for (c = 0; c < chunks.length; c++) {
        var out = null;
        try { out = voice ? voice.buf32(chunks[c]) : null; } catch (eS) { out = null; }
        if (!out || out === false || !out.length) continue;
        var cp = new Float32Array(out.length); cp.set(out); parts.push(cp);
      }
    } finally { try { if (realLog) console.log = realLog; } catch (eR) {} }
    if (!parts.length) throw new Error("sam_empty");
    var total = 0, p;
    for (p = 0; p < parts.length; p++) total += parts[p].length + gap;
    var flat = new Float32Array(Math.max(1, total - gap)), pos = 0;
    for (p = 0; p < parts.length; p++) { flat.set(parts[p], pos); pos += parts[p].length; if (p < parts.length - 1) pos += gap; }
    try { aiVoiceExt = "wav"; } catch (eW) {}
    return samWavBlob(flat, sr);
  }).catch(function () {
    return ensureParadee().then(function (tts) { return paradeeSayWav(tts, clean, "heart"); });
  });
}
var meSpeakPromise = null;
function ensureMeSpeak() {
  if (meSpeakPromise) return meSpeakPromise;
  meSpeakPromise = import("https://esm.sh/mespeak@2.0.2/src/index.js").then(function (m) {
    var ms = m.default || m, J = "https://cdn.jsdelivr.net/npm/mespeak@2.0.2";
    return new Promise(function (resolve, reject) {
      var to = setTimeout(function () { reject(new Error("mespeak_timeout")); }, 30000);
      try {
        var goVoice = function () {
          try {
            try { if (typeof ms.isVoiceLoaded === "function" && ms.isVoiceLoaded("en-us")) { clearTimeout(to); resolve(ms); return; } } catch (eI) {}
            ms.loadVoice(J + "/voices/en/en-us.json", function (ok) {
              if (ok) { clearTimeout(to); resolve(ms); } else { clearTimeout(to); reject(new Error("voice")); }
            });
          } catch (eV) { clearTimeout(to); reject(eV); return; }
          setTimeout(function () { try { clearTimeout(to); reject(new Error("voice_timeout")); } catch (eT) {} }, 20000);
        };
        var needCfg = true;
        try { needCfg = !(typeof ms.isConfigLoaded === "function" && ms.isConfigLoaded()); } catch (eC) { needCfg = true; }
        if (!needCfg) goVoice();
        else {
          try { ms.loadConfig(J + "/src/mespeak_config.json"); } catch (eL) { clearTimeout(to); reject(eL); return; }
          var n = 0, iv = setInterval(function () {
            var ok = false;
            try { ok = !!(typeof ms.isConfigLoaded === "function" && ms.isConfigLoaded()); } catch (eQ) {}
            if (ok) { clearInterval(iv); goVoice(); }
            else if (++n > 200) { clearInterval(iv); clearTimeout(to); reject(new Error("config_timeout")); }
          }, 100);
        }
      } catch (e) { clearTimeout(to); reject(e); }
    });
  }).catch(function (e) { meSpeakPromise = null; throw e; });
  return meSpeakPromise;
}
function synthLibrarianVoice(text) {
  var clean = String(text || "").replace(/\s+/g, " ").trim().slice(0, 4000) || "Hello.";
  return ensureMeSpeak().then(function (ms) {
    var chunks = chunkWords(clean);
    var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext, dc = null;
    try { dc = new OC(1, 44100, 44100); } catch (eO) { dc = null; }
    return (async function () {
      var parts = [], sr = 22050, c;
      for (c = 0; c < chunks.length; c++) {
        var wavArr = null;
        try { wavArr = ms.speak(chunks[c], { variant: "f2", pitch: 60, speed: 160, wordgap: 1, rawdata: "array" }); } catch (eS) { wavArr = null; }
        if (!wavArr || !wavArr.length) continue;
        var bytes = new Uint8Array(wavArr), audio = null;
        try { if (dc && dc.decodeAudioData) audio = await dc.decodeAudioData(bytes.buffer.slice(0)); } catch (eD) { audio = null; }
        if (!audio) continue;
        try { sr = audio.sampleRate || sr; } catch (eR) {}
        var ch0 = audio.getChannelData(0), mono = new Float32Array(ch0.length), i;
        if (audio.numberOfChannels > 1) { try { var ch1 = audio.getChannelData(1); for (i = 0; i < ch0.length; i++) mono[i] = (ch0[i] + ch1[i]) * 0.5; } catch (eM) { mono.set(ch0); } }
        else mono.set(ch0);
        parts.push(mono);
      }
      if (!parts.length) throw new Error("mespeak_empty");
      var gap = Math.floor(sr * 0.12), total = 0, p;
      for (p = 0; p < parts.length; p++) total += parts[p].length + gap;
      var flat = new Float32Array(Math.max(1, total - gap)), pos = 0;
      for (p = 0; p < parts.length; p++) { flat.set(parts[p], pos); pos += parts[p].length; if (p < parts.length - 1) pos += gap; }
      try { aiVoiceExt = "wav"; } catch (eW) {}
      return samWavBlob(flat, sr);
    })();
  }).catch(function () {
    return ensureParadee().then(function (tts) { return paradeeSayWav(tts, clean, "heart"); });
  });
}
function sayWithVoice(text, voice) {
  if (voice === "robohigh" || SAM_PRESETS[voice]) return synthRetroVoice(text, voice);
  if (voice === "librarian") return synthLibrarianVoice(text);
  return ensureParadee().then(function (tts) { return paradeeSayWav(tts, text, voice); });
}
var GEMINI_VOICES = ["Aoede", "Leda", "Zephyr", "Kore", "Puck", "Charon", "Fenrir"];
var GEMINI_MENU_PREFIX = "gemini-";
var GEMINI_MENU_DEFS = [["gemini-aoede", "Gemini · Aoede · girl (BYOK)"], ["gemini-leda", "Gemini · Leda · girl (BYOK)"], ["gemini-zephyr", "Gemini · Zephyr · girl (BYOK)"], ["gemini-kore", "Gemini · Kore · girl (BYOK)"], ["gemini-puck", "Gemini · Puck · guy (BYOK)"], ["gemini-charon", "Gemini · Charon · guy (BYOK)"], ["gemini-fenrir", "Gemini · Fenrir · guy (BYOK)"]];
var GEMINI_KEY_LS = "parrotmode_gemkey";
var GEMINI_KEY_OLD = ["sinfinite_gemini_api_key", "sinfinite_gemini_key"];
var GEMINI_VOICE_LS = "parrotmode_gemini_voice";
var GEMINI_MODEL = "models/gemini-2.5-flash-preview-tts";
var GEMINI_SR = 24000;
function geminiGetKey() {
  try {
    var k = null;
    try { k = window.localStorage.getItem("pm_gemini_api_key"); } catch (e0) { k = null; }
    if (typeof k === "string" && k.trim() && !k.trim().startsWith("****")) { try { savedGeminiApiKey = k.trim(); } catch (eS0) {} return k.trim(); }
    try { k = window.localStorage.getItem(GEMINI_KEY_LS); } catch (e1) {}
    if (typeof k === "string" && k.trim() && !k.trim().startsWith("****")) {
      try { savedGeminiApiKey = k.trim(); } catch (eS1) {}
      try { window.localStorage.setItem("pm_gemini_api_key", k.trim()); } catch (eM1) {}
      return k.trim();
    }
    for (var i = 0; i < GEMINI_KEY_OLD.length; i++) {
      var o = null;
      try { o = window.localStorage.getItem(GEMINI_KEY_OLD[i]); } catch (e2) {}
      if (typeof o === "string" && o.trim() && !o.trim().startsWith("****")) {
        var kk = o.trim();
        try { window.localStorage.setItem(GEMINI_KEY_LS, kk); } catch (eM) {}
        try { window.localStorage.setItem("pm_gemini_api_key", kk); } catch (eM0) {}
        try { savedGeminiApiKey = kk; } catch (eS2) {}
        return kk;
      }
    }
    try { if (typeof savedGeminiApiKey === "string" && savedGeminiApiKey.trim() && !savedGeminiApiKey.trim().startsWith("****")) return savedGeminiApiKey.trim(); } catch (eS3) {}
  } catch (e) {}
  return "";
}
function geminiSetKey(k) {
  try {
    var v = String(k || "").trim();
    if (!v || v.startsWith("****")) return false;
    try { localStorage.setItem('pm_gemini_api_key', v); } catch (eP0) {}
    try { window.localStorage.setItem("pm_gemini_api_key", v); } catch (eP0b) {}
    window.localStorage.setItem(GEMINI_KEY_LS, v);
    try { savedGeminiApiKey = v; } catch (eS) {}
    return true;
  } catch (e) { return false; }
}
try {
  var _initK = "";
  try { _initK = window.localStorage.getItem("pm_gemini_api_key") || ""; } catch (eI0) { _initK = ""; }
  if (!_initK) { try { _initK = window.localStorage.getItem(GEMINI_KEY_LS) || ""; } catch (eI1) { _initK = ""; } }
  if (typeof _initK === "string" && _initK.trim() && !_initK.trim().startsWith("****")) { try { savedGeminiApiKey = _initK.trim(); } catch (eIS) {} }
} catch (eInit) {}
function geminiResolveApiKey(keyOverride) {
  try {
    if (typeof keyOverride === "string" && keyOverride.trim() && !keyOverride.trim().startsWith("****")) {
      try { savedGeminiApiKey = keyOverride.trim(); } catch (eS4) {}
      return keyOverride.trim();
    }
  } catch (eK0) {}
  try {
    var inputEl = document.getElementById("gemini-key-input");
    const apiKey = (inputEl.value && !inputEl.value.startsWith('****') ? inputEl.value.trim() : '') || savedGeminiApiKey || localStorage.getItem('pm_gemini_api_key');
    if (typeof apiKey === "string" && apiKey.trim() && !apiKey.trim().startsWith("****")) {
      try { savedGeminiApiKey = apiKey.trim(); } catch (eS5) {}
      return apiKey.trim();
    }
  } catch (eK1) {}
  try {
    var fb = "";
    try { fb = geminiGetKey(); } catch (eF) { fb = ""; }
    if (typeof fb === "string" && fb.trim()) return fb.trim();
  } catch (eK2) {}
  return "";
}
function gemBannerRender(b, msg, hideFn) {
  try {
    var m = String(msg || "");
    while (b.firstChild) { try { b.removeChild(b.firstChild); } catch (eR) { break; } }
    if (!m) { try { b.textContent = ""; } catch (eT) {} b.hidden = true; return; }
    var s = document.createElement("span");
    try { s.textContent = m; s.style.flex = "1"; s.style.minWidth = "0"; } catch (eS) {}
    var x = document.createElement("button");
    try {
      x.type = "button"; x.textContent = "✕"; x.className = "gemx";
      x.setAttribute("aria-label", "Dismiss error"); x.title = "Dismiss";
      x.addEventListener("click", function (e) { try { if (e && e.stopPropagation) e.stopPropagation(); } catch (eS2) {} try { hideFn(); } catch (eH) {} });
    } catch (eX) {}
    try { b.appendChild(s); } catch (eA) {}
    try { b.appendChild(x); } catch (eA2) {}
    b.hidden = false;
  } catch (e) {}
}
function showGemWarn(msg) {
  try {
    var b = document.getElementById("gemWarnBanner");
    if (!b) return;
    if (!msg) { hideGemWarn(); return; }
    gemBannerRender(b, msg, hideGemWarn);
    try { if (b.scrollIntoView) b.scrollIntoView({ block: "nearest" }); } catch (eS) {}
  } catch (e) {}
}
function hideGemWarn() {
  try {
    var b = document.getElementById("gemWarnBanner");
    if (b) { try { b.textContent = ""; } catch (eT) {} b.hidden = true; }
  } catch (e) {}
}
function geminiHasKey() { try { return !!geminiGetKey(); } catch (e) { return false; } }
function geminiGetVoice() {
  try {
    var v = null;
    try { v = window.localStorage.getItem(GEMINI_VOICE_LS); } catch (e1) {}
    if (typeof GEMINI_VOICES !== "undefined" && GEMINI_VOICES.indexOf(v) >= 0) return v;
  } catch (e) {}
  return "Aoede";
}
function geminiSetVoice(v) {
  try { if (typeof GEMINI_VOICES !== "undefined" && GEMINI_VOICES.indexOf(v) >= 0) { try { window.localStorage.setItem(GEMINI_VOICE_LS, v); } catch (e1) {} } } catch (e) {}
}
function geminiMenuVoice(v) {
  try {
    var s2 = String(v || "").toLowerCase();
    if (s2.indexOf(GEMINI_MENU_PREFIX) !== 0) return null;
    var raw = s2.slice(7);
    var name = raw.charAt(0).toUpperCase() + raw.slice(1);
    if (typeof GEMINI_VOICES !== "undefined" && GEMINI_VOICES.indexOf(name) >= 0) return name;
  } catch (e) {}
  return null;
}
function geminiB64ToBytes(b64) {
  try {
    var s = String(b64 || "").replace(/\s+/g, "");
    if (!s) return null;
    var bin = window.atob(s);
    var n = bin.length;
    var out = new Uint8Array(n);
    for (var i = 0; i < n; i++) out[i] = bin.charCodeAt(i) & 255;
    return out;
  } catch (e) { return null; }
}
function geminiPcmBytesToFloat(bytes) {
  try {
    var n = Math.floor(bytes.length / 2);
    if (n <= 0) return null;
    var out = new Float32Array(n);
    for (var i = 0; i < n; i++) { var sv = bytes[i * 2] | (bytes[i * 2 + 1] << 8); if (sv >= 32768) sv -= 65536; out[i] = sv / 32768; }
    return out;
  } catch (e) { return null; }
}
function geminiRestUrl() { try { return "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent"; } catch (e) { return ""; } }
var lameLoadPromise = null;
function ensureLame() {
  return new Promise(function (resolve) {
    try {
      if (typeof window !== "undefined" && window.lamejs && window.lamejs.Mp3Encoder) { resolve(window.lamejs); return; }
      if (lameLoadPromise) { lameLoadPromise.then(function (l) { resolve(l); }, function () { resolve(null); }); return; }
      var src = "";
      try { src = (typeof PARADEE_LAME_URL === "string") ? PARADEE_LAME_URL : ""; } catch (eU) { src = ""; }
      if (!src) { resolve(null); return; }
      lameLoadPromise = new Promise(function (res2) {
        try {
          var s = document.createElement("script");
          s.src = src;
          s.onload = function () { try { res2((window.lamejs && window.lamejs.Mp3Encoder) ? window.lamejs : null); } catch (eL) { res2(null); } };
          s.onerror = function () { res2(null); };
          document.head.appendChild(s);
          setTimeout(function () { try { res2((window.lamejs && window.lamejs.Mp3Encoder) ? window.lamejs : null); } catch (eT) { res2(null); } }, 30000);
        } catch (e) { res2(null); }
      });
      lameLoadPromise.then(function (l) { resolve(l); }, function () { resolve(null); });
    } catch (e) { try { resolve(null); } catch (e2) {} }
  });
}
function wavBlobToMp3(wavBlob) {
  return new Promise(function (resolve) {
    try {
      if (!wavBlob) { resolve(null); return; }
      ensureLame().then(function (lj) {
        try {
          if (!lj || !lj.Mp3Encoder) { resolve(null); return; }
          wavBlob.arrayBuffer().then(function (ab) {
            try {
              var dv = new DataView(ab), sr = 24000;
              try { sr = dv.getUint32(24, true) || 24000; } catch (eS) { sr = 24000; }
              if (sr !== 8000 && sr !== 11025 && sr !== 12000 && sr !== 16000 && sr !== 22050 && sr !== 24000 && sr !== 32000 && sr !== 44100 && sr !== 48000) sr = 24000;
              var n = Math.floor((ab.byteLength - 44) / 2);
              if (n <= 0) { resolve(null); return; }
              var pcm = new Int16Array(n), i;
              for (i = 0; i < n; i++) { try { pcm[i] = dv.getInt16(44 + i * 2, true); } catch (eG) { pcm[i] = 0; } }
              var enc = new lj.Mp3Encoder(1, sr, 128), parts = [], step = 16384, p;
              for (p = 0; p < n; p += step) {
                var d = null;
                try { d = enc.encodeBuffer(pcm.subarray(p, Math.min(n, p + step))); } catch (eE) { d = null; }
                if (d && d.length) parts.push(new Uint8Array(d));
              }
              var tail = null;
              try { tail = enc.flush(); } catch (eF) { tail = null; }
              if (tail && tail.length) parts.push(new Uint8Array(tail));
              if (!parts.length) { resolve(null); return; }
              resolve(new Blob(parts, { type: "audio/mpeg" }));
            } catch (e) { resolve(null); }
          }, function () { resolve(null); });
        } catch (e) { resolve(null); }
      }, function () { resolve(null); });
    } catch (e) { try { resolve(null); } catch (e2) {} }
  });
}
function gvActivePersona() {
  try { if (typeof activePersona === "string" && activePersona) return activePersona; } catch (e) {}
  try { if (typeof window !== "undefined" && typeof window.activePersona === "string" && window.activePersona) return window.activePersona; } catch (e2) {}
  return "wingman";
}
function gvCustomPersona() {
  try { if (typeof customPersonaText === "string" && customPersonaText.trim()) return customPersonaText.trim().slice(0, 500); } catch (e) {}
  try { if (typeof window !== "undefined" && typeof window.customPersonaText === "string" && window.customPersonaText.trim()) return window.customPersonaText.trim().slice(0, 500); } catch (e2) {}
  try { var el = document.getElementById("personaCustomInput"); if (el && el.value && el.value.trim()) return el.value.trim().slice(0, 500); } catch (e3) {}
  return "";
}
/* Neutral studio delivery: the reply text goes to TTS verbatim — no persona
   acting directions, no pitch/tone/speed shifts. Personas shape chat wording
   only; the voice always renders the selected voice at the slider pitch. */
function geminiStyleWrap(text) {
  return String(text || "");
}
function geminiRestSynth(promptText, voice, keyOverride) {
  return new Promise(function (resolve) {
    try {
      var key = "";
      try {
        if (typeof keyOverride === "string" && keyOverride.trim() && !keyOverride.trim().startsWith("****")) key = keyOverride.trim();
        else if (typeof geminiResolveApiKey === "function") key = geminiResolveApiKey(keyOverride) || "";
        else {
          var inputEl = document.getElementById("gemini-key-input");
          const apiKey = (inputEl.value && !inputEl.value.startsWith('****') ? inputEl.value.trim() : '') || savedGeminiApiKey || localStorage.getItem('pm_gemini_api_key');
          key = (typeof apiKey === "string") ? apiKey.trim() : "";
          if (!key) key = geminiGetKey();
        }
      } catch (eK) { key = ""; }
      try { if (key && !String(key).startsWith("****")) { try { savedGeminiApiKey = String(key).trim(); } catch (eSK) {} } } catch (eSK2) {}
      if (!key || String(key).startsWith("****")) {
        try { showGemWarn("⚠️ Gemini voice needs an API key (status: nokey). Paste your free key in the Voice card, tap Save, then Send again."); } catch (eW) {}
        resolve({ fallback: true, reason: "nokey" }); return;
      }
      var text = String(promptText || "").slice(0, 4000);
      if (!text) { resolve({ fallback: true, reason: "empty" }); return; }
      var speakText = "";
      try { speakText = geminiStyleWrap(text); } catch (eSp) { speakText = text; }
      var v = voice || "Aoede";
      try {
        /* Strip any "gemini-" prefix so voiceName is the bare model name
           ("gemini-charon" -> "Charon", "Charon" stays "Charon"). */
        var _rawV = String(v || "").replace(/^gemini-/i, "").trim();
        var _cap = _rawV ? (_rawV.charAt(0).toUpperCase() + _rawV.slice(1).toLowerCase()) : "";
        var _mn = null;
        try { _mn = geminiMenuVoice(v); } catch (eMN) { _mn = null; }
        if (_mn) v = _mn;
        else if (typeof GEMINI_VOICES !== "undefined") {
          var _lv = String(v || "").toLowerCase().replace(/^gemini-/, "");
          for (var _ii = 0; _ii < GEMINI_VOICES.length; _ii++) {
            if (String(GEMINI_VOICES[_ii]).toLowerCase() === _lv) { v = GEMINI_VOICES[_ii]; break; }
          }
          if (GEMINI_VOICES.indexOf(v) < 0 && _cap) {
            for (var _jj = 0; _jj < GEMINI_VOICES.length; _jj++) {
              if (String(GEMINI_VOICES[_jj]).toLowerCase() === _cap.toLowerCase()) { v = GEMINI_VOICES[_jj]; break; }
            }
          }
        }
        if (GEMINI_VOICES.indexOf(v) < 0) v = geminiGetVoice();
      } catch (eV) { try { v = geminiGetVoice(); } catch (eV2) { v = "Aoede"; } }
      var settled = false;
      var to = setTimeout(function () { if (settled) return; settled = true; resolve({ fallback: true, reason: "timeout" }); }, 60000);
      var done = function (r) { if (settled) return; settled = true; try { clearTimeout(to); } catch (eC) {} resolve(r); };
      var url = "";
      try { url = geminiRestUrl(); } catch (eU) { url = ""; }
      if (!url) { done({ fallback: true, reason: "nourl" }); return; }
      /* Single Gemini TTS path: key via ?key= query param, Content-Type only,
         minimal contents (no role) + responseModalities AUDIO + speechConfig. */
      try { url += ((url.indexOf("?") >= 0) ? "&" : "?") + "key=" + encodeURIComponent(String(key).trim()); } catch (eKU) { try { url += ((url.indexOf("?") >= 0) ? "&" : "?") + "key=" + encodeURIComponent(key); } catch (eKU2) {} }
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: (typeof speakText === "string" && speakText ? speakText : text) }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: v } } } } })
      }).then(function (resp) {
        try {
          if (!resp || !resp.ok) {
            var code = 0;
            try { code = resp ? resp.status : 0; } catch (eS) { code = 0; }
            var _rs = String(code || "net");
            if (code === 429) { try { voiceMsg("Gemini busy (429) — no audio generated."); } catch (eS2) {} }
            else if (code === 400) { try { voiceMsg("Gemini TTS declined that phrasing — no audio generated."); } catch (eS3) {} }
            else if (code === 401 || code === 403) { try { voiceMsg("Gemini key rejected — no audio generated. Check the key."); } catch (eS3b) {} }
            try { showGemWarn("⚠️ Gemini TTS failed (status: " + _rs + "). No audio generated — check the key and retry Send."); } catch (eSW) {}
            done({ fallback: true, reason: String(code || "net") });
            return;
          }
        } catch (eO) { try { showGemWarn("⚠️ Gemini TTS failed (status: net). No audio generated — check connection and retry Send."); } catch (eSW2) {} done({ fallback: true, reason: "net" }); return; }
        resp.json().then(function (j) {
          try {
            var cands = (j && j.candidates) || [];
            var data = (((cands[0] || {}).content || {}).parts) || [];
            var b64 = "";
            for (var i = 0; i < data.length; i++) { if (data[i].inlineData && data[i].inlineData.data) { b64 = data[i].inlineData.data; break; } }
            if (!b64) { try { showGemWarn("⚠️ Gemini TTS returned no audio (status: empty). Try different words and Send again."); } catch (eSW3) {} done({ fallback: true, reason: "empty" }); return; }
            var bytes = geminiB64ToBytes(b64);
            if (!bytes) { try { showGemWarn("⚠️ Gemini TTS returned no audio (status: empty). Try different words and Send again."); } catch (eSW4) {} done({ fallback: true, reason: "empty" }); return; }
            var fl = geminiPcmBytesToFloat(bytes);
            if (!fl || !fl.length) { try { showGemWarn("⚠️ Gemini TTS returned no audio (status: empty). Try different words and Send again."); } catch (eSW5) {} done({ fallback: true, reason: "empty" }); return; }
            try { hideGemWarn(); } catch (eHW) {}
            done({ ok: true, pieces: [fl], sr: GEMINI_SR });
          } catch (eJ) { try { showGemWarn("⚠️ Gemini TTS failed (status: empty). No audio generated."); } catch (eSW6) {} done({ fallback: true, reason: "empty" }); }
        }, function () { try { showGemWarn("⚠️ Gemini TTS failed (status: net). No audio generated — check connection and retry Send."); } catch (eSW7) {} done({ fallback: true, reason: "net" }); });
      }, function () { try { showGemWarn("⚠️ Gemini TTS failed (status: net). No audio generated — check connection and retry Send."); } catch (eSW8) {} done({ fallback: true, reason: "net" }); });
    } catch (e) { resolve({ fallback: true, reason: "error" }); }
  });
}
async function geminiSynthBlob(text, gemVoice, keyOverride) {
  var r = await geminiRestSynth(text, gemVoice, keyOverride);
  if (r && r.ok && r.pieces && r.pieces.length) {
    var total = 0, i;
    for (i = 0; i < r.pieces.length; i++) total += r.pieces[i].length;
    var flat = new Float32Array(Math.max(1, total)), pos = 0;
    for (i = 0; i < r.pieces.length; i++) { if (r.pieces[i]) { flat.set(r.pieces[i], pos); pos += r.pieces[i].length; } }
    try { aiVoiceExt = "wav"; } catch (eW) {}
    return voiceTailWavBlob(flat, r.sr || GEMINI_SR);
  }
  throw new Error("gemini-" + ((r && r.reason) || "empty"));
}
var geminiSaveBusy = false;
function geminiVerifySave(key) {
  try {
    var k = ""; try { k = String(key || "").trim(); } catch (eK0) { k = ""; }
    /* Never save the "**** (Saved...)" display mask — only a real raw key. */
    if (!k || k.startsWith("****")) {
      try {
        var _has = false;
        try { _has = geminiHasKey(); } catch (eH0) { _has = false; }
        if (_has) voiceMsg("Key already saved — input shows the **** mask. Paste a new key to replace it.");
        else voiceMsg("Paste your Gemini API key into the box first (not the **** mask).");
      } catch (eF0b) {}
      return;
    }
    if (/\s/.test(k)) { try { voiceMsg("Please paste a valid API key (no spaces)."); } catch (eF0) {} return; }
    /* Read the raw trimmed string from the box — never the mask. */
    var rawKey = k;
    if (geminiSaveBusy) return; geminiSaveBusy = true;
    var btn = null; try { btn = document.getElementById("save-gemini-key"); } catch (eB) {}
    var oldT = "Save"; try { if (btn) { oldT = btn.textContent; btn.textContent = "Checking..."; btn.disabled = true; } } catch (eD) {}
    var settle = function (ok) {
      try { geminiSaveBusy = false; } catch (eB2) {}
      try { if (btn) { btn.textContent = ok ? "Saved ✓" : oldT; btn.disabled = false; } } catch (eR) {}
      try {
        if (typeof ensureGeminiOptions === "function") ensureGeminiOptions();
        var sv = "";
        try { sv = String(window.localStorage.getItem("pm_selected_voice") || ""); } catch (eG9) {}
        if (sv) {
          try {
            var sel9 = document.getElementById("voiceSel");
            if (sel9) {
              var has9 = false, q;
              for (q = 0; q < sel9.options.length; q++) { try { if (String(sel9.options[q].value) === sv) { has9 = true; break; } } catch (eO9) {} }
              if (has9) {
                try { sel9.value = sv; } catch (eV9) {}
                try { if (typeof syncChatPads === "function") syncChatPads(); } catch (eP9) {}
              }
            }
          } catch (eR9) {}
        }
      } catch (eRR) {}
      try { if (typeof syncGemLock === "function") syncGemLock(); } catch (eL) {}
      try { if (typeof syncChangeVoiceLabel === "function") syncChangeVoiceLabel(); } catch (eSLv) {}
      if (ok) { try { setTimeout(function () { try { if (btn && !geminiSaveBusy) btn.textContent = "Save"; } catch (eT2) {} }, 2500); } catch (eT) {} }
    };
    var fail = function (m) { try { settle(false); } catch (eS0) {} try { voiceMsg(m); } catch (eF2) {} };
    var ctrl = null; try { ctrl = new AbortController(); } catch (eA) { ctrl = null; }
    var to = 0; try { to = setTimeout(function () { try { if (ctrl) ctrl.abort(); } catch (eX) {} }, 20000); } catch (eT3) {}
    var opts = { headers: { "x-goog-api-key": rawKey } };
    try { if (ctrl) opts.signal = ctrl.signal; } catch (eS2) {}
    fetch("https://generativelanguage.googleapis.com/v1beta/models", opts).then(function (res) {
      try { clearTimeout(to); } catch (eC) {}
      if (res && res.ok) {
        try {
          /* Store the real unmasked key in both slots + memory; never the mask. */
          try { localStorage.setItem('pm_gemini_api_key', rawKey); } catch (eP1s) {}
          try { window.localStorage.setItem("pm_gemini_api_key", rawKey); } catch (eP1) {}
          try { savedGeminiApiKey = rawKey; } catch (eSV) {}
          if (geminiSetKey(rawKey)) {
            try { var ii = document.getElementById("gemini-key-input"); if (ii) ii.value = ""; } catch (eI2) {}
            try { var ip2 = document.getElementById("gemini-key-input"); if (ip2) { ip2.placeholder = "**** (Saved in browser)"; try { ip2.removeAttribute("disabled"); } catch (eD2) {} } } catch (eP2) {}
            try { hideGemWarn(); } catch (eHW2) {}
            settle(true);
            try { voiceMsg("Key verified & saved!"); } catch (eS8) {}
          } else fail("Could not save the key in this browser.");
        } catch (eK) { fail("Could not save the key in this browser."); }
      } else fail("Key rejected by Google — double-check that you copied the full key from Google AI Studio.");
    }, function () { try { clearTimeout(to); } catch (eC2) {} fail("Key rejected by Google — double-check that you copied the full key from Google AI Studio."); });
  } catch (e) { try { geminiSaveBusy = false; } catch (eB3) {} }
}
var SYS_VOICE_NAMES = { "sys-fred": "Fred", "sys-sam": "Microsoft Sam", "sys-david": "Microsoft David", "sys-victoria": "Victoria", "sys-agnes": "Agnes", "sys-zira": "Microsoft Zira", "sys-anna": "Microsoft Anna", "sys-mary": "Microsoft Mary", "sys-google-us": "Google US English" };
function isSystemVoice(v) { return !!SYS_VOICE_NAMES[String(v || "")]; }
function findSystemVoice(want) {
  try {
    var ss = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    if (!ss || !ss.length) return null;
    var w = String(want || "").toLowerCase(), i;
    for (i = 0; i < ss.length; i++) { try { if (String(ss[i].name).toLowerCase() === w) return ss[i]; } catch (e1) {} }
    for (i = 0; i < ss.length; i++) { try { if (String(ss[i].name).toLowerCase().indexOf(w) >= 0) return ss[i]; } catch (e2) {} }
  } catch (e) {}
  return null;
}
function ensureSystemVoices() {
  return new Promise(function (resolve) {
    try {
      var ss = window.speechSynthesis ? speechSynthesis.getVoices() : [];
      if (ss && ss.length) { resolve(ss); return; }
    } catch (e) { resolve([]); return; }
    var done = false;
    var fin = function () { if (!done) { done = true; try { resolve(window.speechSynthesis ? speechSynthesis.getVoices() : []); } catch (e2) { resolve([]); } } };
    try {
      var to = setTimeout(fin, 2500);
      try { window.speechSynthesis.onvoiceschanged = function () { try { clearTimeout(to); } catch (eC) {} fin(); }; } catch (eV) {}
      setTimeout(function () { try { if (window.speechSynthesis) speechSynthesis.getVoices(); } catch (eG) {} }, 50);
    } catch (e) { fin(); }
  });
}
var sysSpeechToken = 0;
function cancelSystemVoice() { sysSpeechToken++; try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {} }
function sysChunks(text) {
  var bits = String(text || "").split(/([.!?]\s+)/), sens = [], cur = "", i;
  for (i = 0; i < bits.length; i++) {
    var add = bits[i] || "";
    if (!add) continue;
    if ((cur + add).length > 200 && /[.!?]\s*$/.test(cur) && cur) { sens.push(cur); cur = add.replace(/^\s+/, ""); }
    else cur += add;
  }
  if (cur) sens.push(cur);
  var out = [], pack = "";
  for (var s = 0; s < sens.length; s++) {
    var trial = pack ? (pack + " " + sens[s]) : sens[s];
    if (trial.length > 200) { if (pack) out.push(pack); pack = sens[s]; } else pack = trial;
  }
  if (pack) out.push(pack);
  if (!out.length) out.push(String(text || "Hello.").slice(0, 200));
  return out;
}
function speakSystemVoice(text, voiceVal) {
  var my = ++sysSpeechToken;
  try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (eC) {}
  return ensureSystemVoices().then(function () {
    if (my !== sysSpeechToken) return { ok: false, cancelled: true, missing: false };
    var want = SYS_VOICE_NAMES[voiceVal];
    var v = want ? findSystemVoice(want) : null;
    var chunks = sysChunks(text), idx = 0;
    return new Promise(function (resolve) {
      var step = function () {
        if (my !== sysSpeechToken) { resolve({ ok: false, cancelled: true, missing: !v }); return; }
        if (idx >= chunks.length) { resolve({ ok: true, cancelled: false, missing: !v }); return; }
        var piece = chunks[idx++], doneInner = false;
        var timer = setTimeout(function () { next(); }, Math.min(20000, 4000 + piece.length * 160));
        var next = function () { if (doneInner) return; doneInner = true; try { clearTimeout(timer); } catch (eT) {} step(); };
        try {
          if (!window.speechSynthesis) { next(); return; }
          var u = new SpeechSynthesisUtterance(piece);
          if (v) { try { u.voice = v; } catch (eV) {} }
          u.rate = 1; try { u.pitch = getPitchVal(); } catch (eP) { u.pitch = 1; }
          u.onend = next; u.onerror = next;
          speechSynthesis.speak(u);
        } catch (eS) { next(); }
      };
      step();
    });
  });
}
/* Background pre-warm: after first paint, quietly pre-import the local neural
   TTS engine module so the first tap never pays the cold-start. The audio
   graph itself is still created on first tap (user gesture), exactly as
   before, so autoplay/resume behavior is unchanged. */
setTimeout(function () {
  try { if (typeof ensureParadee === "function") ensureParadee().catch(function () {}); } catch (eW2) {}
}, 800);
/* Render a pitch-shifted copy of a WAV blob at the given playback rate so the
   standalone Audio.MP3/WAV download matches the pitched Video.MP4 clip.
   Uses OfflineAudioContext resampling (playbackRate always shifts pitch), so
   the output duration scales as 1/rate. Null-safe: resolves null on failure. */
function pitchShiftWavBlob(blob, rate) {
  return new Promise(function (resolve) {
    try {
      if (!blob || !(rate > 0.79 && rate <= 1.26) || Math.abs(rate - 1) < 0.005) { resolve(null); return; }
      blob.arrayBuffer().then(function (ab) {
        try {
          if (!ab || !ab.byteLength) { resolve(null); return; }
          var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
          var Ctor = window.AudioContext || window.webkitAudioContext;
          if (!OC) { resolve(null); return; }
          var tmp = null;
          try { tmp = newDecodeContext(ab); } catch (eN) { tmp = null; }
          if (!tmp) { resolve(null); return; }
          var finishTmp = function () { try { var p = tmp.close(); if (p && p.catch) p.catch(function () {}); } catch (eC) {} };
          var onBuf = function (buf) {
            try {
              if (!buf || !(buf.length > 0)) { finishTmp(); resolve(null); return; }
              var sr = buf.sampleRate || 24000, chs = buf.numberOfChannels || 1, inLen = buf.length;
              var outLen = Math.max(1, Math.floor(inLen / rate)), off = null, src = null;
              try { off = new OC(chs, outLen, sr); } catch (eO) { finishTmp(); resolve(null); return; }
              try {
                src = off.createBufferSource();
                src.buffer = buf;
                try { src.playbackRate.value = rate; } catch (eR) { finishTmp(); resolve(null); return; }
                try { src.detune.value = 0; } catch (eDt) {}
                src.connect(off.destination);
              } catch (eS) { finishTmp(); resolve(null); return; }
              var rendered = null;
              try {
                try { src.start(0); } catch (eSt) { try { src.noteOn(0); } catch (eN2) { finishTmp(); resolve(null); return; } }
                rendered = off.startRendering();
              } catch (eR2) { finishTmp(); resolve(null); return; }
              var done = function (rb) {
                try {
                  if (!rb || !(rb.length > 0)) { finishTmp(); resolve(null); return; }
                  var rlen = rb.length, rsr = rb.sampleRate || sr, rchs = rb.numberOfChannels || 1;
                  var mono = new Float32Array(rlen), c, i;
                  try {
                    if (rchs === 1) { mono.set(rb.getChannelData(0)); }
                    else { for (c = 0; c < rchs; c++) { var d = rb.getChannelData(c); for (i = 0; i < rlen; i++) mono[i] += d[i] / rchs; } }
                  } catch (eM) { try { mono.set(rb.getChannelData(0)); } catch (eM2) { finishTmp(); resolve(null); return; } }
                  finishTmp();
                  var w = null;
                  try { w = voiceTailWavBlob(mono, rsr); } catch (eW) { w = null; }
                  if (w) { try { w._tailPadded = true; } catch (eF) {} }
                  resolve(w || null);
                } catch (eB) { try { finishTmp(); } catch (eC2) {} resolve(null); }
              };
              if (rendered && rendered.then) rendered.then(done, function () { try { finishTmp(); } catch (eC3) {} resolve(null); });
              else if (typeof off.oncomplete !== "undefined" && off.oncomplete !== null) off.oncomplete = function (e) { done(e.renderedBuffer); };
              else { finishTmp(); resolve(null); }
            } catch (eB2) { try { finishTmp(); } catch (eC4) {} resolve(null); }
          };
          try {
            var pr = tmp.decodeAudioData(ab.slice(0), onBuf, function () { try { finishTmp(); } catch (eC5) {} resolve(null); });
            if (pr && pr.then) pr.then(onBuf, function () { try { finishTmp(); } catch (eC6) {} resolve(null); });
          } catch (eD) { try { finishTmp(); } catch (eC7) {} resolve(null); }
        } catch (eDec) { resolve(null); }
      }, function () { resolve(null); });
    } catch (e) { resolve(null); }
  });
}
