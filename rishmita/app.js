/* Search, one-question booking form (typed or by voice), breathing circle, journal prompts. Stores and sends nothing: the visitor sends the WhatsApp message. */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var WA = '919930322759';
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }

  // menu
  var mb = $('.menu-b'), nav = $('#nav');
  mb.onclick = function () { var o = nav.classList.toggle('open'); mb.setAttribute('aria-expanded', o); };

  // search
  var dlg = $('#search'), q = $('#q'), out = $('#hits'), index;
  function show() {
    var words = q.value.toLowerCase().split(/\s+/).filter(Boolean); out.textContent = '';
    if (!index) return;
    var r = index.map(function (p) { var t = p.t.toLowerCase(), k = (p.k + ' ' + p.d).toLowerCase(), s = 0;
      for (var w of words) { if (t.includes(w)) s += 3; else if (k.includes(w)) s += 1; else return null; } return { p: p, s: s }; })
      .filter(Boolean).sort(function (a, b) { return b.s - a.s; }).slice(0, 8);
    r.forEach(function (x) { var a = el('a'); a.href = /^https/.test(x.p.u) ? x.p.u : '/rishmita/' + x.p.u; a.append(el('b', null, x.p.t), el('span', null, x.p.d)); out.append(a); });
    if (!r.length) out.append(el('p', null, 'Nothing matched. Please try one word, such as sleep, anxiety or parenting.'));
  }
  $$('[data-search]').forEach(function (b) { b.onclick = function () { dlg.showModal(); q.focus();
    if (index) show(); else fetch('/rishmita/search.json').then(function (r) { return r.json(); }).then(function (j) { index = j; show(); }).catch(function () { out.textContent = 'Search could not load. Please try again.'; }); }; });
  q.oninput = show;
  dlg.onclick = function (e) { if (e.target === dlg) dlg.close(); };

  // booking form
  if ($('#book-form')) booking();
  function booking() {
  var f = $('#book-form'), steps = $$('.step', f), at = 0, done = $('#ready'), send = $('#wa-send'), err = $('#f-err');
  function val(n) { return f.elements[n].value.trim(); }
  function bad(n) {
    var v = val(n);
    if (n === 'name' && v.length < 2) return 'Please add your name.';
    if (n === 'mobile' && v.replace(/\D/g, '').length < 10) return 'Please add a full number, with the country code if you are outside India.';
    if ((n === 'service' || n === 'place') && !v) return 'Please choose one.';
    if (n === 'when' && !v) return 'Please say which day and time suits you, or write any time.';
    return '';
  }
  function go(i, focus) {
    at = i; steps.forEach(function (s, k) { s.hidden = k !== i; }); done.hidden = true; $('.acts', f).hidden = false; err.textContent = '';
    $('#f-count').textContent = 'Question ' + (i + 1) + ' of ' + steps.length; $('#f-bar').style.width = (i + 1) / steps.length * 100 + '%';
    $('#f-back').hidden = i === 0; $('#f-next').textContent = i === steps.length - 1 ? 'Finish' : 'Next';
    if (focus) $('input,select', steps[i]).focus();
  }
  function ready() {
    var t = 'Hello Rishmita, I would like to ask for an appointment.\n\nName: ' + val('name') + '\nMobile: ' + val('mobile') + '\nSession: ' + val('service') + '\nWhere: ' + val('place') + '\nBest time: ' + val('when');
    steps.forEach(function (s) { s.hidden = true; }); $('.acts', f).hidden = true; done.hidden = false; err.textContent = '';
    $('#f-count').textContent = 'Ready to send'; $('#f-bar').style.width = '100%';
    $('#sum').textContent = t; send.href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(t);
  }
  function next() { var n = $('input,select', steps[at]).name, b = bad(n); if (b) { err.textContent = b; $('input,select', steps[at]).focus(); return; } if (at < steps.length - 1) go(at + 1, true); else { ready(); send.focus(); } }
  f.onsubmit = function (e) { e.preventDefault(); next(); };
  $('#f-back').onclick = function () { go(at - 1, true); };
  $('#f-edit').onclick = function () { go(0, true); };
  $$('[data-service]').forEach(function (a) { a.addEventListener('click', function () { f.elements.service.value = a.dataset.service; }); });
  go(0);
  function problems() { return ['name', 'mobile', 'service', 'place', 'when'].filter(bad); }
  window.azvForm = {
    fill: function (a) {
      ['name', 'mobile', 'service', 'place', 'when'].forEach(function (k) { if (a[k]) f.elements[k].value = a[k]; });
      var p = problems(); if (p.length) go(['name', 'mobile', 'service', 'place', 'when'].indexOf(p[0])); else ready();
      return p;
    },
    send: function () { ready(); $('#book').scrollIntoView(); return { name: val('name') }; }
  };
  }
  $$('[data-talk]').forEach(function (b) { b.onclick = function () { var fab = $('.azv-fab'); if (fab && fab.getAttribute('aria-expanded') !== 'true') fab.click(); }; });

  // breathing circle: 4 in, 6 out, two minutes
  var br = $('#breathe');
  if (br) { var bb = $('button', br), bt = $('#b-text'), tm, n;
    var end = function (m) { clearInterval(tm); tm = 0; br.className = ''; bt.textContent = m; bb.textContent = 'Start two minutes'; };
    bb.onclick = function () { if (tm) return end('Stopped. Well done for pausing.'); n = 0; bb.textContent = 'Stop';
      var tick = function () { var s = n % 10; if (n >= 120) return end('Two minutes done. Notice how you feel.'); if (s === 0) { br.className = 'in'; bt.textContent = 'Breathe in'; } if (s === 4) { br.className = 'out'; bt.textContent = 'Breathe out slowly'; } n++; };
      tick(); tm = setInterval(tick, 1000); };
  }
  // journal prompts
  var jp = $('#prompt');
  if (jp) { var L = ['What did I need today that I did not ask for?', 'Which feeling keeps coming back this week?', 'What would I say to myself at age ten?', 'What am I carrying that is not mine?', 'When did I last feel safe, and who was there?', 'What am I ready to stop explaining?', 'What does rest look like for me, honestly?', 'Which small thing went right today?', 'What do I keep saying yes to, and why?', 'If my body could speak tonight, what would it say?'], i = 0;
    $('#p-next').onclick = function () { i = (i + 1) % L.length; jp.textContent = L[i]; }; }
  // blog filter
  var bf = $('#topics');
  if (bf) bf.onchange = function () { $$('.post').forEach(function (p) { p.hidden = bf.value && p.dataset.topic !== bf.value; }); };
  // interview loads YouTube only when asked
  var pl = $('#play'); if (pl) pl.onclick = function () { var v = el('iframe'); v.src = 'https://www.youtube-nocookie.com/embed/KbDfjHb8694?autoplay=1'; v.title = 'The Truth About Indian Parenting, with Rishmita Naidu Kakal'; v.allow = 'autoplay; encrypted-media; picture-in-picture'; v.allowFullscreen = true; v.referrerPolicy = 'strict-origin-when-cross-origin'; pl.replaceWith(v); };
})();
