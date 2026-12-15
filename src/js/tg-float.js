/* Floating Telegram button (#tgFloatBtn, in src/partials/footer.html).
   When Parrot Mode is embedded in an iframe (youmake.ai chat drawer, Wrapply WebView app),
   a target="_blank" link can load Telegram inside the embedded frame. So, only when embedded:
   open the link in a new tab/window, else send the top page there, else this frame.
   Standalone (not embedded): default link behavior is left alone. */
(function () {
  "use strict";

  function isEmbedded() {
    try { return window.self !== window.top; } catch (e) { return true; }
  }

  /* window.open with "noopener" in the features string returns null even on success,
     so open plainly and detach the opener by hand instead. */
  function openNewTab(url) {
    var w = null;
    try { w = window.open(url, "_blank"); } catch (e) { w = null; }
    if (!w) return false;
    try { w.opener = null; } catch (e2) {}
    return true;
  }

  function openTop(url) {
    try { window.top.location.href = url; return true; } catch (e) { return false; }
  }

  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest("#tgFloatBtn") : null;
    if (!a || !a.href) return;
    if (!isEmbedded()) return;
    e.preventDefault();
    var url = a.href;
    if (openNewTab(url)) return;
    if (openTop(url)) return;
    location.href = url;
  });
})();
