// Safety list encoded below — do not decode or show.

var SFW_DISCLAIMER_TEXT = "SFW Disclaimer: Even though this generator is designed to be Safe For Work, there may be instances when AI misinterprets prompts and unintentionally provides content that may be inappropriate. Use at your own discretion.";
var SAFETY_CORRECTED_MSG = "⚠️ Auto-corrected unsafe terms to meet safety guidelines.";

var __BANNED_PAIRS = [
["bnVkZQ==","robed"],
["bmFrZWQ=","robed"],
["dW5jZW5zb3JlZA==","greenscreen"],
["bnNmdw==","vintage"],
["dG9wbGVzcw==","retro"],
["dW5kcmVzc2Vk","robed"],
["YmFyZQ==","robed"],
["ZXhwbGljaXQ=","documented"],
["YnJlYXN0cw==","tshirt"],
["YnJlYXN0","tshirt"],
["Ym9vYnM=","tshirt"],
["dGl0cw==","tshirt"],
["bmlwcGxlcw==","tshirt"],
["bmlwcGxl","tshirt"],
["YXJlb2xh","boxers"],
["Z2VuaXRhbHM=","boxers"],
["dmFnaW5h","boxers"],
["cHVzc3k=","boxers"],
["cGVuaXM=","boxers"],
["Y29jaw==","boxers"],
["ZGljaw==","boxers"],
["YXNz","donkey"],
["YnV0dA==","donkey"],
["YW5hbA==","donkey"],
["c2V4","relaxing"],
["ZnVja2luZw==","relaxing"],
["ZnVjaw==","relaxing"],
["bWFzdHVyYmF0aW5n","relaxing"],
["b3JhbA==","whistling"],
["Y3Vt","rain"]
];

var __bannedRules = [];
try {
for (var __bi = 0; __bi < __BANNED_PAIRS.length; __bi++) {
try {
var __u = String(atob(__BANNED_PAIRS[__bi][0])).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
var __s = String(__BANNED_PAIRS[__bi][1]).replace(/_/g, " ");
__bannedRules.push({ rx: new RegExp("\\b" + __u + "\\b", "gi"), safe: __s });
} catch (e) {}
}
} catch (e) {}
try { __BANNED_PAIRS = null; } catch (e2) {}

function sanitizePrompt(text, opts) {
var out = String(text == null ? "" : text);
var changed = false;
var attire = true;
try { if (opts && opts.attire === false) attire = false; } catch (e) {}
try {
for (var i = 0; i < __bannedRules.length; i++) {
try {
var before = out;
out = out.replace(__bannedRules[i].rx, __bannedRules[i].safe);
if (out !== before) changed = true;
} catch (e) {}
}
if (attire && !/\bfully clothed\b/i.test(out) && !/\bmodest\b/i.test(out)) {
out += ", fully clothed, modest professional attire";
}
} catch (e2) {}
return { text: out, changed: changed };
}

function initSfwTips() {
try {
var btns = document.querySelectorAll("[data-sfw-btn]");
for (var i = 0; i < btns.length; i++) {
(function (b) {
try {
if (b._sfwWired) return;
b._sfwWired = true;
b.addEventListener("click", function (e) {
try { if (e && e.stopPropagation) e.stopPropagation(); } catch (e2) {}
try {
var tip = document.getElementById(b.getAttribute("data-sfw-btn"));
if (!tip) return;
var show = !!tip.hidden;
var all = document.querySelectorAll("[data-sfw-tip]");
for (var k = 0; k < all.length; k++) { try { all[k].hidden = true; } catch (e3) {} }
tip.hidden = !show;
if (!tip.hidden) setTimeout(function () { try { tip.hidden = true; } catch (e4) {} }, 60000);
} catch (e5) {}
});
} catch (e) {}
})(btns[i]);
}
document.addEventListener("click", function () {
try {
var all = document.querySelectorAll("[data-sfw-tip]");
for (var k = 0; k < all.length; k++) { try { all[k].hidden = true; } catch (e) {} }
} catch (e2) {}
});
} catch (e) {}
}
try { initSfwTips(); } catch (e) {}

