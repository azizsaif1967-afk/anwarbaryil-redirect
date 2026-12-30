/* CMA International — interaction layer.
   Scroll reveal, counters, active nav, dark-header swap, mobile nav, WhatsApp form. */
(function () {
  'use strict';
  /* every page loads app.js, so the WhatsApp lead form is loaded from here */
  var lead = document.createElement('script');
  lead.src = document.currentScript.src.replace(/app\.js.*$/, 'cma-lead.js');
  document.head.appendChild(lead);
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- scroll progress ---- */
  var prog = document.getElementById('prog');
  function onScroll() {
    var h = document.documentElement.scrollHeight - window.innerHeight;
    if (prog) prog.style.width = (h > 0 ? (window.scrollY / h) * 100 : 0) + '%';
    var fab = document.getElementById('fab');
    if (fab) fab.classList.toggle('show', window.scrollY > 700);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---- reveal on enter ---- */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.rv, .proc-step, .proc-line').forEach(function (el) { io.observe(el); });

  /* ---- animated counters ---- */
  function runCount(el) {
    var target = parseInt(el.getAttribute('data-count'), 10);
    var suffix = el.getAttribute('data-suffix') || '';
    if (reduce) { el.textContent = target + suffix; return; }
    var start = null, dur = 1500;
    function step(t) {
      if (start === null) start = t;
      var p = Math.min((t - start) / dur, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased) + (p === 1 ? suffix : '');
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  var cio = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { runCount(e.target); cio.unobserve(e.target); }
    });
  }, { threshold: 0.5 });
  document.querySelectorAll('[data-count]').forEach(function (el) { cio.observe(el); });

  /* ---- header: dark over dark sections, active nav link ---- */
  var hdr = document.getElementById('hdr');
  var links = Array.prototype.slice.call(document.querySelectorAll('.nav a'));
  var sections = links.map(function (a) {
    // nav links may be relative paths (../, contracts/) on the city and contract
    // pages — only same-page #anchors resolve to a section to observe
    var href = a.getAttribute('href') || '';
    if (href.charAt(0) !== '#' || href.length < 2) return null;
    try { return document.querySelector(href); } catch (e) { return null; }
  });

  var darkIo = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) hdr.classList.toggle('on-dark', e.target.dataset.dark === '1');
    });
  }, { rootMargin: '-64px 0px -95% 0px' });
  document.querySelectorAll('section, footer').forEach(function (s) {
    s.dataset.dark = (s.classList.contains('dk') || s.classList.contains('hero') || s.classList.contains('ftr')) ? '1' : '0';
    darkIo.observe(s);
  });

  var navIo = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var i = sections.indexOf(e.target);
      if (i < 0) return;
      links.forEach(function (l, j) { l.classList.toggle('active', i === j); });
    });
  }, { rootMargin: '-40% 0px -55% 0px' });
  sections.forEach(function (s) { if (s) navIo.observe(s); });

  /* ---- mobile nav ---- */
  var burger = document.getElementById('burger'), mnav = document.getElementById('mnav');
  if (burger && mnav) {
  burger.addEventListener('click', function () {
    var open = mnav.classList.toggle('open');
    burger.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
  });
  mnav.addEventListener('click', function (e) {
    if (e.target.closest('a')) {
      mnav.classList.remove('open');
      burger.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
    }
  });
  }

  /* ---- marquee: duplicate the track so the loop is seamless ---- */
  var marq = document.getElementById('marq');
  if (marq && !reduce) marq.innerHTML += marq.innerHTML;

  /* ---- enquiry form -> saved lead + WhatsApp (cma-lead.js) ---- */
  var form = document.getElementById('form');
  if (form) {
    form.elements.mobile.addEventListener('input', function () { this.setCustomValidity(''); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = new FormData(form), mob = form.elements.mobile;
      if (!window.cmaLead) return;
      if (!window.cmaLead.goodMobile(mob.value)) {
        mob.setCustomValidity('Enter a full mobile number with country code.'); mob.reportValidity(); return;
      }
      window.cmaLead.send({ name: f.get('name'), company: f.get('org'), mobile: f.get('mobile'), reason: f.get('type') + ': ' + f.get('message') });
    });
  }
})();
