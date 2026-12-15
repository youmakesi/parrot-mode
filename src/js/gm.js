/* Parrot Mode part 2: static stage, audio graph, FLUX prompt, video takes. */
function $id(id) { return document.getElementById(id); }
var stage = $id("stage"), ctx = stage.getContext("2d");
var statusEl = $id("status"), chatEl = $id("chatEl");
var picPrompt = $id("picPrompt"), picTok = $id("picTok"), picNote = $id("picNote");
var polishBtn = $id("polishBtn"), makeBtn = $id("makeBtn");
var uploadBtn = $id("uploadBtn"), resetBtn = $id("resetBtn"), filePick = $id("filePick");
function status(t) { if (statusEl) statusEl.textContent = t || ""; }
function picMsg(t) { if (picNote) picNote.textContent = t || ""; }
function drawCover(img) {
  try {
    var W = stage.width, H = stage.height;
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    var s = Math.max(W / iw, H / ih), dw = iw * s, dh = ih * s;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  } catch (e) {}
}
var activeImg = null;
function repaintStage() { try { if (activeImg) drawCover(activeImg); else drawDefaultCard(); } catch (e) {} }
function setActiveImage(src) {
  return new Promise(function (resolve) {
    var img = new Image();
    try { img.crossOrigin = "anonymous"; } catch (e) {}
    img.onload = function () { activeImg = img; drawCover(img); resolve(true); };
    img.onerror = function () { resolve(false); };
    img.src = src;
  });
}
function drawDefaultCard() {
  try {
    activeImg = null;
    var W = stage.width, H = stage.height;
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#1d1439"); g.addColorStop(1, "#0d0716");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#b7995c"; ctx.lineWidth = 10;
    ctx.strokeRect(36, 36, W - 72, H - 72);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffd166";
    ctx.font = "300px system-ui, sans-serif";
    ctx.fillText("\uD83E\uDD9C", W / 2, H / 2 - 90);
    ctx.font = "700 84px system-ui, sans-serif";
    ctx.fillText("PARROT MODE", W / 2, H / 2 + 150);
    ctx.fillStyle = "#c4b5fd";
    ctx.font = "400 40px system-ui, sans-serif";
    ctx.fillText("Upload a photo or Make an image", W / 2, H / 2 + 240);
  } catch (e) {}
}
function loadDefault() {
  status("Loading…");
  return setActiveImage(((window.PARROT_MODE_BASE||"")+"src/assets/images/parrot-mode.jpg")).then(function (ok) {
    if (ok) { status(""); return true; }
    try { drawDefaultCard(); } catch (e) {}
    status("");
    return true;
  });
}
uploadBtn.addEventListener("click", function () { filePick.click(); });
filePick.addEventListener("change", function () {
  var f = filePick.files && filePick.files[0];
  if (!f) return;
  setActiveImage(URL.createObjectURL(f)).then(function (ok) { status(ok ? "" : "Could not read that image."); });
  filePick.value = "";
});
resetBtn.addEventListener("click", function () { loadDefault(); });
var AC = null, mediaDest = null, chatAnalyser = null, chatSrc = null;
function getChatAnalyser() { try { return chatAnalyser; } catch (e) { return null; } }
function ensureGraph() {
  try {
    var Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return false;
    if (!AC) {
      AC = new Ctor();
      mediaDest = AC.createMediaStreamDestination();
      var src = AC.createMediaElementSource(chatEl);
      chatSrc = src;
      src.connect(mediaDest);
      src.connect(AC.destination);
      try {
        chatAnalyser = AC.createAnalyser();
        try { chatAnalyser.fftSize = 1024; } catch (eF) {}
        try { src.connect(chatAnalyser); } catch (eC) {}
      } catch (eA) { try { chatAnalyser = null; } catch (eN) {} }
    } else if (!chatAnalyser) {
      try {
        chatAnalyser = AC.createAnalyser();
        try { chatAnalyser.fftSize = 1024; } catch (eF2) {}
        try { if (chatSrc) chatSrc.connect(chatAnalyser); } catch (eC2) {}
      } catch (eA2) { try { chatAnalyser = null; } catch (eN2) {} }
    }
    if (AC.state === "suspended") AC.resume();
    return true;
  } catch (e) { return false; }
}
window.addEventListener("pointerdown", function unlock() { try { ensureGraph(); } catch (e) {} }, { once: true });
function approxTokens(s) {
  var n = 0;
  String(s || "").split(/\s+/).forEach(function (tok) {
    if (!tok) return;
    var digits = (tok.match(/[0-9]/g) || []).length, rest = tok.replace(/[0-9]/g, "");
    n += digits;
    if (rest) n += Math.max(1, Math.ceil(rest.length / 4));
  });
  return n;
}
function trimToTokens(s, max) {
  s = String(s || "");
  if (approxTokens(s) <= max) return { text: s, trimmed: false };
  var parts = s.split(/\s+/).filter(Boolean), out = [], n = 0, i;
  for (i = 0; i < parts.length; i++) {
    var t = parts[i], rest2 = t.replace(/[0-9]/g, "");
    var c = ((t.match(/[0-9]/g) || []).length) + (rest2 ? Math.max(1, Math.ceil(rest2.length / 4)) : 0);
    if (n + c > max) break;
    out.push(t); n += c;
  }
  return { text: out.join(" "), trimmed: true };
}
var PIC_TOKEN_TOTAL = 475;
var FLUX_APPENDIX = "35mm film footage, HDR quality, cinematic, HD, 8K, SSS, SSLT, URE, IMAX, 1:1, concise, cohesive, coherent, modern, 1990s 85mm film grade";
function fluxStrip(s) {
  s = String(s || "").trim().replace(/^["'`]+|["'`]+$/g, "").trim();
  if (s.toLowerCase().lastIndexOf(FLUX_APPENDIX.toLowerCase()) === s.length - FLUX_APPENDIX.length) s = s.slice(0, s.length - FLUX_APPENDIX.length).trim();
  return s.replace(/\s+/g, " ").trim();
}
function fluxSplitMain(s) {
  s = fluxStrip(s);
  var m = s.match(/^(.*?)\s*\([^()]*\)\s*$/);
  if (m && m[1].trim()) s = m[1].trim();
  return s.replace(/[\s.;,]+$/g, "").trim();
}
function fluxLocalRehash(main) {
  var pairs = [["beautiful", "lovely"], ["portrait", "likeness"], ["forest", "woodland"], ["sunlight", "daylight"], ["ultra detailed", "ultra elaborate"], ["morning light", "daybreak glow"], ["cinematic haze", "dramatic fog"]];
  var out = " " + String(main || "") + " ", i;
  for (i = 0; i < pairs.length; i++) out = out.split(pairs[i][0]).join(pairs[i][1]);
  return out.trim().slice(0, 220) || "warm light, soft detail";
}
function fluxBuild(main, rehash) {
  main = fluxSplitMain(main);
  rehash = fluxStrip(rehash).replace(/^\(|\)$/g, "").trim() || fluxLocalRehash(main);
  if (!main) return "";
  return main + " (" + rehash + ") " + FLUX_APPENDIX;
}
function syncPicTok() { try { picTok.textContent = approxTokens(picPrompt.value || "") + " / " + PIC_TOKEN_TOTAL + " tokens"; } catch (e) {} }
picPrompt.addEventListener("input", syncPicTok);
syncPicTok();
polishBtn.addEventListener("click", async function () {
  var raw = fluxSplitMain(picPrompt.value || "");
  try { if (typeof sanitizePrompt === "function") raw = sanitizePrompt(raw, { attire: false }).text; } catch (eSF3) {}
  if (!raw) { picMsg("Type a face idea above first."); return; }
  if (typeof root === "undefined" || !root.generateText) { picPrompt.value = fluxBuild(raw, fluxLocalRehash(raw)).slice(0, 2000); syncPicTok(); picMsg("Polished locally."); return; }
  polishBtn.disabled = true;
  var old = polishBtn.textContent;
  try {
    polishBtn.textContent = "…"; picMsg("Polishing…");
    var mRes = await root.generateText({ instruction: "Rewrite the user's idea as ONE clear front-facing portrait/scene description for a text-to-image model. Comma-separated visual details only, no quotation marks, no prefix, no parentheses, no trailing period. USER IDEA: " + raw.slice(0, 500) });
    var main = fluxSplitMain(String((mRes && mRes.generatedText !== undefined) ? mRes.generatedText : mRes).trim()) || raw;
    var rRes = await root.generateText({ instruction: "Rephrase this image description using DIFFERENT synonyms with the SAME meaning, same comma-separated style, same subjects and details, no new objects, no quotation marks, no parentheses, no trailing period. DESCRIPTION: " + main.slice(0, 800) });
    var reh = fluxStrip(String((rRes && rRes.generatedText !== undefined) ? rRes.generatedText : rRes).trim()) || fluxLocalRehash(main);
    var polished = fluxBuild(main, reh).slice(0, 2000);
    try { if (typeof sanitizePrompt === "function") { var __sfp = sanitizePrompt(polished); polished = __sfp.text; if (__sfp.changed) picMsg(SAFETY_CORRECTED_MSG); } } catch (eSF4) {}
    picPrompt.value = polished;
    syncPicTok(); if (!picNote || picNote.textContent !== SAFETY_CORRECTED_MSG) picMsg("");
  } catch (e) { picMsg("Polish failed — kept your text."); }
  polishBtn.disabled = false; polishBtn.textContent = old;
});
makeBtn.addEventListener("click", async function () {
  if (typeof root === "undefined" || !root.generateImage) { picMsg("Picture maker is not loaded."); return; }
  var pTxt = picPrompt.value || "front-facing portrait, soft light";
  try { if (typeof sanitizePrompt === "function") { var __sfm = sanitizePrompt(pTxt); pTxt = __sfm.text; if (__sfm.changed) { picPrompt.value = pTxt; syncPicTok(); picMsg(SAFETY_CORRECTED_MSG); } } } catch (eSF5) {}
  var fit = trimToTokens(pTxt, PIC_TOKEN_TOTAL);
  if (fit.trimmed) { picPrompt.value = fit.text; syncPicTok(); }
  makeBtn.disabled = true;
  var old = makeBtn.textContent, secs = 0;
  var iv = setInterval(function () { secs++; try { makeBtn.textContent = "⏳ " + secs + "s…"; } catch (e) {} }, 1000);
  try {
    makeBtn.textContent = "⏳ 0s…"; picMsg("Dreaming…");
    var r = await root.generateImage(fit.text || "front-facing portrait, soft light"), url = "";
    try {
      if (r && r.dataUrl) url = r.dataUrl;
      else if (typeof r === "string" && r.indexOf("data:") === 0) url = r;
      else if (r && r.canvas && r.canvas.toDataURL) url = r.canvas.toDataURL();
      else if (r && r.src) url = r.src;
    } catch (eU) {}
    if (!url) throw new Error("empty image");
    var ok = await setActiveImage(url);
    picMsg(ok ? "Portrait set. Chat keeps talking over this face." : "Made it, but could not display it.");
  } catch (e) { picMsg("Image failed: " + ((e && e.message) || e)); }
  try { clearInterval(iv); } catch (eC) {}
  makeBtn.disabled = false; makeBtn.textContent = old;
});
function pickMp4Mime() {
  try {
    var c = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4"];
    for (var i = 0; i < c.length; i++) { try { if (window.MediaRecorder && MediaRecorder.isTypeSupported(c[i])) return c[i]; } catch (e) {} }
  } catch (e2) {}
  return "";
}
function pickWebmMime() {
  try {
    var c = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    for (var i = 0; i < c.length; i++) { try { if (window.MediaRecorder && MediaRecorder.isTypeSupported(c[i])) return c[i]; } catch (e) {} }
  } catch (e2) {}
  return "";
}
function startChatTake() {
  try {
    if (!stage.captureStream) return { error: "this browser can't capture canvas video" };
    if (!mediaDest) return { error: "the audio hookup isn't ready — tap anywhere once, then retry" };
    var tracks = [];
    try { tracks = tracks.concat(stage.captureStream(30).getVideoTracks()); } catch (e) {}
    try { tracks = tracks.concat(mediaDest.stream.getAudioTracks()); } catch (e2) {}
    if (!tracks.length || !window.MediaRecorder) return { error: "no audio/video tracks" };
    var opts = { videoBitsPerSecond: 8000000, audioBitsPerSecond: 128000 };
    try { var mime = pickMp4Mime() || pickWebmMime(); if (mime) opts.mimeType = mime; } catch (e3) {}
    var rec = new MediaRecorder(new MediaStream(tracks), opts), chunks = [];
    var take = { rec: rec, chunks: chunks, _mime: "", _started: false };
    try { take._mime = rec.mimeType || ""; } catch (eM) {}
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    /* repaint the static image ~10x/sec while recording so captureStream(30)
       emits live video frames instead of an audio-only blob */
    take.frames = 0;
    take.repaintTimer = 0;
    /* deferred start: recording begins on the audio element's `playing`
       event (0ms pre-roll, zero leading silence) — see playChatUrl */
    take.start = function () {
      if (take._started) return true;
      take._started = true;
      try { take.rec.start(250); } catch (e) { return false; }
      try {
        take.repaintTimer = setInterval(function () {
          try { take.frames++; repaintStage(); } catch (e2) {}
        }, 100);
      } catch (e3) { take.repaintTimer = 0; }
      return true;
    };
    return take;
  } catch (e) { return { error: "the recorder wouldn't start" }; }
}
function playChatUrl(url, opts) {
  return new Promise(function (resolve) {
    var take = null, done = false, takeError = null;
    var forceNative = !!(opts && opts.native);
    var finish = function (ok) {
      if (done) return;
      done = true;
      try { if (take && take.repaintTimer) { clearInterval(take.repaintTimer); take.repaintTimer = 0; } } catch (e) {}
      var rec0 = (take && take.rec) || null;
      var go = function () {
        var blob = null, ext = "webm";
        try {
          if (take && take.chunks && take.chunks.length) {
            var type = (rec0 && rec0.mimeType) || take._mime || "";
            blob = new Blob(take.chunks, { type: type || "video/webm" });
            ext = /mp4/i.test(type) ? "mp4" : "webm";
          }
        } catch (eB) { blob = null; }
        try {
          window.lastTakeInfo = {
            frames: (take && take.frames) || 0,
            mime: (rec0 && rec0.mimeType) || (take && take._mime) || "",
            size: blob ? blob.size : 0, ext: ext, ok: !!ok
          };
        } catch (eI) {}
        resolve({ ok: !!ok, blob: blob, ext: ext, takeError: takeError });
      };
      if (!rec0 || rec0.state !== "recording") { go(); return; }
      try { try { rec0.requestData(); } catch (eR) {} } catch (e) {}
      try {
        var to0 = setTimeout(go, 2500);
        try { rec0.onstop = function () { try { clearTimeout(to0); } catch (eC) {} go(); }; } catch (eS) {}
        try { rec0.stop(); } catch (eX) { try { clearTimeout(to0); } catch (eC2) {} go(); }
      } catch (e) { go(); }
    };
    try {
      ensureGraph();
      take = startChatTake();
      if (take && take.error) { takeError = take.error; take = null; }
      try {
        if (forceNative) {
          try { chatEl.playbackRate = 1; } catch (eR0) {}
          try { chatEl.preservesPitch = true; } catch (eP0) {}
          try { chatEl.mozPreservesPitch = true; } catch (eM0) {}
          try { chatEl.webkitPreservesPitch = true; } catch (eW0) {}
        } else if (typeof applyPitchToAudio === "function") applyPitchToAudio(chatEl); else { chatEl.playbackRate = 1; chatEl.preservesPitch = true; }
      } catch (eR) {}
      chatEl.src = url;
      chatEl.load();
      /* zero leading silence: start the recorder on first `playing`, 0ms pre-roll */
      chatEl.onplaying = function () {
        try {
          if (take && !take._started) {
            var ok = false;
            try { ok = take.start(); } catch (eS) { ok = false; }
            if (!ok) { take = null; takeError = takeError || "the recorder wouldn't start"; }
          }
        } catch (e) {}
      };
      /* full 1.0s trailing buffer after the last word so muxers flush cleanly */
      chatEl.onended = function () {
        setTimeout(function () { finish(true); }, 1000);
      };
      chatEl.onerror = function () { finish(false); };
      setTimeout(function () {
        if (done) return;
        try {
          if (forceNative) {
            try { chatEl.playbackRate = 1; } catch (eR0b) {}
            try { chatEl.preservesPitch = true; } catch (eP0b) {}
            try { chatEl.mozPreservesPitch = true; } catch (eM0b) {}
            try { chatEl.webkitPreservesPitch = true; } catch (eW0b) {}
          } else if (typeof applyPitchToAudio === "function") applyPitchToAudio(chatEl);
        } catch (eR2) {}
        try {
          var p = chatEl.play();
          if (p && p.catch) p.catch(function () { finish(false); });
        } catch (eP) { finish(false); }
      }, 350);
      setTimeout(function () { finish(false); }, 120000);
    } catch (e) { finish(false); }
  });
}
