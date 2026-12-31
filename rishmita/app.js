/* AI assistant with page search, one-question booking form (typed or by voice), breathing circle, journal prompts. Stores and sends nothing: the visitor sends the WhatsApp message. */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var WA = atob('OTE5OTMwMzIyNzU5'); // shown only when the form is complete (hidden from view, not a secret)
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }

  // menu
  var mb = $('.menu-b'), nav = $('#nav');
  mb.onclick = function () { var o = nav.classList.toggle('open'); mb.setAttribute('aria-expanded', o); };

  // AI assistant bar. Typing searches the pages, Send asks /api/assistant. The chat lives only in this page: nothing is stored.
  var dlg = $('#ask'), q = $('#q'), out = $('#hits'), index = [], chat = [], busy = false, Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  function url(p) { return /^https/.test(p.u) ? p.u : '/rishmita/' + p.u; }
  function find(text, any) {
    var words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(function (w) { return w.length > 2; });
    return index.map(function (p) { var t = p.t.toLowerCase(), k = (p.k + ' ' + p.d).toLowerCase(), s = 0;
      for (var w of words) { if (t.includes(w)) s += 3; else if (k.includes(w)) s += 1; else if (!any) return { s: 0 }; } return { p: p, s: s }; })
      .filter(function (x) { return x.s; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 8).map(function (x) { return x.p; });
  }
  function choice(t, f) { var b = el('button', 'ch', t); b.type = 'button'; b.onclick = f; return b; }
  // [Title](/rishmita/...) and the help numbers become links; everything else stays plain text
  function bubble(m) {
    var p = el('p', m.role), re = /\[([^\]]+)\]\((\/rishmita\/[^)\s]*|https:\/\/psychologistrishmita\.com\/[^)\s]*)\)|\b(112|14416)\b/g, i = 0, x, t = m.text.replace(/\b1 1 2\b/g, '112').replace(/\b1 4 4 1 6\b/g, '14416'); p.dir = 'auto';
    while ((x = re.exec(t))) { var a = el('a', null, x[1] || x[3]); a.href = x[2] || 'tel:' + x[3]; p.append(t.slice(i, x.index), a); i = re.lastIndex; }
    p.append(t.slice(i)); return p;
  }
  function draw(extra) {
    out.replaceChildren.apply(out, chat.map(bubble)); if (busy) out.append(el('p', null, 'Thinking…')); if (extra) out.append(extra);
    if (!busy) out.append(choice('Start again', function () { chat = []; show(); q.focus(); })); out.scrollTop = out.scrollHeight;
  }
  function show() {
    var v = q.value.trim(); if (busy) return;
    if (!v && chat.length) return draw();
    if (!v) return out.replaceChildren.apply(out, [el('p', null, 'Hello. How may I help you today?')].concat(['Ask for an appointment', 'Help me choose a service', 'Find something to read about anxiety', 'How do group sessions work?'].map(function (t) { return choice(t, function () { ask(t); }); })));
    out.replaceChildren(choice('Ask the assistant: “' + v + '”', function () { ask(v); }));
    find(v).forEach(function (p) { var a = el('a'); a.href = url(p); a.append(el('b', null, p.t), el('span', null, p.d)); out.append(a); });
    out.scrollTop = 0;
  }
  function ask(text) {
    text = text.trim(); if (!text || busy) return;
    var pages = find(text, true).concat(index.filter(function (p) { return /^(services|groups|blog)\/$/.test(p.u); })).slice(0, 8).map(function (p) { return { u: url(p), t: p.t, d: p.d }; });
    q.value = ''; chat.push({ role: 'user', text: text }); busy = true; draw();
    fetch('https://azizsaif-voice-api.vercel.app/api/assistant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: chat.slice(-16), pages: pages }) }).then(function (r) {
      if (r.status === 429) return { text: 'The assistant has reached its limit for today. Please use the appointment form on this page.' };
      if (!r.ok) throw 0; return r.json();
    }).then(function (j) {
      busy = false; var go;
      if (j.action) { var miss = window.azvForm.fill(j.action);
        if (miss.length) j.text = 'Please check the form: ' + miss.join(' ');
        else { j.text = 'Your form is filled in. Please check it, then tap the green button. Nothing has been sent yet.'; go = $('#wa-send').cloneNode(true); go.removeAttribute('id'); }
        if (!go) go = choice('Open the form', function () { dlg.close(); toForm(); }); else { var w = el('div'); w.append(el('p', 'sum', $('#sum').textContent), go, choice('Change something', function () { dlg.close(); $('#f-edit').click(); toForm(); })); go = w; } }
      chat.push({ role: 'ai', text: j.text || 'Sorry, would you kindly say that again?' }); draw(go);
    }).catch(function () { busy = false; chat.pop(); draw(el('p', null, 'I could not answer just now. Please press Send to try again.')); q.value = text; });
  }
  function openAsk() { if (dlg.open) return; dlg.showModal(); q.focus(); show();
    if (!index.length) fetch('/rishmita/search.json').then(function (r) { return r.json(); }).then(function (j) { index = j; show(); }).catch(function () {}); }
  $$('[data-ask]').forEach(function (b) { b.onclick = openAsk; });
  $$('[data-asklabel]').forEach(function (s) { s.textContent = 'Ask AI: type' + (Speech ? ' or speak' : ' here') + '…'; });
  $$('kbd').forEach(function (k) { k.textContent = (/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl ') + 'K'; });
  document.addEventListener('keydown', function (e) { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); openAsk(); } });
  q.oninput = show;
  $('form', dlg).onsubmit = function (e) { e.preventDefault(); ask(q.value); };
  $('.x', dlg).onclick = function () { dlg.close(); };
  dlg.onclick = function (e) { if (e.target === dlg) dlg.close(); };
  var mic = $('.mic', dlg), rec;
  if (Speech) { mic.hidden = false;
    mic.onclick = function () { if (rec) return rec.stop(); var heard = ''; rec = new Speech(); rec.lang = navigator.language || 'en-IN'; rec.interimResults = true;
      rec.onresult = function (e) { heard = [].map.call(e.results, function (r) { return r[0].transcript; }).join(''); q.value = heard; };
      rec.onerror = function (e) { if (e.error !== 'aborted' && e.error !== 'no-speech') out.prepend(el('p', null, 'The microphone is not available. Please type your question.')); };
      rec.onend = function () { rec = null; mic.setAttribute('aria-pressed', 'false'); if (dlg.open && heard) ask(heard); };
      mic.setAttribute('aria-pressed', 'true'); rec.start(); };
    dlg.addEventListener('close', function () { if (rec) rec.abort(); }); }
  // the floating bar steps aside when the footer bar or the form is on screen
  var bar = $('.bar-ask.float'), seen = new Set();
  new IntersectionObserver(function (es) { es.forEach(function (x) { seen[x.isIntersecting ? 'add' : 'delete'](x.target); }); bar.hidden = seen.size > 0; }).observe($('footer'));
  var io = new IntersectionObserver(function (es) { es.forEach(function (x) { seen[x.isIntersecting ? 'add' : 'delete'](x.target); }); bar.hidden = seen.size > 0; }); io.observe($('#book-form'));

  // booking form
  var f = $('#book-form'), steps = $$('.step', f), at = 0, done = $('#ready'), send = $('#wa-send'), float = $('.wa-f'), err = $('#f-err'), full = false, F = ['name', 'mobile', 'service', 'place', 'when'];
  // preferred times, India time: 10:00 to 19:30 every 30 minutes, today and the next 13 days, from two hours ahead
  // shortcut: her real diary is unknown, so every time is offered; read it from her calendar when she shares one
  var DAY = 864e5, IST = 198e5, d0 = Math.floor((Date.now() + IST) / DAY) * DAY, day = 0, local = new Date().getTimezoneOffset() !== -330;
  function iso(ms) { return new Date(ms).toISOString().slice(0, 16); } // ms is India wall time held as UTC
  function free(ms) { return ms - IST > Date.now() + 72e5; }
  function times(i) { var r = []; for (var m = 600; m <= 1170; m += 30) r.push(d0 + i * DAY + m * 6e4); return r; }
  function slot(v) { for (var i = 0; i < 14; i++) if (times(i).some(function (t) { return iso(t) === v && free(t); })) return i; return -1; }
  function f12(ms) { return new Date(ms).toLocaleTimeString('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }); }
  function part(ms, o) { return new Date(ms).toLocaleDateString('en-GB', Object.assign({ timeZone: 'UTC' }, o)); }
  function said(v) { if (v === 'Any time') return v; var t = Date.parse(v + 'Z'); return part(t, { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + f12(t) + ' India time'; }
  function set(v) { f.elements.when.value = v; err.textContent = ''; pickers(); }
  function pickers() {
    var v = f.elements.when.value, box = $('#slots'), at = document.activeElement && document.activeElement.dataset.v; box.textContent = '';
    $('#days').replaceChildren.apply($('#days'), Array.from({ length: 14 }, function (_, i) {
      var t = d0 + i * DAY, b = el('button'); b.type = 'button'; b.dataset.v = 'd' + i; b.disabled = !times(i).some(free); b.setAttribute('aria-pressed', i === day);
      b.append(el('small', null, i ? part(t, { weekday: 'short' }) : 'Today'), el('b', null, part(t, { day: 'numeric' })), el('small', null, part(t, { month: 'short' }))); b.onclick = function () { day = i; pickers(); }; return b; }));
    [['Morning', 0, 12], ['Afternoon', 12, 17], ['Evening', 17, 24]].forEach(function (g) {
      box.append(el('p', 'sg', g[0]));
      times(day).forEach(function (t) { var h = new Date(t).getUTCHours(); if (h < g[1] || h >= g[2]) return;
        var b = el('button', null, f12(t)); b.type = 'button'; b.dataset.v = iso(t); b.disabled = !free(t); b.setAttribute('aria-pressed', iso(t) === v);
        if (local) b.append(el('small', null, new Date(t - IST).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' yours')); b.onclick = function () { set(iso(t)); }; box.append(b); }); });
    $('#anytime').setAttribute('aria-pressed', v === 'Any time'); $('#picked').textContent = v ? 'You chose: ' + said(v) : '';
    if (at) { var k = $('[data-v="' + at + '"]', f); if (k) k.focus(); }
  }
  if (!times(0).some(free)) day = 1;
  $('#anytime').onclick = function () { set('Any time'); };
  function first(s) { return $('input:not([type=hidden]),select,button:not(:disabled)', s); }
  function val(n) { return f.elements[n].value.trim(); }
  function bad(n) {
    var v = val(n);
    if (n === 'name' && v.length < 2) return 'Please add your name.';
    if (n === 'mobile' && v.replace(/\D/g, '').length < 10) return 'Please add a full number, with the country code if you are outside India.';
    if ((n === 'service' || n === 'place') && !v) return 'Please choose one.';
    if (n === 'when' && v !== 'Any time' && slot(v) < 0) return 'Please choose a day and a time between 10:00 AM and 7:30 PM India time, or any time.';
    return '';
  }
  function go(i, focus) {
    full = false; at = i; steps.forEach(function (s, k) { s.hidden = k !== i; }); done.hidden = true; $('.acts', f).hidden = false; err.textContent = '';
    $('#f-count').textContent = 'Question ' + (i + 1) + ' of ' + steps.length; $('#f-bar').style.width = (i + 1) / steps.length * 100 + '%';
    $('#f-back').hidden = i === 0; $('#f-next').textContent = i === steps.length - 1 ? 'Finish' : 'Next';
    lock(); if (i === 4) pickers(); if (focus) first(steps[i]).focus();
  }
  function lock() { // before the form is complete every WhatsApp button leads to the form, and the number stays hidden
    [send, float].forEach(function (a) { a.href = '#book'; a.removeAttribute('target'); }); $('#num').textContent = ''; $('#wa-n').hidden = false;
    float.setAttribute('aria-label', 'WhatsApp Rishmita: answer five short questions first');
  }
  function ready() {
    full = true;
    var t = 'Hello Rishmita, I would like to ask for an appointment.\n\nName: ' + val('name') + '\nMobile: ' + val('mobile') + '\nSession: ' + val('service') + '\nWhere: ' + val('place') + '\nBest time: ' + said(val('when'));
    steps.forEach(function (s) { s.hidden = true; }); $('.acts', f).hidden = true; done.hidden = false; err.textContent = '';
    $('#f-count').textContent = 'Ready to send'; $('#f-bar').style.width = '100%';
    $('#sum').textContent = t; $('#num').textContent = '+' + WA.replace(/(..)(.{5})/, '$1 $2 '); $('#wa-n').hidden = true;
    [send, float].forEach(function (a) { a.href = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(t); a.target = '_blank'; a.rel = 'noopener'; }); float.setAttribute('aria-label', 'Open WhatsApp and send your message to Rishmita');
  }
  function next() { var b = bad(F[at]); if (b) { err.textContent = b; first(steps[at]).focus(); return; } if (at < steps.length - 1) go(at + 1, true); else { ready(); send.focus(); } }
  f.onsubmit = function (e) { e.preventDefault(); next(); };
  $('#f-back').onclick = function () { go(at - 1, true); };
  $('#f-edit').onclick = function () { go(0, true); };
  $$('[data-service]').forEach(function (a) { a.addEventListener('click', function () { f.elements.service.value = a.dataset.service; }); });
  go(0);
  function problems() { return F.filter(bad); }
  // a WhatsApp tap before the form is complete: open the first unanswered question and say why
  function toForm() { $('#book-form').scrollIntoView({ block: 'center' }); if (full) return send.focus({ preventScroll: true }); var p = problems()[0]; if (!p) return ready(); go(F.indexOf(p)); first(steps[at]).focus({ preventScroll: true }); }
  $$('[data-first]').concat(send, float).forEach(function (a) { a.addEventListener('click', function (e) { if (full && a.target) return; e.preventDefault(); toForm(); if (!full && (a.classList.contains('wa') || a === float)) err.textContent = 'Please answer this first. WhatsApp opens after the last question.'; }); });
  setInterval(function () { if (full && bad('when')) go(4); }, 6e4); // the chosen time has passed while the page stayed open
  window.azvForm = {
    fill: function (a) {
      F.forEach(function (k) { if (a[k]) f.elements[k].value = k === 'when' && /^any/i.test(a[k]) ? 'Any time' : a[k]; });
      var s = slot(val('when')); if (s >= 0) day = s; else if (val('when') !== 'Any time') f.elements.when.value = '';
      var p = problems(); if (p.length) go(F.indexOf(p[0])); else ready();
      return p.map(function (k) { return k + ': ' + bad(k); });
    },
    send: function () { ready(); $('#book').scrollIntoView(); return { name: val('name') }; }
  };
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
