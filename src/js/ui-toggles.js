(function () {
  var head = document.getElementById("voiceHead");
  var body = document.getElementById("voiceBody");
  var chev = document.getElementById("voiceChev");
  if (head && body) head.addEventListener("click", function () {
    try { if (window.ParrotVoices) { window.ParrotVoices.toggle(); return; } } catch (eP) {}
    body.hidden = !body.hidden;
    head.setAttribute("aria-expanded", body.hidden ? "false" : "true");
    if (chev) chev.textContent = body.hidden ? "▸" : "▾";
  });
  var modal = document.getElementById("helpModal");
  var openBtn = document.getElementById("helpBtn");
  var closeBtn = document.getElementById("helpX");
  function openHelp() { if (modal) modal.hidden = false; }
  function closeHelp() { if (modal) modal.hidden = true; }
  if (openBtn) openBtn.addEventListener("click", openHelp);
  if (closeBtn) closeBtn.addEventListener("click", closeHelp);
  if (modal) modal.addEventListener("click", function (e) { if (e.target === modal) closeHelp(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeHelp(); });
  window.ParrotHelp = { open: openHelp, close: closeHelp };
})();
