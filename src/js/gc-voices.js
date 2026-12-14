/* Parrot Mode part 3a: voice selection, pitch slider, Gemini key UI/storage. Loads BEFORE gc.js. */
var voiceGrid = $id("voiceGrid"), voiceSel = $id("voiceSel"), voiceNoteEl = $id("voiceNote");
/* Red warning banner inside the chat card for Gemini key/API failures.
   Used by both Chat and Parrot Send paths — never fail silently. */
function showChatGemWarn(msg) {
  try {
    if (typeof showGemWarn === "function") { showGemWarn(msg); return; }
    var b = document.getElementById("gemWarnBanner");
    if (!b) return;
    var m = String(msg || "");
    while (b.firstChild) { try { b.removeChild(b.firstChild); } catch (eR) { break; } }
    if (!m) { hideChatGemWarn(); return; }
    var s = document.createElement("span");
    try { s.textContent = m; s.style.flex = "1"; s.style.minWidth = "0"; } catch (eS) {}
    var x = document.createElement("button");
    try {
      x.type = "button"; x.textContent = "✕"; x.className = "gemx";
      x.setAttribute("aria-label", "Dismiss error"); x.title = "Dismiss";
      x.addEventListener("click", function (e) { try { if (e && e.stopPropagation) e.stopPropagation(); } catch (eS2) {} try { hideChatGemWarn(); } catch (eH) {} });
    } catch (eX) {}
    try { b.appendChild(s); } catch (eA) {}
    try { b.appendChild(x); } catch (eA2) {}
    b.hidden = false;
  } catch (e) {}
}
function hideChatGemWarn() {
  try {
    if (typeof hideGemWarn === "function") { hideGemWarn(); return; }
    var b2 = document.getElementById("gemWarnBanner");
    if (b2) { try { b2.textContent = ""; } catch (eT) {} b2.hidden = true; }
  } catch (e) {}
}
function voiceMsg(t) { if (voiceNoteEl) voiceNoteEl.textContent = t || "Built-in voices record video clips · live device voices play only, no clip."; }
/* Direct self-contained Gemini TTS: bypasses gv.js entirely (no geminiSynthBlob,
   no geminiRestSynth). Returns a Promise<WAV Blob> (24kHz mono 16-bit). */
