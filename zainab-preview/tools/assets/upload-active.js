/* upload-active.js — makes every upload box on the site actually clickable.

   Chrome only opens a file chooser for a NATIVE user activation. A plain
   <div class="drop"> has no activation behaviour at all, so the box looks
   clickable and does nothing; and a scripted inp.click() is unreliable.
   This wraps each upload tile in a real <label for>, turns picker buttons
   into labels, and lifts the input out of display:none (which Safari
   ignores) into a clipped .vh box.

   Safe to include anywhere: it only ever touches upload affordances, never
   moves an input that already sits inside a <label>, is idempotent, and
   re-runs for UI that is rendered later by JavaScript. */
(function () {
  "use strict";
  var TRIGGER = /\b(upload|browse|choose|select|attach|drop|import|pick)\b/i;
  var NEVER = /\b(download|export|save|send|email|print|delete|remove)\b/i;
  var DONE = "data-upload-active";

  function unhide(inp) {
    if (inp.getAttribute(DONE + "-in")) return;
    inp.setAttribute(DONE + "-in", "1");
    inp.removeAttribute("hidden");
    var s = inp.style, css = {
      position: "absolute", display: "block", width: "1px", height: "1px", opacity: "0",
      padding: "0", margin: "-1px", overflow: "hidden", clip: "rect(0 0 0 0)",
      "clip-path": "inset(50%)", border: "0", "white-space": "nowrap"
    };
    for (var k in css) s.setProperty(k, css[k], "important");
  }

  /* the file input this element should open: the nearest one sharing an ancestor */
  function inputFor(el, inputs) {
    if (inputs.length === 1) return inputs[0];
    for (var n = el; n && n !== document.body; n = n.parentNode) {
      for (var i = 0; i < inputs.length; i++) if (n.contains(inputs[i])) return inputs[i];
    }
    return inputs[0];
  }

  function wrapTile(el, inp) {
    var lab = document.createElement("label");
    lab.setAttribute("for", inp.id);
    lab.setAttribute(DONE, "1");
    lab.style.display = "block";
    lab.style.cursor = "pointer";
    el.parentNode.insertBefore(lab, el);
    lab.appendChild(el);
    guardDoubleFire(lab, inp);
  }

  /* The tile may already call inp.click(). With a real label that becomes a
     SECOND chooser request inside one gesture, which Chrome refuses outright.
     Suppress the scripted call only for the tick in which the label fired —
     any other button that scripts inp.click() keeps working normally. */
  function guardDoubleFire(lab, inp) {
    if (!inp.__uaGuard) {
      inp.__uaGuard = 1;
      var orig = inp.click.bind(inp);
      inp.click = function () { if (inp.__uaSkip) return; return orig(); };
    }
    lab.addEventListener("click", function () {
      inp.__uaSkip = 1;
      setTimeout(function () { inp.__uaSkip = 0; }, 0);
    }, true);
  }

  /* a <button> cannot live inside a label — native activation skips interactive
     descendants — so the button itself becomes the label, keeping its classes */
  function buttonToLabel(btn, inp) {
    var lab = document.createElement("label");
    lab.setAttribute("for", inp.id);
    lab.setAttribute(DONE, "1");
    for (var i = 0; i < btn.attributes.length; i++) {
      var a = btn.attributes[i];
      if (a.name !== "type" && a.name !== "disabled" && a.name !== "onclick") lab.setAttribute(a.name, a.value);
    }
    lab.innerHTML = btn.innerHTML;
    var d = getComputedStyle(btn).display;
    lab.style.display = d === "inline" ? "inline-block" : d;
    lab.style.cursor = "pointer";
    btn.parentNode.replaceChild(lab, btn);
    guardDoubleFire(lab, inp);
  }

  function apply() {
    var inputs = [].slice.call(document.querySelectorAll('input[type="file"]'));
    if (!inputs.length) return;
    inputs.forEach(function (inp, i) {
      if (!inp.id) inp.id = "uplfile" + i + "_" + (Date.now() % 100000);
      unhide(inp);
    });

    /* 1 · drop zones / upload tiles that are not labels */
    var tiles = document.querySelectorAll(
      '[class*="drop"],[class*="Drop"],[id*="drop"],[class*="upload"],[class*="Upload"],[id*="upload"]');
    [].slice.call(tiles).forEach(function (el) {
      if (el.tagName === "LABEL" || el.tagName === "INPUT" || el.tagName === "BUTTON") return;
      if (el.getAttribute(DONE)) return;
      if (el.closest("label")) return;                       /* already native */
      var hasInput = el.querySelector('input[type="file"]');
      if (!hasInput && !TRIGGER.test(el.textContent || "")) return;
      if (!el.parentNode) return;
      el.setAttribute(DONE, "1");
      var inp = hasInput || inputFor(el, inputs);
      /* A <button> inside the tile would swallow the click — native label
         activation deliberately skips interactive descendants. The button only
         ever opened the picker, so it becomes a plain span that looks identical
         and lets the click through to the label. */
      [].slice.call(el.querySelectorAll("button")).forEach(function (b) {
        var t = (b.textContent || "").trim();
        if (!TRIGGER.test(t) || NEVER.test(t) || t.length > 44) return;
        var sp = document.createElement("span");
        for (var i = 0; i < b.attributes.length; i++) {
          var a = b.attributes[i];
          if (a.name !== "type" && a.name !== "onclick" && a.name !== "disabled") sp.setAttribute(a.name, a.value);
        }
        sp.innerHTML = b.innerHTML;
        sp.style.display = getComputedStyle(b).display;
        sp.style.cursor = "pointer";
        sp.setAttribute("aria-hidden", "true");
        b.parentNode.replaceChild(sp, b);
      });
      if (el.contains(inp) && !inp.closest("label")) {
        /* lift the input out so its own click cannot bubble back into the tile.
           Never do this when a <label> already wraps it — that would break it. */
        inp.parentNode.removeChild(inp);
        el.parentNode.insertBefore(inp, el);
      }
      wrapTile(el, inp);
    });

    /* 2 · buttons whose only job is to open the picker */
    [].slice.call(document.querySelectorAll("button,a.btn,div.btn,span.btn")).forEach(function (btn) {
      if (btn.getAttribute(DONE) || btn.closest("label")) return;
      var t = (btn.textContent || "").trim();
      var oc = btn.getAttribute("onclick") || "";
      if (!t || t.length > 44) return;
      if (NEVER.test(t)) return;
      if (!TRIGGER.test(t) && !/\.click\(\)/.test(oc)) return;
      if (!btn.parentNode) return;
      buttonToLabel(btn, inputFor(btn, inputs));
    });
  }

  function boot() {
    apply();
    /* several tools render their upload UI from JavaScript after load */
    var obs = new MutationObserver(function () {
      clearTimeout(obs._t);
      obs._t = setTimeout(apply, 60);
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(apply, 400);
    setTimeout(apply, 1500);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
