/* Parrot Mode boot: host gate, then styles, markup partials and scripts in the original order.
   Used by both the GitHub Pages index.html and the one-line Perchance loader. */
(function () {
  "use strict";
  var VERSION = "20261214g";
  var PAGES_HOST = "youmakesi.github.io";
  var PAGES_PREFIX = "/parrot-mode/";
  var PAGES_URL = "https://youmakesi.github.io/parrot-mode/";
  var SLUG = "parrot-mode";
  var PERCHANCE_HOST = /^([a-z0-9-]+\.)?perchance\.org$/;
  var STYLES = [
    "src/css/base.css",
    "src/css/components.css",
    "src/css/overlays.css",
    "src/css/footer.css"
  ];
  /* markup partials, concatenated in order = the original HTML panel markup */
  var PARTIALS = [
    "src/partials/app.html",
    "src/partials/help.html",
    "src/partials/footer.html"
  ];
  /* classic scripts sharing window globals; load order matters: safety-filter, gv, gm, gc-voices, gc, ui-toggles */
  var SCRIPTS = [
    "src/js/safety-filter.js",
    "src/js/gv.js",
    "src/js/gm.js",
    "src/js/gc-voices.js",
    "src/js/gc.js",
    "src/js/ui-toggles.js",
    "src/js/github-mode.js",
    "src/js/tg-float.js"
  ];

  function hostOf(x) { try { return new URL(x).hostname; } catch (e) { return ""; } }

  /* Host gate. Allowed: (1) the Pages site, youmakesi.github.io under /parrot-mode/;
     (2) the official Perchance generator "parrot-mode" (iframe at https://<publicId>.perchance.org/parrot-mode).
     Anything else fails closed. */
  function checkHost() {
    var h = location.hostname, p = location.pathname;
    var info = { host: h, path: p, referrerHost: "", generatorName: "" };
    try { info.referrerHost = document.referrer ? hostOf(document.referrer) : ""; } catch (e) {}
    try { if (typeof generatorName !== "undefined") info.generatorName = String(generatorName); } catch (e3) {}
    var ok = false, where = "";
    if (h === PAGES_HOST) {
      ok = (p === PAGES_PREFIX.slice(0, -1) || p.indexOf(PAGES_PREFIX) === 0);
      where = "pages";
    } else if (PERCHANCE_HOST.test(h)) {
      var slug = p.replace(/^\/+/, "").split("/")[0];
      ok = (slug === SLUG);
      if (ok && info.generatorName && info.generatorName !== SLUG) ok = false;
      if (ok && info.referrerHost && !PERCHANCE_HOST.test(info.referrerHost)) ok = false;
      if (ok && location.ancestorOrigins && location.ancestorOrigins.length) {
        var top = location.ancestorOrigins.item ? location.ancestorOrigins.item(location.ancestorOrigins.length - 1) : "";
        if (top && !PERCHANCE_HOST.test(hostOf(top))) ok = false;
      }
      where = "perchance";
    }
    return { ok: ok, where: where, info: info };
  }

  var gate = checkHost();
  if (!gate.ok) {
    try { console.info("Parrot Mode: host not allowed", gate.info); } catch (e) {}
    try {
      var m = document.createElement("p");
      m.textContent = "This page is not available here.";
      m.style.cssText = "font:13px sans-serif;color:#888;text-align:center;margin:40px 16px";
      (document.body || document.documentElement).appendChild(m);
    } catch (e2) {}
    return;
  }

  var BASE = (gate.where === "pages") ? "" : PAGES_URL;
  window.PARROT_MODE_BASE = BASE;
  window.PARROT_MODE_VERSION = VERSION;
  function u(p) { return BASE + p + "?v=" + VERSION; }

  if (!document.querySelector('meta[name="viewport"]')) {
    var vm = document.createElement("meta");
    vm.name = "viewport"; vm.content = "width=device-width, initial-scale=1";
    document.head.appendChild(vm);
  }

  function getText(p) {
    return fetch(u(p)).then(function (r) { if (!r.ok) throw new Error(p + " " + r.status); return r.text(); });
  }
  /* rewrite only relative src/ paths; external URLs stay unchanged */
  function rebase(html) {
    return BASE ? html.replace(/(\s(?:src|href)=")src\//g, "$1" + BASE + "src/") : html;
  }
  /* Media from Pages is cross-origin inside the Perchance iframe; request it with CORS so the
     Web Audio / MediaRecorder graph is not silenced. Pages sends Access-Control-Allow-Origin: *. */
  function corsMedia(html) {
    return html.replace(/<(audio|video)\b(?![^>]*\scrossorigin[\s=>])/gi, '<$1 crossorigin="anonymous"');
  }
  function loadCss(p) {
    return new Promise(function (res) {
      var l = document.createElement("link");
      l.rel = "stylesheet"; l.href = u(p);
      l.onload = l.onerror = function () { res(); };
      document.head.appendChild(l);
    });
  }
  function loadJs(p) {
    return new Promise(function (res) {
      var s = document.createElement("script");
      s.src = u(p); s.async = false; s.charset = "utf-8";
      s.onload = function () { res(); };
      s.onerror = function () { try { console.error("Parrot Mode: failed to load " + p); } catch (e) {} res(); };
      document.body.appendChild(s);
    });
  }

  /* keep the page invisible until the last script ran so the unscripted UI never flashes;
     a timeout always reveals it */
  var hide = document.createElement("style");
  hide.id = "pmBootHide";
  hide.textContent = "body>*:not(script):not(link):not(style){opacity:0!important}";
  document.head.appendChild(hide);
  function reveal() { try { if (hide.parentNode) hide.parentNode.removeChild(hide); } catch (e) {} }
  var revealTimer = setTimeout(reveal, 20000);

  SCRIPTS.forEach(function (p) {
    try {
      var l = document.createElement("link");
      l.rel = "preload"; l.as = "script"; l.href = u(p);
      document.head.appendChild(l);
    } catch (e) {}
  });

  /* On Perchance the footer, the Telegram button and the GitHub badge live in the generator's own
     HTML panel, so the footer partial is not injected there. Its hidden #chatEl audio and #filePick
     input are functional (gm.js reads them while loading), so only those two are still injected.
     GitHub Pages keeps injecting the whole partial. */
  var ON_PERCHANCE = (gate.where === "perchance");
  var KEEP_IDS = { chatEl: 1, filePick: 1 };
  function functionalOnly(parts) {
    var foot = parts[parts.length - 1];
    var tpl = document.createElement("template");
    tpl.innerHTML = foot;
    var keep = Array.prototype.filter.call(tpl.content.children, function (el) { return KEEP_IDS[el.id]; });
    return parts.slice(0, -1).join("") + keep.map(function (el) { return el.outerHTML; }).join("\n") + "\n";
  }
  /* the panel markup is parsed after this script tag, so it sits above the injected app; move it
     below the app in its original order: rule, footer, <br>, Telegram button, GitHub badge */
  function placePanelFooter() {
    try {
      var body = document.body;
      var foot = document.getElementById("pmFooter");
      var rule = document.querySelector("hr.pmFooterRule");
      var tg = document.getElementById("tgFloatBtn");
      var gb = document.getElementById("ghBadge");
      var seq = [];
      if (rule && rule.parentNode === body) seq.push(rule);
      if (foot && foot.parentNode === body) {
        seq.push(foot);
        var n = foot.nextElementSibling;
        if (n && n.tagName === "BR") seq.push(n);
      }
      if (tg && tg.parentNode === body) seq.push(tg);
      if (gb && gb.parentNode === body) seq.push(gb);
      if (!seq.length) return;
      var tail = Array.prototype.slice.call(body.children, body.children.length - seq.length);
      if (seq.every(function (el, i) { return tail[i] === el; })) return;
      seq.forEach(function (el) { body.appendChild(el); });
    } catch (e) {}
  }

  var partsP = Promise.all(PARTIALS.map(getText));
  Promise.all(STYLES.map(loadCss)).then(function () { return partsP; }).then(function (parts) {
    var html = ON_PERCHANCE ? functionalOnly(parts) : parts.join("");
    document.body.insertAdjacentHTML("beforeend", rebase(corsMedia(html)));
    /* async=false scripts download in parallel but execute in list order */
    return Promise.all(SCRIPTS.map(loadJs));
  }).then(function () {
    if (!ON_PERCHANCE) return;
    placePanelFooter();
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", placePanelFooter);
    window.addEventListener("load", placePanelFooter);
  }).catch(function (e) { try { console.error("Parrot Mode boot failed", e); } catch (e2) {} }).then(function () {
    clearTimeout(revealTimer);
    try { requestAnimationFrame(function () { requestAnimationFrame(reveal); }); } catch (e) { reveal(); }
  });
})();