function directGeminiTts(text, voiceName, apiKey) {
  return new Promise(function (resolve, reject) {
    try {
      var key = String(apiKey || "").trim();
      if (!key) {
        try {
          var _kIn = document.getElementById("gemini-key-input");
          var _kRaw = (_kIn && _kIn.value && !_kIn.value.startsWith("****") ? _kIn.value.trim() : "") || savedGeminiApiKey || localStorage.getItem("pm_gemini_api_key");
          if (typeof _kRaw === "string" && _kRaw.trim() && !_kRaw.trim().startsWith("****")) key = _kRaw.trim();
        } catch (eKF) {}
      }
      if (!key || key.startsWith("****")) { reject(new Error("HTTP nokey: Gemini API key is missing. Paste your free key in the Voice card, tap Save, then retry.")); return; }
      var cleanVoice = String(voiceName || "").replace(/^gemini-/i, "").trim();
      var canon = ["Aoede", "Charon", "Fenrir", "Kore", "Leda", "Puck", "Zephyr"];
      var found = null, ci;
      for (ci = 0; ci < canon.length; ci++) { if (canon[ci].toLowerCase() === cleanVoice.toLowerCase()) { found = canon[ci]; break; } }
      if (found) cleanVoice = found;
      else if (cleanVoice) cleanVoice = cleanVoice.charAt(0).toUpperCase() + cleanVoice.slice(1).toLowerCase();
      else cleanVoice = "Aoede";
      var rawT = String(text || "Parrot Mode voice check.").trim() || "Parrot Mode voice check.";
      var speak = "Read the following transcript aloud verbatim, with no extra words or commentary:\n\n" + rawT;
      var url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=" + encodeURIComponent(key);
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: speak }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: cleanVoice } } } } })
      }).then(function (res) {
        if (!res || !res.ok) {
          var code = 0;
          try { code = res ? res.status : 0; } catch (eS) { code = 0; }
          if (res && res.text) {
            res.text().then(function (errTxt) {
              var msg = String(errTxt || "");
              try { var ej = JSON.parse(errTxt); if (ej && ej.error && ej.error.message) msg = String(ej.error.message); } catch (eP) {}
              if (!msg) msg = "request failed";
              reject(new Error("HTTP " + code + ": " + msg));
            }, function () { reject(new Error("HTTP " + code + ": request failed")); });
          } else reject(new Error("HTTP " + code + ": request failed"));
          return;
        }
        if (res.json) {
          res.json().then(function (data) {
            try {
              var cands = (data && data.candidates) || [];
              var cparts = (((cands[0] || {}).content) || {}).parts || [];
              var hit = null;
              try { hit = cparts.find(function (p) { return !!(p && p.inlineData && p.inlineData.data); }) || null; } catch (eF) { hit = null; }
              if (!hit) { for (var i = 0; i < cparts.length; i++) { if (cparts[i] && cparts[i].inlineData && cparts[i].inlineData.data) { hit = cparts[i]; break; } } }
              var b64 = (hit && hit.inlineData && hit.inlineData.data) ? hit.inlineData.data : "";
              if (!b64) { reject(new Error("HTTP 200: Gemini returned no audio data")); return; }
              var s = String(b64).replace(/\s+/g, "");
              var bin = window.atob(s);
              var n = bin.length;
              var pcm = new Uint8Array(n);
              for (var j = 0; j < n; j++) pcm[j] = bin.charCodeAt(j) & 255;
              var sr = 24000, ch = 1, bps = 16;
              var dataLen = pcm.length;
              var buf = new ArrayBuffer(44 + dataLen);
              var dv = new DataView(buf);
              var w4 = function (o, t) { for (var q = 0; q < 4; q++) dv.setUint8(o + q, t.charCodeAt(q)); };
              w4(0, "RIFF"); dv.setUint32(4, 36 + dataLen, true); w4(8, "WAVE"); w4(12, "fmt ");
              dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true);
              dv.setUint32(24, sr, true); dv.setUint32(28, sr * ch * (bps / 8), true); dv.setUint16(32, ch * (bps / 8), true); dv.setUint16(34, bps, true);
              w4(36, "data"); dv.setUint32(40, dataLen, true);
              new Uint8Array(buf, 44).set(pcm);
              resolve(new Blob([buf], { type: "audio/wav" }));
            } catch (eJ) { reject(eJ instanceof Error ? eJ : new Error(String((eJ && eJ.message) || eJ))); }
          }, function () { reject(new Error("HTTP 200: could not parse Gemini response")); });
        } else reject(new Error("HTTP 200: could not parse Gemini response"));
      }, function (eN) { reject(eN instanceof Error ? eN : new Error(String((eN && eN.message) || eN || "network failed"))); });
    } catch (e) { try { reject(e instanceof Error ? e : new Error(String((e && e.message) || e))); } catch (e2) {} }
  });
}
var VOICES = [
  { v: "heart", ico: "💗", name: "Heart", role: "Girl US", sub: "girl US · clip" },
  { v: "isabella", ico: "🌹", name: "Isabella", role: "Girl UK", sub: "girl UK · clip" },
  { v: "puck", ico: "🎤", name: "Puck", role: "Guy US", sub: "guy US · clip" },
  { v: "fable", ico: "📖", name: "Fable", role: "Guy UK", sub: "guy UK · clip" },
  { v: "robohigh", ico: "🤖", name: "Robot", role: "Synth", sub: "retro · clip" },
  { v: "termretro", ico: "💾", name: "Terminal", role: "Retro", sub: "retro · clip" },
  { v: "termretrohi", ico: "⚡", name: "Terminal+", role: "Retro+", sub: "retro · clip" },
  { v: "retro82", ico: "👾", name: "'82 Classic", role: "Retro 82", sub: "retro · clip" },
  { v: "librarian", ico: "📚", name: "Librarian", role: "Retro", sub: "retro · clip" },
  { v: "gemini-aoede", ico: "✨", name: "Aoede", role: "Gemini F", sub: "key · clip", gem: "Aoede" },
  { v: "gemini-leda", ico: "✨", name: "Leda", role: "Gemini F", sub: "key · clip", gem: "Leda" },
  { v: "gemini-zephyr", ico: "✨", name: "Zephyr", role: "Gemini F", sub: "key · clip", gem: "Zephyr" },
  { v: "gemini-kore", ico: "✨", name: "Kore", role: "Gemini F", sub: "key · clip", gem: "Kore" },
  { v: "gemini-puck", ico: "✨", name: "Puck", role: "Gemini M", sub: "key · clip", gem: "Puck" },
  { v: "gemini-charon", ico: "✨", name: "Charon", role: "Gemini M", sub: "key · clip", gem: "Charon" },
  { v: "gemini-fenrir", ico: "✨", name: "Fenrir", role: "Gemini M", sub: "key · clip", gem: "Fenrir" },
  { v: "sys-fred", ico: "🔈", name: "Fred", role: "Device", sub: "device · live" },
  { v: "sys-sam", ico: "🔈", name: "MS Sam", role: "Device", sub: "device · live" },
  { v: "sys-david", ico: "🔈", name: "MS David", role: "Device", sub: "device · live" },
  { v: "sys-victoria", ico: "🔈", name: "Victoria", role: "Device", sub: "device · live" },
  { v: "sys-agnes", ico: "🔈", name: "Agnes", role: "Device", sub: "device · live" },
  { v: "sys-zira", ico: "🔈", name: "MS Zira", role: "Device", sub: "device · live" },
  { v: "sys-anna", ico: "🔈", name: "MS Anna", role: "Device", sub: "device · live" },
  { v: "sys-mary", ico: "🔈", name: "MS Mary", role: "Device", sub: "device · live" },
  { v: "sys-google-us", ico: "🔈", name: "Google US", role: "Device", sub: "device · live" }
];
function curVoice() { return (voiceSel && voiceSel.value) || "heart"; }
var VOICE_SEL_LS = "pm_selected_voice";
function persistVoiceSel(v) {
  try {
    var s = String((typeof v !== "undefined" && v !== null) ? v : ((voiceSel && voiceSel.value) || ""));
    if (!s) return "";
    try { window.localStorage.setItem(VOICE_SEL_LS, s); } catch (eS) {}
    return s;
  } catch (e) { return ""; }
}
function getPersistedVoiceSel() {
  try { return String(window.localStorage.getItem(VOICE_SEL_LS) || ""); } catch (e) { return ""; }
}
function restoreVoiceSel() {
  try {
    var sv = getPersistedVoiceSel();
    if (!sv || !voiceSel) return false;
    var ok = false, i;
    for (i = 0; i < voiceSel.options.length; i++) { try { if (String(voiceSel.options[i].value) === sv) { ok = true; break; } } catch (eO) {} }
    if (!ok) return false;
    try { voiceSel.value = sv; } catch (eV) { return false; }
    try { var _gn = geminiMenuVoice(sv); if (_gn) geminiSetVoice(_gn); } catch (eG) {}
    return true;
  } catch (e) { return false; }
}
function voiceDisplayName(v) {
  try {
    var s = String(v || "");
    if (!s) return "Heart";
    for (var i = 0; i < VOICES.length; i++) { try { if (String(VOICES[i].v) === s) return VOICES[i].name || s; } catch (eI) {} }
    var gm = null;
    try { gm = geminiMenuVoice(s); } catch (eG) { gm = null; }
    if (gm) return gm;
    var clean = s.replace(/^sys-/, "").replace(/^gemini-/, "").replace(/[-_]+/g, " ").trim();
    if (clean) return clean.charAt(0).toUpperCase() + clean.slice(1);
  } catch (e) {}
  return "Heart";
}
function syncChangeVoiceLabel() {
  try {
    var lv = "";
    try { lv = getPersistedVoiceSel(); } catch (eL) { lv = ""; }
    if (!lv) { try { lv = curVoice(); } catch (eC) { lv = "heart"; } }
    var lbl = document.getElementById("changeVoiceLabel");
    if (lbl) lbl.textContent = "🎙️ Change Voice (" + voiceDisplayName(lv) + ")";
  } catch (e) {}
}
function reapplyLockedVoice() {
  try {
    var lv = "";
    try { lv = getPersistedVoiceSel(); } catch (eL) { lv = ""; }
    if (!lv || !voiceSel) return false;
    var has = false, i;
    for (i = 0; i < voiceSel.options.length; i++) { try { if (String(voiceSel.options[i].value) === lv) { has = true; break; } } catch (eO) {} }
    if (!has) return false;
    try {
      if (String(voiceSel.value) !== lv) {
        if (!setSelectValue(lv)) return false;
      }
    } catch (eS) { return false; }
    try { var _gn2 = geminiMenuVoice(lv); if (_gn2) geminiSetVoice(_gn2); } catch (eG2) {}
    try { syncChatPads(); } catch (eP) {}
    try { syncChangeVoiceLabel(); } catch (eL2) {}
    return true;
  } catch (e) { try { applyingVoice = false; } catch (eA2) {} return false; }
}
var pitchRangeEl = $id("pitchRange"), pitchValEl = $id("pitchVal"), pitchResetBtn = $id("pitchReset");
function syncPitchUI(v) {
  try {
    var p = (typeof v === "number" && v >= 0.8 && v <= 1.25) ? v : getPitchVal();
    p = Math.round(p * 100) / 100;
    if (pitchRangeEl) pitchRangeEl.value = p.toFixed(2);
    if (pitchValEl) pitchValEl.textContent = p.toFixed(2) + "x";
    try { window.localStorage.setItem(PITCH_LS, String(p)); } catch (eS) {}
    try { if (typeof applyPitchToAudio === "function") applyPitchToAudio(chatEl); } catch (eA) {}
  } catch (e) {}
}
try {
  var _pv = NaN;
  try {
    if (!window.localStorage.getItem("parrotmode_pitch_v1")) {
      window.localStorage.setItem(PITCH_LS, "1");
      window.localStorage.setItem("parrotmode_pitch_v1", "1");
    }
  } catch (eMig) {}
  try { _pv = parseFloat(window.localStorage.getItem(PITCH_LS)); } catch (eL) {}
  if (_pv >= 0.8 && _pv <= 1.25) {
    if (pitchRangeEl) pitchRangeEl.value = (Math.round(_pv * 100) / 100).toFixed(2);
    if (pitchValEl) pitchValEl.textContent = (Math.round(_pv * 100) / 100).toFixed(2) + "x";
  } else if (pitchValEl) pitchValEl.textContent = "1.00x";
  try { if (typeof applyPitchToAudio === "function") applyPitchToAudio(chatEl); } catch (eA2) {}
} catch (eI) {}
if (pitchRangeEl) pitchRangeEl.addEventListener("input", function () {
  var p = parseFloat(pitchRangeEl.value);
  if (!(p >= 0.8 && p <= 1.25)) p = 1;
  p = Math.round(p * 100) / 100;
  if (pitchValEl) pitchValEl.textContent = p.toFixed(2) + "x";
  try { window.localStorage.setItem(PITCH_LS, String(p)); } catch (eS2) {}
  try { if (typeof applyPitchToAudio === "function") applyPitchToAudio(chatEl); } catch (eA3) {}
});
if (pitchResetBtn) pitchResetBtn.addEventListener("click", function () { syncPitchUI(1); });
try {
  var pitchLabelEl = $id("pitchLabel");
  if (pitchLabelEl) {
    pitchLabelEl.title = "Tap to reset pitch to 1.00x";
    var _pitchResetTap = function () { syncPitchUI(1); };
    pitchLabelEl.addEventListener("click", _pitchResetTap);
    pitchLabelEl.addEventListener("dblclick", _pitchResetTap);
  }
} catch (ePL) {}
function gemVoiceOf(v) { for (var i = 0; i < VOICES.length; i++) if (VOICES[i].v === v) return VOICES[i].gem || null; return null; }
function geminiSelectedName(v) {
  try {
    var s = String((typeof v !== "undefined" && v !== null) ? v : "");
    if (!s) return null;
    var g = null;
    try { g = gemVoiceOf(s); } catch (eG1) { g = null; }
    if (g) return g;
    try { g = geminiMenuVoice(s); } catch (eG2) { g = null; }
    if (g) return g;
    var low = s.toLowerCase().replace(/^gemini-/, "");
    if (typeof GEMINI_VOICES !== "undefined") {
      for (var i = 0; i < GEMINI_VOICES.length; i++) {
        if (String(GEMINI_VOICES[i]).toLowerCase() === low) return GEMINI_VOICES[i];
      }
    }
  } catch (e) {}
  return null;
}
var chatPadOverride = "", gemUnlock = false, gemBoxHold = false, applyingVoice = false;
function syncChatPads() {
  var v = chatPadOverride || curVoice();
  try {
    var btns = voiceGrid.querySelectorAll("button");
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle("on", btns[i].dataset.voice === v);
  } catch (e) {}
}
function syncGemLock() {
  try {
    var inp = $id("gemini-key-input"), save = $id("save-gemini-key"), test = $id("gemTestBtn"), clearB = $id("clear-gemini-key"), note = $id("gemLockNote"), pill = $id("gemini-live-state");
    if (inp) inp.disabled = false;
    if (save) save.disabled = false;
    if (test) test.disabled = false;
    if (clearB) clearB.disabled = false;
    if (note) note.hidden = true;
    if (pill) {
      var has = false;
      try { has = geminiHasKey(); } catch (eH) {}
      pill.textContent = has ? "🟢 Saved" : "⚪ No key";
      try { pill.classList.toggle("on", has); } catch (eC) {}
    }
  } catch (e) {}
}
function geminiOpenKeyBox() {
  try {
    var body = $id("voiceBody"), head = $id("voiceHead"), chev = $id("voiceChev");
    if (body && body.hidden) {
      body.hidden = false;
      if (head) head.setAttribute("aria-expanded", "true");
      if (chev) chev.textContent = "▾";
    }
    gemUnlock = true; gemBoxHold = true; syncGemLock();
    var inp = $id("gemini-key-input");
    if (!inp) return;
    var visOk = false;
    try { var vr0 = inp.getBoundingClientRect(); visOk = !!(vr0 && (vr0.width > 0 || vr0.height > 0)); } catch (eV0) { visOk = true; }
    if (!visOk) return;
    try { inp.scrollIntoView({ block: "center" }); } catch (eS) {}
    var has = false;
    try { has = geminiHasKey(); } catch (eH2) {}
    if (!has) {
      setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (eF) { try { inp.focus(); } catch (eF2) {} } }, 350);
    }
  } catch (e) {}
}
function geminiPickFromMenu(v) {
  try {
    var name = null;
    try { name = geminiMenuVoice(v); } catch (eM) { name = null; }
    if (!name) return null;
    try { geminiSetVoice(name); } catch (eSv) {}
    try {
      var wantVal = "gemini-" + String(name).toLowerCase();
      if (voiceSel) {
        var has2 = false, j2;
        for (j2 = 0; j2 < voiceSel.options.length; j2++) { try { if (String(voiceSel.options[j2].value) === wantVal) { has2 = true; break; } } catch (eH) {} }
        if (setSelectValue(wantVal)) { try { persistVoiceSel(wantVal); } catch (ePS2) {} }
      }
    } catch (eSync) {}
    try { syncChatPads(); } catch (eSP) {}
    try { syncChangeVoiceLabel(); } catch (eSL) {}
    try {
      if (geminiHasKey()) voiceMsg("Gemini voice " + name + " selected — key saved, ready.");
      else {
        voiceMsg("Gemini voice " + name + " selected — paste your free key below, then Save key.");
        geminiOpenKeyBox();
      }
    } catch (eS3) {}
    return name;
  } catch (e) { return null; }
}
function setSelectValue(v) {
  try {
    var sel = voiceSel;
    if (!sel) return false;
    var want = String((typeof v !== "undefined" && v !== null) ? v : "");
    if (!want) return false;
    for (var i = 0; i < sel.options.length; i++) {
      try {
        if (String(sel.options[i].value) === want) {
          sel.selectedIndex = i;
          return String(sel.value) === want;
        }
      } catch (eO) {}
    }
  } catch (e) {}
  return false;
}
function setVoiceProgrammatic(v) {
  var sel = voiceSel;
  if (!sel) return;
  applyingVoice = true;
  try {
    if (!setSelectValue(v)) { applyingVoice = false; return; }
  } catch (eS) { applyingVoice = false; return; }
  try { sel.dispatchEvent(new Event("change", { bubbles: true })); } catch (eD) {}
  applyingVoice = false;
}
function ensureGeminiOptions() {
  try {
    var sel = voiceSel;
    if (!sel) return;
    var defs = [];
    try { defs = GEMINI_MENU_DEFS || []; } catch (eD) { defs = []; }
    if (!defs.length) return;
    var have = {}, i;
    for (i = 0; i < sel.options.length; i++) { try { have[String(sel.options[i].value)] = true; } catch (eO) {} }
    for (var d = 0; d < defs.length; d++) {
      if (have[defs[d][0]]) continue;
      var opt = null;
      try { opt = document.createElement("option"); opt.value = defs[d][0]; opt.textContent = defs[d][1]; } catch (eC) { continue; }
      try { sel.appendChild(opt); } catch (eA) {}
      have[defs[d][0]] = true;
    }
  } catch (e) {}
}
function chatPadPick(v) {
  try { v = String(v || "heart"); } catch (e) { v = "heart"; }
  try { persistVoiceSel(v); } catch (ePS) {}
  var g = null;
  try { g = geminiMenuVoice(v); } catch (eG) {}
  if (g && !geminiHasKey()) {
    try { geminiSetVoice(g); } catch (eSV) {}
    try { setSelectValue(v); } catch (eSn) {}
    try {
      chatPadOverride = "";
      syncChatPads();
      try { syncChangeVoiceLabel(); } catch (eSLn) {}
      gemUnlock = true; syncGemLock();
      try { ensureGraph(); } catch (eG2) {}
      voiceMsg("Gemini voice " + g + " selected — kept. Paste your free key below, then Save to use it.");
      geminiOpenKeyBox();
    } catch (eF) {}
    return;
  }
  try {
    var _gn = geminiMenuVoice(v);
    if (_gn) { try { geminiSetVoice(_gn); } catch (eSV) {} }
  } catch (eGN) {}
  if (!gemVoiceOf(v)) { gemUnlock = false; gemBoxHold = false; }
  setVoiceProgrammatic(v);
  try { ensureGraph(); } catch (eG3) {}
  try { syncChangeVoiceLabel(); } catch (eSLp) {}
}
VOICES.forEach(function (o) {
  var b = document.createElement("button");
  b.type = "button"; b.className = "daw-pad"; b.dataset.voice = o.v;
  b.title = o.sub.indexOf("live") >= 0 ? "Plays live on this device only — no video clip" : (geminiMenuVoice(o.v) ? "Gemini " + geminiMenuVoice(o.v) + " — needs a free key" : "Records a video clip");
  var pi = document.createElement("span"); pi.className = "pad-ico"; pi.textContent = o.ico || "🎙";
  var pn = document.createElement("span"); pn.className = "pad-name"; pn.textContent = o.name;
  var pr = document.createElement("span"); pr.className = "pad-role"; pr.textContent = o.role;
  b.appendChild(pi); b.appendChild(pn); b.appendChild(pr);
  b.addEventListener("click", function () { chatPadPick(o.v); });
  voiceGrid.appendChild(b);
  var op = document.createElement("option");
  op.value = o.v; op.textContent = o.name + " — " + o.sub;
  voiceSel.appendChild(op);
});
ensureGeminiOptions();
voiceSel.value = "heart";
try { restoreVoiceSel(); } catch (eRS) {}
try { syncChangeVoiceLabel(); } catch (eSL0) {}
voiceSel.addEventListener("change", function () {
  if (applyingVoice) { try { syncChatPads(); } catch (eS3) {} try { syncGemLock(); } catch (eL3) {} try { syncChangeVoiceLabel(); } catch (eSL3) {} return; }
  var picked = "";
  try { picked = String(voiceSel.value || ""); } catch (eV) { picked = ""; }
  if (!picked) { try { reapplyLockedVoice(); } catch (eRLp0) {} try { syncChangeVoiceLabel(); } catch (eSLp0) {} return; }
  try { persistVoiceSel(picked || voiceSel.value); } catch (eP) {}
  chatPadPick(picked);
  try { syncChangeVoiceLabel(); } catch (eSL4) {}
  var needKey = false;
  try { needKey = !!geminiMenuVoice(picked) && !geminiHasKey(); } catch (eK) { needKey = false; }
  if (!needKey) {
    try { collapseVoiceCard(); } catch (eC) {}
    try { var cc = $id("chatCard"); if (cc) cc.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (eS) {}
  }
});
function setVoiceCard(open, scroll) {
  try {
    var body = $id("voiceBody"), head = $id("voiceHead"), chev = $id("voiceChev");
    if (body) body.hidden = !open;
    if (head) head.setAttribute("aria-expanded", open ? "true" : "false");
    if (chev) chev.textContent = open ? "▾" : "▸";
    try { reapplyLockedVoice(); } catch (eRL) {}
    try { syncChangeVoiceLabel(); } catch (eSL5) {}
    if (scroll) {
      var t = $id(open ? "voiceCard" : "chatCard");
      if (t) { try { t.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (eS2) {} }
    }
  } catch (e) {}
}
function expandVoiceCard(scroll) { setVoiceCard(true, !!scroll); }
function collapseVoiceCard() { setVoiceCard(false, false); }
try {
  window.ParrotVoices = {
    open: function (s) { setVoiceCard(true, s !== false); },
    close: function () { setVoiceCard(false, false); },
    toggle: function () { try { var b = $id("voiceBody"); setVoiceCard(!!(b && b.hidden), false); } catch (e) {} }
  };
} catch (eW) {}
try {
  var changeVoiceBtn = $id("changeVoiceBtn");
  if (changeVoiceBtn) changeVoiceBtn.addEventListener("click", function () {
    try { setVoiceCard(true, true); } catch (eO) {}
  });
} catch (eB) {}
try {
  var voiceHelpPip = $id("voiceHelpPip"), voiceTipBlurb = $id("voiceTipBlurb");
  if (voiceHelpPip && voiceTipBlurb) {
    var toggleVoiceTip = function () {
      try { voiceTipBlurb.hidden = !voiceTipBlurb.hidden; } catch (eT) {}
    };
    voiceHelpPip.addEventListener("click", function (e) {
      try { e.stopPropagation(); } catch (eS) {}
      try { e.preventDefault(); } catch (eP) {}
      toggleVoiceTip();
    });
    voiceHelpPip.addEventListener("keydown", function (e) {
      try {
        if (e.key === "Enter" || e.key === " ") { e.stopPropagation(); e.preventDefault(); toggleVoiceTip(); }
      } catch (eK) {}
    });
    document.addEventListener("click", function (e) {
      try {
        if (voiceTipBlurb.hidden) return;
        var t = e.target;
        if (t === voiceHelpPip || (voiceHelpPip.contains && voiceHelpPip.contains(t))) return;
        if (t === voiceTipBlurb || (voiceTipBlurb.contains && voiceTipBlurb.contains(t))) return;
        voiceTipBlurb.hidden = true;
      } catch (eO2) {}
    });
    var voiceTipAudio = $id("voiceTipAudio"), voiceTipPlayBtn = $id("voiceTipPlayBtn");
    var resetTipBtn = function () {
      try { if (voiceTipPlayBtn) voiceTipPlayBtn.textContent = "🔊 Read for me"; } catch (eR) {}
    };
    if (voiceTipAudio && voiceTipPlayBtn) {
      try {
        voiceTipAudio.addEventListener("ended", resetTipBtn);
        voiceTipAudio.addEventListener("error", resetTipBtn);
        voiceTipAudio.addEventListener("pause", function () {
          try { if (voiceTipAudio.ended || !voiceTipAudio.error) resetTipBtn(); } catch (eP2) {}
        });
      } catch (eL) {}
      voiceTipPlayBtn.addEventListener("click", function (e) {
        try { e.stopPropagation(); } catch (eS) {}
        try { e.preventDefault(); } catch (eP) {}
        try {
          if (voiceTipAudio.paused) {
            try { var pr = voiceTipAudio.play(); if (pr && pr.catch) pr.catch(resetTipBtn); } catch (ePlay) { resetTipBtn(); return; }
            voiceTipPlayBtn.textContent = "⏸ Stop";
          } else {
            voiceTipAudio.pause();
            try { voiceTipAudio.currentTime = 0; } catch (eRw) {}
            resetTipBtn();
          }
        } catch (eT2) { resetTipBtn(); }
      });
    }
  }
} catch (eB2) {}
syncChatPads();
try {
  var sk = ""; try { sk = geminiGetKey(); } catch (eS) {}
  if (sk) { try { $id("gemini-key-input").placeholder = "**** (Saved in browser)"; } catch (eP) {} }
} catch (e) {}
syncGemLock();
(function wireGemKey() {
  var inp = $id("gemini-key-input"), save = $id("save-gemini-key"), test = $id("gemTestBtn"), clearB = $id("clear-gemini-key");
  if (save) save.addEventListener("click", function () {
    if (save.disabled) return;
    try { persistVoiceSel(voiceSel ? voiceSel.value : getPersistedVoiceSel()); } catch (eP) {}
    try {
      var inputEl = inp;
      var rawKey = "";
      try { rawKey = (inputEl && inputEl.value && !inputEl.value.startsWith("****")) ? inputEl.value.trim() : ""; } catch (eRK) { rawKey = ""; }
      if (!rawKey) {
        var _hasK = false;
        try { _hasK = (typeof geminiHasKey === "function") ? geminiHasKey() : !!(savedGeminiApiKey || localStorage.getItem("pm_gemini_api_key")); } catch (eHK) { _hasK = false; }
        if (_hasK) { try { voiceMsg("Key already saved — input shows the **** mask. Paste a new key to replace it."); } catch (eM1) {} }
        else { try { voiceMsg("Paste your Gemini API key into the box first (not the **** mask)."); } catch (eM2) {} }
        return;
      }
      /* Store the real unmasked key immediately (never the **** mask). */
      try { localStorage.setItem('pm_gemini_api_key', rawKey); } catch (ePS1) {}
      try { savedGeminiApiKey = rawKey; } catch (ePS2) {}
      try { if (typeof window !== "undefined") window.savedGeminiApiKey = rawKey; } catch (ePS3) {}
      try { geminiVerifySave(rawKey); } catch (eV) {}
    } catch (eSV) { try { geminiVerifySave(inp && inp.value ? inp.value : ""); } catch (eV2) {} }
  });
  if (clearB) clearB.addEventListener("click", function () {
    if (clearB.disabled) return;
    try { localStorage.removeItem('pm_gemini_api_key'); } catch (eR00) {}
    try { window.localStorage.removeItem("pm_gemini_api_key"); } catch (eR0) {}
    try { window.localStorage.removeItem(GEMINI_KEY_LS); } catch (eR) {}
    try { savedGeminiApiKey = ""; } catch (eSG) {}
    try { if (typeof window !== "undefined") window.savedGeminiApiKey = ""; } catch (eSG2) {}
    try { if (inp) { inp.value = ""; inp.placeholder = "Paste your free-tier API key here..."; try { inp.removeAttribute("disabled"); inp.disabled = false; } catch (eD) {} } } catch (eC2) {}
    try { hideChatGemWarn(); } catch (eHW) {}
    try { if (typeof hideGemWarn === "function") hideGemWarn(); } catch (eHW2) {}
    voiceMsg("Gemini key cleared — built-in voices in use.");
    try { syncGemLock(); } catch (eL2) {}
  });
  if (test) test.addEventListener("click", function () {
    if (test.disabled) return;
    /* Test uses directGeminiTts("Voice check.", selectedVoice, key) —
       self-contained, bypasses gv.js — + the same chatEl/playChatUrl
       audio pipeline as Send. */
    var selectedVoice = null;
    try { selectedVoice = geminiSelectedName(curVoice()) || geminiGetVoice(); } catch (eV) { try { selectedVoice = geminiGetVoice(); } catch (eV2) { selectedVoice = "Aoede"; } }
    try {
      var _stripT = String(selectedVoice || "").replace(/^gemini-/i, "").trim();
      if (_stripT) {
        var _capT = _stripT.charAt(0).toUpperCase() + _stripT.slice(1).toLowerCase();
        if (typeof GEMINI_VOICES !== "undefined" && GEMINI_VOICES.indexOf(_capT) >= 0) selectedVoice = _capT;
        else if (typeof GEMINI_VOICES !== "undefined" && GEMINI_VOICES.indexOf(_stripT) >= 0) selectedVoice = _stripT;
      }
    } catch (eST) {}
    if (!selectedVoice) selectedVoice = "Aoede";
    var _preKey = "";
    try { _preKey = (typeof geminiResolveApiKey === "function") ? (geminiResolveApiKey() || "") : ""; } catch (ePK) { _preKey = ""; }
    if (!_preKey) {
      try {
        var _inp0 = document.getElementById("gemini-key-input");
        var _raw0 = (_inp0 && _inp0.value && !_inp0.value.startsWith("****") ? _inp0.value.trim() : "") || savedGeminiApiKey || localStorage.getItem("pm_gemini_api_key");
        _preKey = (typeof _raw0 === "string") ? _raw0.trim() : "";
      } catch (ePK2) { _preKey = ""; }
    }
    if (!_preKey || _preKey.startsWith("****")) {
      var _msg0 = "⚠️ Gemini voice needs an API key (status: nokey). Paste your free key in the Voice card, tap Save, then Test again.";
      try { showChatGemWarn(_msg0); } catch (eW0) {}
      voiceMsg("Paste your Gemini key into the box first (not the **** mask).");
      try { var _fi = document.getElementById("gemini-key-input"); if (_fi) _fi.focus(); } catch (eF2) {}
      return;
    }
    test.disabled = true;
    var old = test.textContent;
    try { test.textContent = "…"; } catch (eT) {}
    voiceMsg("Testing key… speaking a short line as " + selectedVoice + ".");
    try { hideChatGemWarn(); } catch (eHW3) {}
    try { if (typeof ensureGraph === "function") ensureGraph(); } catch (eEG) {}
    withTimeout(directGeminiTts("Voice check.", selectedVoice, _preKey), 60000, "gemini-test").then(function (wav) {
      try {
        if (!wav || !wav.size) throw new Error("HTTP 200: Gemini returned no audio data");
        var chain = Promise.resolve(wav);
        try { chain = chain.then(function (b) { return padVoiceBlobTail(b).then(function (p) { return p || b; }); }); } catch (ePd) {}
        chain.then(function (useBlob) {
          var go = function (finalBlob) {
            var url = "";
            try { url = URL.createObjectURL(finalBlob); } catch (eU) { url = ""; }
            if (!url) {
              var _b2 = "⚠️ Chat Gemini voice \"" + selectedVoice + "\" failed (status: playback-error). No audio generated.";
              try { showChatGemWarn(_b2); } catch (eWb2) {}
              voiceMsg("Key saved, but playback failed — tap Test again.");
              return;
            }
            try { if (typeof applyPitchToAudio === "function") applyPitchToAudio(chatEl); } catch (ePR) {}
            playChatUrl(url).then(function (res) {
              try { URL.revokeObjectURL(url); } catch (eU2) {}
              if (res && (res.ok || res.blob)) { try { hideChatGemWarn(); } catch (eH) {} voiceMsg("Key works ✓ — Gemini voice ready."); }
              else {
                var _b3 = "⚠️ Chat Gemini voice \"" + selectedVoice + "\" failed (status: playback-error). No audio generated.";
                try { showChatGemWarn(_b3); } catch (eW3) {}
                voiceMsg("Key saved, but playback failed — tap Test again.");
              }
            }, function () {
              try { URL.revokeObjectURL(url); } catch (eU3) {}
              var _b4 = "⚠️ Chat Gemini voice \"" + selectedVoice + "\" failed (status: playback-error). No audio generated.";
              try { showChatGemWarn(_b4); } catch (eW4) {}
              voiceMsg("Key saved, but playback failed — tap Test again.");
            });
          };
          try {
            var _pr = getPitchVal();
            if (isFinite(_pr) && _pr > 0.79 && _pr <= 1.26 && Math.abs(_pr - 1) > 0.005 && typeof pitchShiftWavBlob === "function") {
              withTimeout(pitchShiftWavBlob(useBlob, _pr), 60000, "pitch-render").then(function (pitched) { go(pitched || useBlob); }, function () { go(useBlob); });
            } else go(useBlob);
          } catch (ePp) { go(useBlob); }
        }, function () {
          var _b5 = "⚠️ Chat Gemini voice \"" + selectedVoice + "\" failed (status: empty). No audio generated.";
          try { showChatGemWarn(_b5); } catch (eW5) {}
          voiceMsg("Test failed (empty) — check connection and retry.");
        });
      } catch (eIn) {
        var _mIn = String((eIn && eIn.message) || eIn);
        var _bIn = "⚠️ Chat Gemini voice \"" + selectedVoice + "\" failed (" + _mIn + "). No audio generated.";
        try { showChatGemWarn(_bIn); } catch (eWB2) {}
        voiceMsg("Test failed (" + _mIn + ") — check connection and retry.");
      }
    }).catch(function (e) {
      var m = String((e && e.message) || e);
      var _banner2 = "⚠️ Chat Gemini voice \"" + selectedVoice + "\" failed (" + m + "). No audio generated.";
      try { showChatGemWarn(_banner2); } catch (eWB3) {}
      if (/400|401|403|rejected/i.test(m)) voiceMsg("Gemini key rejected (" + m + ") — check the key and Save again.");
      else voiceMsg("Test failed (" + m + ") — check connection and retry.");
    }).then(function () {
      try { test.textContent = old; } catch (eT2) {}
      syncGemLock();
    });
  });
})();
