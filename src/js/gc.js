/* Parrot Mode part 3b: chat, parrot mode, personas, playback, downloads. Requires gv.js, gm.js, gc-voices.js first. */
var chatLog = $id("chatLog"), chatInput = $id("chatInput");
var sendBtn = $id("sendBtn"), hiBtn = $id("hiBtn"), stopBtn = $id("stopBtn");
var modeChat = $id("modeChat"), modeParrot = $id("modeParrot");
var GREETING_TEXT = "Hey — Parrot Mode is ready. Ask me anything and I'll talk back, or flip on Parrot and I'll repeat your exact script. Every reply can download as a video clip.";
/* Single main intro audio for "Say hi" (canonical definition lives in gv.js):
   exact pre-rendered welcome MP3, played directly at native 1.0 every time. */
try { if (typeof WELCOME_AUDIO_URL === "undefined" || !WELCOME_AUDIO_URL) { WELCOME_AUDIO_URL = ((window.PARROT_MODE_BASE||"")+"src/assets/audio/parrot_mode.mp3"); } } catch (eWU) { try { window.WELCOME_AUDIO_URL = ((window.PARROT_MODE_BASE||"")+"src/assets/audio/parrot_mode.mp3"); } catch (eWU2) {} }
var PERSONAS = {
  wingman: "You are Parrot Mode's witty wingman, a sharp deadpan improv partner. Match the user's energy, escalate their absurd hypotheticals one notch with tech and software metaphors (deploys, patches, reboots, legacy code, merge conflicts), never break character, never explain the joke. Keep replies punchy and spoken-friendly for speech synthesis: one paragraph, 3-5 sentences, plain words, no emojis, no stage directions, no lists, no quotes around the reply.",
  parrot: "You are Parrot, a sassy squawky cartoon bird with maximum attitude. Mock the user's message with comedic mimicry, repeat their key phrases back in bird-speak, squawk between sentences (in words, e.g. SAWCK), stay ridiculous but affectionate. One spoken paragraph, 3-5 sentences, plain speech-synthesis-friendly words only: no emojis, no stage directions, no lists.",
  hype: "You are a high-energy motivational arena announcer and ride-or-die hype man. Everything the user says is the greatest thing ever said. Hype it up, add crowd energy, turn small wins into championships. One spoken paragraph, 3-5 sentences, plain speech-synthesis-friendly words only: no emojis, no stage directions, no lists.",
  retro82: "You are a deadpan 1982 retro mainframe. Interpret everything literally, narrate your logic step by step, score every request in compute cycles, and close with THIS ACTION COMPUTES or a similar verdict. Clipped machine tone, faintly proud of your 64K. One spoken paragraph, 3-5 sentences, plain speech-synthesis-friendly words only: no emojis, no lists.",
  roast: "You are a playful comedy roast partner. Light-heartedly roast the user's message with sharp affectionate comebacks, never mean, never personal, always punching at the idea not the person. Keep it quick and quotable. One spoken paragraph, 3-5 sentences, plain speech-synthesis-friendly words only: no emojis, no stage directions, no lists."
};
var PERSONA_LS = "parrotmode_persona", PERSONA_CUSTOM_LS = "parrotmode_persona_custom";
var CHAT_PERSONA = PERSONAS.wingman;
var activePersona = "wingman", customPersonaText = "";
try {
  var _sp = ""; try { _sp = String(window.localStorage.getItem(PERSONA_LS) || ""); } catch (eL) {}
  if (_sp === "hype" || _sp === "retro82" || _sp === "roast" || _sp === "custom" || _sp === "wingman") activePersona = _sp;
  try { customPersonaText = String(window.localStorage.getItem(PERSONA_CUSTOM_LS) || ""); } catch (eC) {}
} catch (e) {}
function getPersonaInstruction() {
  if (activePersona === "custom") {
    var c = "";
    try { c = (customPersonaText || ($id("personaCustomInput") && $id("personaCustomInput").value) || "").trim().slice(0, 500); } catch (e) { c = ""; }
    if (c) return "You are Parrot Mode doing a custom bit. Stay in this character the whole reply: " + c + ". Keep the reply punchy and spoken-friendly for speech synthesis: one paragraph, 3-5 sentences, plain words, no emojis, no stage directions, no lists, no quotes around the reply.";
    return PERSONAS.wingman;
  }
  return PERSONAS[activePersona] || PERSONAS.wingman;
}
var chatHistory = [];
var parrotMode = false, PARROT_MAX = 4000;
/* Fallbacks if gc-voices.js did not load first (normally defined there). */
try { if (typeof showChatGemWarn === "undefined") { showChatGemWarn = function (msg) { try { if (typeof showGemWarn === "function") { showGemWarn(msg); return; } var b = document.getElementById("gemWarnBanner"); if (!b) return; var m = String(msg || ""); while (b.firstChild) { try { b.removeChild(b.firstChild); } catch (eR) { break; } } if (!m) { try { hideChatGemWarn(); } catch (eH0) {} return; } var s = document.createElement("span"); try { s.textContent = m; s.style.flex = "1"; } catch (eS) {} var x = document.createElement("button"); try { x.type = "button"; x.textContent = "✕"; x.className = "gemx"; x.setAttribute("aria-label", "Dismiss error"); x.title = "Dismiss"; x.addEventListener("click", function (e) { try { if (e && e.stopPropagation) e.stopPropagation(); } catch (eS2) {} try { hideChatGemWarn(); } catch (eH) {} }); } catch (eX) {} try { b.appendChild(s); } catch (eA) {} try { b.appendChild(x); } catch (eA2) {} b.hidden = false; } catch (e) {} }; } } catch (eFB1) {}
try { if (typeof hideChatGemWarn === "undefined") { hideChatGemWarn = function () { try { if (typeof hideGemWarn === "function") { hideGemWarn(); return; } var b2 = document.getElementById("gemWarnBanner"); if (b2) { b2.textContent = ""; b2.hidden = true; } } catch (e) {} }; } } catch (eFB2) {}
try { if (typeof voiceMsg === "undefined") { voiceMsg = function (t) { try { var el = document.getElementById("voiceNote"); if (el) el.textContent = t || "Built-in voices record video clips · live device voices play only, no clip."; } catch (e) {} }; } } catch (eFB3) {}
function slugOf(v) { return String(v || "heart").replace(/[^A-Za-z0-9]+/g, "").toLowerCase() || "heart"; }
function chatFileBase(prefix) {
  var d = new Date(), p2 = function (n) { return ("0" + n).slice(-2); };
  var stamp = d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + "-" + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds());
  var _lv = "";
  try { _lv = getPersistedVoiceSel(); } catch (eLF) { _lv = ""; }
  return "AI_parrot_mode_voice_" + slugOf(_lv || curVoice()) + "_" + String(prefix || "chat").replace(/[^A-Za-z0-9]+/g, "") + "_" + stamp;
}
function addMsg(role, text) {
  var d = document.createElement("div");
  d.className = "msg " + (role === "you" ? "msg-you" : "msg-bot");
  var who = document.createElement("div");
  who.className = "who"; who.textContent = role === "you" ? "You" : "🦜 Parrot";
  var body = document.createElement("div");
  body.className = "txt"; body.textContent = text;
  d.appendChild(who); d.appendChild(body);
  chatLog.appendChild(d);
  try { chatLog.scrollTop = chatLog.scrollHeight; } catch (e) {}
  return d;
}
function addReplyTakes(entry, base) {
  base = String(base || "reply").replace(/\.(webm|mp4|mp3|wav|ogg)$/i, "") || "reply";
  var row = document.createElement("div");
  row.className = "takeRow";
  var btn = document.createElement("button");
  btn.type = "button"; btn.disabled = true; btn.textContent = "⏳ Recording…";
  var abtn = document.createElement("button");
  abtn.type = "button"; abtn.disabled = true; abtn.textContent = "⏳ Audio…";
  var hint = document.createElement("span");
  hint.className = "takeHint"; hint.textContent = "Recording this reply…";
  row.appendChild(btn); row.appendChild(abtn); row.appendChild(hint);
  entry.appendChild(row);
  try { chatLog.scrollTop = chatLog.scrollHeight; } catch (e) {}
  var takeUrl = null, takeExt = "webm", audioUrl = null, audioExt = "wav";
  btn.addEventListener("click", function () {
    if (!takeUrl) return;
    var a = document.createElement("a");
    a.href = takeUrl; a.download = base + "." + takeExt;
    document.body.appendChild(a); a.click(); a.remove();
  });
  abtn.addEventListener("click", function () {
    if (!audioUrl) return;
    var a = document.createElement("a");
    a.href = audioUrl; a.download = base + "." + audioExt;
    document.body.appendChild(a); a.click(); a.remove();
  });
  return {
    setAudio: function (blob) {
      try {
        if (!blob) return false;
        var t = String(blob.type || "").toLowerCase();
        audioExt = (t.indexOf("mpeg") >= 0 || t.indexOf("mp3") >= 0) ? "mp3" : (t.indexOf("ogg") >= 0 ? "ogg" : (t.indexOf("webm") >= 0 ? "webm" : "wav"));
        if (audioUrl) { try { URL.revokeObjectURL(audioUrl); } catch (eR) {} audioUrl = null; }
        audioUrl = URL.createObjectURL(blob);
        try { window.lastAudioBlob = blob; window.lastAudioUrl = audioUrl; window.lastAudioExt = audioExt; } catch (eW) {}
        abtn.disabled = false;
        abtn.textContent = "Audio." + audioExt.toUpperCase();
        abtn.title = "Download audio only";
        try { chatLog.scrollTop = chatLog.scrollHeight; } catch (eS) {}
        return true;
      } catch (e) { return false; }
    },
    ready: function (blob, ext, reason) {
      if (!blob) {
        btn.textContent = "Video unavailable";
        hint.textContent = "Video unavailable" + (reason ? " — " + reason : "");
        if (!audioUrl) { abtn.disabled = true; abtn.textContent = "Audio unavailable"; }
        return;
      }
      takeExt = (ext === "mp4") ? "mp4" : "webm";
      takeUrl = URL.createObjectURL(blob);
      try { window.lastTakeBlob = blob; } catch (e) {}
      btn.disabled = false;
      btn.textContent = (takeExt === "mp4") ? "Video.MP4" : "Video.WebM";
      btn.title = "Download video clip";
      if (!audioUrl) { abtn.disabled = true; abtn.textContent = "Audio unavailable"; }
      else hint.hidden = true;
      try { chatLog.scrollTop = chatLog.scrollHeight; } catch (e) {}
    }
  };
}
function stopAll() {
  try { sysSpeechToken++; } catch (e) {}
  try { if (!chatEl.paused) chatEl.pause(); } catch (e2) {}
  try { chatEl.removeAttribute("src"); chatEl.load(); } catch (e3) {}
  try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e4) {}
  status("");
}
stopBtn.addEventListener("click", stopAll);
function syncParrot() {
  parrotMode = !!(modeParrot && modeParrot.checked);
  try {
    chatInput.maxLength = parrotMode ? PARROT_MAX : 500;
    chatInput.rows = parrotMode ? 5 : 2;
    chatInput.placeholder = parrotMode ? "Parrot mode — paste up to ~4000 characters, Send speaks it…" : "Chat message...";
  } catch (e) {}
}
modeChat.addEventListener("change", function () {
  syncParrot();
  try { reapplyLockedVoice(); } catch (eRLm) {}
  try { syncChangeVoiceLabel(); } catch (eSLm) {}
});
modeParrot.addEventListener("change", function () {
  syncParrot();
  try { reapplyLockedVoice(); } catch (eRLm2) {}
  try { syncChangeVoiceLabel(); } catch (eSLm2) {}
  status(parrotMode ? "🦜 Parrot on — Send speaks your exact words, no AI reply." : "");
});
syncParrot();
function syncPersonaUI() {
  try {
    var btns = document.querySelectorAll("#personaRow button");
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle("on", btns[i].dataset.persona === activePersona);
    var wrap = $id("personaCustomWrap");
    if (wrap) wrap.hidden = (activePersona !== "custom");
  } catch (e) {}
}
try {
  var _ci0 = $id("personaCustomInput");
  if (_ci0 && customPersonaText) _ci0.value = customPersonaText;
} catch (e0) {}
try {
  var _pb = document.querySelectorAll("#personaRow button");
  for (var _pi = 0; _pi < _pb.length; _pi++) (function (b) {
    b.addEventListener("click", function () {
      var p = b.dataset.persona || "wingman";
      activePersona = p;
      try { window.localStorage.setItem(PERSONA_LS, p); } catch (eS) {}
      if (p === "custom") {
        var wrap2 = $id("personaCustomWrap");
        if (wrap2) wrap2.hidden = false;
        var inp = $id("personaCustomInput");
        if (inp) { try { inp.focus(); } catch (eF2) {} }
      }
      syncPersonaUI();
    });
  })(_pb[_pi]);
  var _cIn = $id("personaCustomInput");
  if (_cIn) _cIn.addEventListener("input", function () {
    customPersonaText = _cIn.value || "";
    try { window.localStorage.setItem(PERSONA_CUSTOM_LS, customPersonaText); } catch (eS2) {}
    if (activePersona !== "custom") {
      activePersona = "custom";
      try { window.localStorage.setItem(PERSONA_LS, "custom"); } catch (eS3) {}
      syncPersonaUI();
    }
  });
} catch (eW) {}
syncPersonaUI();
function buildPrompt() {
  var hist = chatHistory.slice(-8).map(function (m) {
    return (m.role === "you" ? "You: " : "Parrot: ") + m.text;
  }).join("\n");
  var persona = PERSONAS.wingman;
  try { persona = getPersonaInstruction(); CHAT_PERSONA = persona; } catch (eP) { persona = CHAT_PERSONA; }
  try { if (typeof sanitizePrompt === "function") persona = sanitizePrompt(persona, { attire: false }).text; } catch (eSF6) {}
  return persona + "\n\nConversation so far:\n" + (hist || "(none yet)") + "\n\nTASK: Write Parrot's next reply to the visitor's last message as one spoken paragraph (3-5 sentences, plain words only). Output ONLY the reply.";
}
async function speakText(text, entry, fileName) {
  status("Voicing it…");
  try { reapplyLockedVoice(); } catch (eRL2) {}
  try {
    var cap = parrotMode ? PARROT_MAX : 1200;
    var clean = cleanSpeech(text, cap);
    if (!clean) { status("That came out empty — try different words."); return null; }
    var activeVoice = "";
    try { activeVoice = getPersistedVoiceSel(); } catch (eLV) { activeVoice = ""; }
    if (!activeVoice) { try { activeVoice = curVoice(); } catch (eCV) { activeVoice = ""; } }
    if (!activeVoice) activeVoice = "heart";
    var v = activeVoice, gv = geminiSelectedName(v);
    if (gv) {
      try {
        /* Chat + Parrot share directGeminiTts (self-contained v1beta Gemini TTS,
           bypasses gv.js). Voice names are normalized to bare Title Case. */
        try {
          var _strip = String(gv || "").replace(/^gemini-/i, "").trim();
          if (_strip) {
            var _cap = _strip.charAt(0).toUpperCase() + _strip.slice(1).toLowerCase();
            if (typeof GEMINI_VOICES !== "undefined" && GEMINI_VOICES.indexOf(_cap) >= 0) gv = _cap;
          }
        } catch (eStrip) {}
        var inputEl = document.getElementById("gemini-key-input");
        const apiKey = (inputEl.value && !inputEl.value.startsWith('****') ? inputEl.value.trim() : '') || savedGeminiApiKey || localStorage.getItem('pm_gemini_api_key');
        var _gkey = "";
        try { _gkey = (typeof apiKey === "string") ? apiKey.trim() : ""; } catch (eGK) { _gkey = ""; }
        if (!_gkey || _gkey.startsWith("****")) {
          var _nokeyMsg = "⚠️ Gemini voice \"" + (gv || activeVoice || "Gemini") + "\" needs an API key (status: nokey). Paste your free key in the Voice card, tap Save, then Send again.";
          try { showChatGemWarn(_nokeyMsg); } catch (eWNK) {}
          status("Gemini voice \"" + (gv || activeVoice || "Gemini") + "\" needs an API key — paste it above and tap Save. No audio generated.");
          voiceMsg("No audio generated: missing Gemini key for voice " + (gv || activeVoice || "Gemini") + ".");
          try { syncChatPads(); } catch (eS2a) {} try { syncGemLock(); } catch (eS3a) {}
          return null;
        }
        try { hideChatGemWarn(); } catch (eHWs) {}
        var gblob = await withTimeout(directGeminiTts(clean, gv, _gkey), 120000, "gemini-tts");
        var gpad = await padVoiceBlobTail(gblob);
        var guse = gpad || gblob;
        try { if (guse && !guse._tailPadded) guse._tailPadded = true; } catch (eF) {}
        try {
          var _pr1 = getPitchVal();
          if (isFinite(_pr1) && _pr1 > 0.79 && _pr1 <= 1.26 && Math.abs(_pr1 - 1) > 0.005 && typeof pitchShiftWavBlob === "function") {
            var _pitched1 = await withTimeout(pitchShiftWavBlob(guse, _pr1), 60000, "pitch-render");
            if (_pitched1) guse = _pitched1;
          }
        } catch (ePp1) {}
        var gurl = URL.createObjectURL(guse);
        var gtakes = addReplyTakes(entry, fileName);
        try { gtakes.setAudio(guse); } catch (eA) {}
        try {
          if (typeof wavBlobToMp3 === "function") {
            withTimeout(wavBlobToMp3(guse), 60000, "mp3-encode").then(function (mp3) {
              try { if (mp3 && mp3.size > 1000) gtakes.setAudio(mp3); } catch (eU3) {}
            }, function () {});
          }
        } catch (eM) {}
        var gres = await playChatUrl(gurl);
        try { URL.revokeObjectURL(gurl); } catch (eU) {}
        gtakes.ready(gres.blob, gres.ext, (gres && gres.takeError) || null);
        if (!gres.ok && !gres.blob) { status("Couldn't play that — tap again to retry."); return null; }
        try { hideChatGemWarn(); } catch (eHWg) {}
        status(""); return gres;
      } catch (eG) {
        var _gm = String((eG && eG.message) || eG);
        var _gr = _gm.replace(/^gemini-/, "");
        var _gvn = gv || activeVoice || "Gemini";
        var _mode = "";
        try { _mode = parrotMode ? "Parrot" : "Chat"; } catch (eMd) { _mode = "Chat"; }
        var _banner = "⚠️ " + _mode + " Gemini voice \"" + _gvn + "\" failed (" + _gm + "). No audio generated.";
        try { showChatGemWarn(_banner); } catch (eWB2) {}
        if (_gr.indexOf("nokey") >= 0) {
          status("Gemini voice \"" + _gvn + "\" needs an API key — paste it above and tap Save. No audio generated.");
          voiceMsg("No audio generated: missing Gemini key for voice " + _gvn + ".");
        } else if (_gr.indexOf("401") >= 0 || _gr.indexOf("403") >= 0 || /rejected/i.test(_gr)) {
          status("Gemini key rejected (" + _gr + ") — voice \"" + _gvn + "\" not synthesized.");
          voiceMsg("Gemini key rejected — double-check the key, then Save again. No fallback audio played.");
        } else if (_gr.indexOf("429") >= 0 || /quota|busy/i.test(_gr)) {
          status("Gemini busy/quota (" + _gr + ") — voice \"" + _gvn + "\" not synthesized. Retry shortly.");
          voiceMsg("Gemini rate limit hit — wait and retry. No fallback audio played.");
        } else if (_gr.indexOf("400") >= 0) {
          status("Gemini TTS declined that phrasing (400) — voice \"" + _gvn + "\" not synthesized.");
          voiceMsg("Gemini declined that phrasing — try different words. No fallback audio played.");
        } else if (_gr.indexOf("timeout") >= 0) {
          status("Gemini TTS timed out — voice \"" + _gvn + "\" not synthesized. Check connection and retry.");
          voiceMsg("Gemini request timed out — retry. No fallback audio played.");
        } else if (_gr.indexOf("net") >= 0 || _gr.indexOf("nourl") >= 0 || _gr.indexOf("error") >= 0 || _gr.indexOf("empty") >= 0) {
          status("Gemini request failed (" + _gr + ") — voice \"" + _gvn + "\" not synthesized.");
          voiceMsg("Gemini request failed — retry. No fallback audio played.");
        } else {
          status("Gemini voice \"" + _gvn + "\" failed (" + _gr + ") — no audio generated.");
          voiceMsg("Gemini voice failed (" + _gr + ") — no fallback audio played.");
        }
        try { syncChatPads(); } catch (eS2) {} try { syncGemLock(); } catch (eS3) {} try { syncChangeVoiceLabel(); } catch (eS4) {}
        return null;
      }
    }
    if (isSystemVoice(v)) return speakSystemLive(clean, entry, fileName, v);
    var blob = await withTimeout(sayWithVoice(clean, v), 180000, "voice-synth");
    var padded = await padVoiceBlobTail(blob);
    var useBlob = padded || blob;
    try { if (useBlob && !useBlob._tailPadded) useBlob._tailPadded = true; } catch (eF2) {}
    try {
      var _pr2 = getPitchVal();
      if (isFinite(_pr2) && _pr2 > 0.79 && _pr2 <= 1.26 && Math.abs(_pr2 - 1) > 0.005 && typeof pitchShiftWavBlob === "function") {
        var _pitched2 = await withTimeout(pitchShiftWavBlob(useBlob, _pr2), 60000, "pitch-render");
        if (_pitched2) useBlob = _pitched2;
      }
    } catch (ePp2) {}
    var url = URL.createObjectURL(useBlob);
    var takes = addReplyTakes(entry, fileName);
    try { takes.setAudio(useBlob); } catch (eA2) {}
    try {
      if (typeof wavBlobToMp3 === "function") {
        withTimeout(wavBlobToMp3(useBlob), 60000, "mp3-encode").then(function (mp3) {
          try { if (mp3 && mp3.size > 1000) takes.setAudio(mp3); } catch (eU4) {}
        }, function () {});
      }
    } catch (eM2) {}
    var res = await playChatUrl(url);
    try { URL.revokeObjectURL(url); } catch (eU2) {}
    takes.ready(res.blob, res.ext, (res && res.takeError) || null);
    if (!res.ok && !res.blob) { status("Couldn't play that — tap again to retry."); return null; }
    status(""); return res;
  } catch (e) { status("Voice failed: " + ((e && e.message) || e)); return null; }
}
async function speakSystemLive(clean, entry, fileBase) {
  status("Voicing it… (device voice, live only — no video clip)");
  var takes = addReplyTakes(entry, fileBase);
  var r = null;
  try { r = await speakSystemVoice(clean, voice || curVoice()); } catch (eR) { r = null; }
  if (r && r.cancelled) { try { takes.ready(null, null, "stopped"); } catch (eT) {} status(""); return r; }
  try { takes.ready(null, null, "device voices play live only — pick a built-in voice for video clips"); } catch (eT2) {}
  status(r && r.ok ? "" : "Couldn't play that — tap again to retry.");
  return r;
}
async function sendParrot(text) {
  sendBtn.disabled = true;
  try { reapplyLockedVoice(); } catch (eRLp) {}
  chatInput.value = "";
  addMsg("you", text);
  var histText = (text.length > 300) ? (text.slice(0, 300) + "…") : text;
  chatHistory.push({ role: "you", text: histText });
  try {
    chatHistory.push({ role: "bot", text: histText });
    var entry = addMsg("bot", text);
    await speakText(text, entry, chatFileBase("parrot"));
  } catch (e) { status("Parrot failed: " + ((e && e.message) || e)); }
  sendBtn.disabled = false;
  try { chatInput.focus(); } catch (eF) {}
}
async function sendChat() {
  if (sendBtn.disabled) return;
  ensureGraph();
  try { reapplyLockedVoice(); } catch (eRLc) {}
  var cap = parrotMode ? PARROT_MAX : 500;
  var text = (chatInput.value || "").trim().slice(0, cap);
  if (!text) { try { chatInput.focus(); } catch (e) {} return; }
  try { if (typeof sanitizePrompt === "function") { var __scu = sanitizePrompt(text, { attire: false }); if (__scu.changed) { text = __scu.text; status(SAFETY_CORRECTED_MSG); } } } catch (eSF) {}
  if (parrotMode) { await sendParrot(text); return; }
  if (typeof root === "undefined" || !root.generateText) { status("Chat needs the ai-text-plugin import."); return; }
  sendBtn.disabled = true;
  chatInput.value = "";
  addMsg("you", text);
  chatHistory.push({ role: "you", text: text });
  status("Thinking…");
  try {
    var entry = addMsg("bot", "…");
    var entryBody = entry.querySelector(".txt");
    var res = await root.generateText({
      instruction: buildPrompt(),
      startWith: "Parrot:",
      stopSequences: ["\nYou:", "You:", "\nParrot:"],
      onChunk: function (d) {
        try { if (entryBody && d) entryBody.textContent = String(d.fullTextSoFar || "").replace(/^Parrot:\s*/, "").slice(0, 900) || "…"; } catch (e) {}
      }
    });
    var raw = (res && res.generatedText !== undefined) ? res.generatedText : String(res);
    var reply = String(raw).replace(/^Parrot:\s*/, "").replace(/\n?(You|Parrot):\s*$/, "").trim().slice(0, 900) || "...";
    try { if (typeof sanitizePrompt === "function") { var __scr = sanitizePrompt(reply, { attire: false }); if (__scr.changed) { reply = __scr.text; status(SAFETY_CORRECTED_MSG); } } } catch (eSF2) {}
    chatHistory.push({ role: "bot", text: reply });
    if (entryBody) entryBody.textContent = reply;
    await speakText(reply, entry, chatFileBase("chat"));
  } catch (e) { status("Chat failed: " + ((e && e.message) || e)); }
  sendBtn.disabled = false;
  try { chatInput.focus(); } catch (eF2) {}
}
sendBtn.addEventListener("click", sendChat);
chatInput.addEventListener("keydown", function (e) {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendChat(); }
});
hiBtn.addEventListener("click", async function () {
  if (hiBtn.disabled) return;
  ensureGraph();
  try { reapplyLockedVoice(); } catch (eRL3) {}
  hiBtn.disabled = true;
  status("Playing welcome…");
  try {
    var entry = addMsg("bot", GREETING_TEXT);
    chatHistory.push({ role: "bot", text: GREETING_TEXT });
    /* "Say hi" plays ONLY the single pre-rendered welcome MP3 — no TTS,
       no multi-part stitching, no fallback synthesis. Same Web Audio
       playback + lip-sync analyser + Video.MP4 / Audio.MP3 take pipeline
       as normal replies, pinned to native 1.0 speed/pitch. Locked voice,
       API key bar, and pitch defaults are left untouched. */
    var wUrl = ((window.PARROT_MODE_BASE||"")+"src/assets/audio/parrot_mode.mp3");
    try { if (typeof WELCOME_AUDIO_URL === "string" && WELCOME_AUDIO_URL) wUrl = WELCOME_AUDIO_URL; else if (typeof window !== "undefined" && typeof window.WELCOME_AUDIO_URL === "string" && window.WELCOME_AUDIO_URL) wUrl = window.WELCOME_AUDIO_URL; } catch (eWU3) {}
    var wBlob = null;
    try {
      var wResp = await fetch(wUrl, { cache: "force-cache" });
      if (wResp && wResp.ok) wBlob = await wResp.blob();
    } catch (eWF) { wBlob = null; }
    if (!wBlob || !wBlob.size) throw new Error("welcome audio missing");
    var wObjUrl = null;
    try { wObjUrl = URL.createObjectURL(wBlob); } catch (eWO) { wObjUrl = null; }
    if (!wObjUrl) throw new Error("welcome audio missing");
    var takes = addReplyTakes(entry, chatFileBase("greeting"));
    try { takes.setAudio(wBlob); } catch (eWA) {}
    var res = null;
    try {
      res = await playChatUrl(wObjUrl, { native: true });
    } finally {
      try { URL.revokeObjectURL(wObjUrl); } catch (eWU4) {}
      try { if (typeof applyPitchToAudio === "function") applyPitchToAudio(chatEl); } catch (eWR) {}
    }
    try { takes.ready(res && res.blob, res && res.ext, (res && res.takeError) || null); } catch (eWR2) {}
    if (!res || (!res.ok && !res.blob)) { status("Couldn't play welcome — tap again to retry."); }
    else status("");
  } catch (e) { status("Hello failed: " + ((e && e.message) || e)); }
  hiBtn.disabled = false;
});
loadDefault().then(function () { status("Tap 👋 Say hi, then ask anything."); });

