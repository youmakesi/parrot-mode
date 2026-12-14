/* GitHub Pages only: Perchance AI plugins don't exist here, so default to Parrot mode,
   warn in the chat log, and offer a link to the Perchance version when an action would need AI.
   Does nothing on perchance.org (or anywhere else), so Perchance behavior is unchanged. */
(function () {
  "use strict";
  if (location.hostname !== "youmakesi.github.io") return;
  if (location.pathname.indexOf("/parrot-mode") !== 0) return;
  if (window.PARROT_MODE_BASE) return; /* loaded from Perchance, base is set */

  var PERCHANCE_URL = "https://perchance.org/parrot-mode";
  var WARNING = "⚠️ AI chat isn't active on the GitHub version. Parrot mode is on, so I'll repeat what you type. For free AI chat and images, open Parrot Mode on Perchance.";
  var POPUP = "Free AI chat and image generation live on the Perchance version of Parrot Mode.";

  function $(id) { return document.getElementById(id); }

  /* 1. Parrot mode on by default */
  var modeParrot = $("modeParrot"), modeChat = $("modeChat");
  if (modeParrot && !modeParrot.checked) {
    modeParrot.checked = true;
    if (modeChat) modeChat.checked = false;
    try { modeParrot.dispatchEvent(new Event("change", { bubbles: true })); } catch (e) {}
  }

  /* 2. warning bubble in the chat log, same markup as addMsg("bot", ...) */
  var log = $("chatLog");
  if (log && !$("ghChatWarn")) {
    var d = document.createElement("div");
    d.className = "msg msg-bot"; d.id = "ghChatWarn";
    var who = document.createElement("div"); who.className = "who"; who.textContent = "🦜 Parrot";
    var body = document.createElement("div"); body.className = "txt"; body.textContent = WARNING;
    d.appendChild(who); d.appendChild(body);
    log.appendChild(d);
  }

  /* 3. popup */
  var css = document.createElement("style");
  css.id = "ghNudgeCss";
  css.textContent =
    "#ghNudge{position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;background:rgba(2,6,23,.7);padding:16px;box-sizing:border-box}" +
    "#ghNudge[hidden]{display:none!important}" +
    "#ghNudgeBox{width:100%;max-width:360px;background:#1e293b;border:1px solid #334155;border-radius:16px;padding:16px;text-align:center;box-sizing:border-box;box-shadow:0 10px 30px rgba(0,0,0,.5)}" +
    "#ghNudgeBox p{font-size:13px;line-height:1.5;color:#cbd5e1;margin:0 0 14px}" +
    "#ghNudgeRow{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}" +
    "#ghNudge a.ghGo{display:inline-flex;align-items:center;min-height:46px;padding:10px 16px;border-radius:999px;font-size:13px;font-weight:700;background:#38bdf8;color:#0f172a;border:1px solid #38bdf8;text-decoration:none}" +
    "#ghNudgeX{position:absolute;top:8px;right:8px;min-height:32px;width:32px;padding:0;font-size:14px}" +
    "#ghNudgeBox{position:relative;padding-top:22px}";
  document.head.appendChild(css);

  var pop = document.createElement("div");
  pop.id = "ghNudge"; pop.hidden = true;
  pop.innerHTML =
    '<div id="ghNudgeBox" role="dialog" aria-modal="true" aria-labelledby="ghNudgeText">' +
    '<button id="ghNudgeX" type="button" title="Close" aria-label="Close">✕</button>' +
    '<p id="ghNudgeText">' + POPUP + '</p>' +
    '<div id="ghNudgeRow"><a class="ghGo" id="ghNudgeGo" href="' + PERCHANCE_URL + '" target="_blank" rel="noopener noreferrer">Open on Perchance</a>' +
    '<button id="ghNudgeClose" type="button">Close</button></div></div>';
  document.body.appendChild(pop);

  var lastFocus = null;
  function open() {
    lastFocus = document.activeElement;
    pop.hidden = false;
    try { $("ghNudgeGo").focus(); } catch (e) {}
  }
  function close() {
    if (pop.hidden) return;
    pop.hidden = true;
    try { if (lastFocus && lastFocus.focus) lastFocus.focus(); } catch (e) {}
  }
  $("ghNudgeX").addEventListener("click", close);
  $("ghNudgeClose").addEventListener("click", close);
  $("ghNudgeGo").addEventListener("click", function () { setTimeout(close, 0); });
  pop.addEventListener("click", function (e) { if (e.target === pop) close(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); }, true);
  window.ParrotGithubNudge = { open: open, close: close };

  function stop(e) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }

  /* Send in Chat mode would need generateText. Parrot mode speaks the typed text with no AI, so let it run. */
  function chatNeedsAi() {
    var mp = $("modeParrot");
    if (mp && mp.checked) return false;
    var inp = $("chatInput");
    return !!(inp && (inp.value || "").trim());
  }
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("#sendBtn,#makeBtn") : null;
    if (!t) return;
    if (t.id === "makeBtn" || chatNeedsAi()) { stop(e); open(); }
  }, true);
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" || e.shiftKey) return;
    if (e.target !== $("chatInput")) return;
    if (chatNeedsAi()) { stop(e); open(); }
  }, true);
})();
