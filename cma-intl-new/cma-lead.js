/* CMA lead form: every tap on the CMA WhatsApp number asks name, company, mobile and reason first,
   saves the lead (read at azizsaif.com/cma-admin/), then opens WhatsApp with the details filled in.
   Same file in the cma-intl repo (frontend/public/cma-lead.js). Keep both in step. */
(function () {
  'use strict';
  if (window.cmaLead) return;
  var WA = '966540521413', API = 'https://nsd-leads-api.vercel.app/api/cma';
  var T = {
    en: { h: 'Connect on WhatsApp', p: 'Tell us who you are. WhatsApp opens next with your details filled in.', name: 'Your name', company: 'Company name', mobile: 'Mobile number', reason: 'Reason to connect', go: 'Continue to WhatsApp', x: 'Close', bad: 'Enter a full mobile number with country code.', note: 'We keep these details only to reply to you.' },
    ar: { h: 'تواصل عبر واتساب', p: 'عرّفنا بنفسك، ثم يفتح واتساب وبياناتك جاهزة للإرسال.', name: 'الاسم', company: 'اسم الشركة', mobile: 'رقم الجوال', reason: 'سبب التواصل', go: 'المتابعة إلى واتساب', x: 'إغلاق', bad: 'اكتب رقم الجوال كاملاً مع رمز الدولة.', note: 'نحتفظ بهذه البيانات للرد عليك فقط.' },
    ur: { h: 'واٹس ایپ پر رابطہ کریں', p: 'پہلے اپنی تفصیل لکھیں، پھر واٹس ایپ کھل جائے گا۔', name: 'آپ کا نام', company: 'کمپنی کا نام', mobile: 'موبائل نمبر', reason: 'رابطے کی وجہ', go: 'واٹس ایپ پر جاری رکھیں', x: 'بند کریں', bad: 'ملک کے کوڈ کے ساتھ پورا موبائل نمبر لکھیں۔', note: 'یہ تفصیل صرف آپ کو جواب دینے کے لیے رکھی جاتی ہے۔' }
  };
  var dlg;

  function goodMobile(v) { var d = String(v).replace(/\D/g, ''); return d.length >= 8 && d.length <= 15; }

  function send(lead) {
    var body = JSON.stringify({ name: lead.name, company: lead.company, mobile: lead.mobile, reason: lead.reason, page: location.pathname, referrer: document.referrer });
    // keepalive: the save finishes even when the phone switches to WhatsApp
    var post = function () { return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true }).then(function (r) { if (!r.ok) throw new Error(r.status); }); };
    post().catch(post).catch(function () {});
    var text = 'Name: ' + lead.name + '\nCompany: ' + lead.company + '\nMobile: ' + lead.mobile + '\nReason: ' + lead.reason;
    var url = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(text);
    // must stay in the tap itself, phones block a window opened later
    if (!window.open(url, '_blank')) location.href = url;
  }

  function open(reason) {
    var lang = (document.documentElement.lang || 'en').slice(0, 2), t = T[lang] || T.en;
    if (dlg) dlg.remove();
    dlg = document.createElement('dialog');
    dlg.className = 'cma-lead';
    dlg.dir = T[lang] && lang !== 'en' ? 'rtl' : 'ltr';
    dlg.setAttribute('aria-labelledby', 'cma-lead-h');
    dlg.setAttribute('data-lenis-prevent', '');
    dlg.innerHTML = '<style>.cma-lead{border:0;padding:0;width:min(94vw,440px);max-height:92vh;overflow:auto;background:#F8F6F2;color:#1B1A17;font:400 16px/1.45 "Inter Tight",system-ui,sans-serif;margin:auto}.cma-lead::backdrop{background:rgba(20,18,14,.65)}.cma-lead form{padding:24px;display:grid;gap:14px}.cma-lead h2{margin:0;font-size:24px;line-height:1.2;font-weight:600;padding-inline-end:44px}.cma-lead p{margin:0;color:#514C44}.cma-lead label{display:grid;gap:5px;font-size:14px;font-weight:600}.cma-lead input,.cma-lead textarea{font:inherit;font-weight:400;padding:11px 12px;border:1px solid #8A857C;background:#fff;color:#1B1A17;border-radius:0;width:100%;box-sizing:border-box}.cma-lead textarea{min-height:84px;resize:vertical}.cma-lead :focus-visible{outline:2px solid #BC5A32;outline-offset:2px}.cma-lead .go{border:0;background:#1B1A17;color:#F8F6F2;font:inherit;font-weight:600;padding:15px;cursor:pointer}.cma-lead .go:hover{background:#BC5A32}.cma-lead .x{position:absolute;top:12px;inset-inline-end:12px;width:44px;height:44px;border:0;background:none;color:inherit;font-size:28px;line-height:1;cursor:pointer}.cma-lead small{color:#514C44}</style>' +
      '<form><button type="button" class="x" aria-label="' + t.x + '">&times;</button><h2 id="cma-lead-h">' + t.h + '</h2><p>' + t.p + '</p>' +
      '<label>' + t.name + '<input name="name" required maxlength="80" autocomplete="name"></label>' +
      '<label>' + t.company + '<input name="company" required maxlength="120" autocomplete="organization"></label>' +
      '<label>' + t.mobile + '<input name="mobile" type="tel" required maxlength="25" autocomplete="tel" dir="ltr" placeholder="+966 5X XXX XXXX"></label>' +
      '<label>' + t.reason + '<textarea name="reason" required maxlength="1500"></textarea></label>' +
      '<button class="go">' + t.go + '</button><small>' + t.note + '</small></form>';
    var f = dlg.querySelector('form');
    f.reason.value = reason || '';
    f.mobile.addEventListener('input', function () { f.mobile.setCustomValidity(''); });
    dlg.querySelector('.x').addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!goodMobile(f.mobile.value)) { f.mobile.setCustomValidity(t.bad); f.mobile.reportValidity(); return; }
      send({ name: f.elements.name.value.trim(), company: f.company.value.trim(), mobile: f.mobile.value.trim(), reason: f.reason.value.trim() });
      dlg.close();
    });
    document.body.appendChild(dlg);
    dlg.showModal();
    f.elements.name.focus();
  }

  // Capture phase: runs before React or any page handler, so no WhatsApp link can skip the form.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href*="wa.me/' + WA + '"]');
    if (!a) return;
    e.preventDefault(); e.stopPropagation();
    var q = ''; try { q = new URL(a.href).searchParams.get('text') || ''; } catch (_) {}
    open(q);
  }, true);

  window.cmaLead = { open: open, send: send, goodMobile: goodMobile };
})();
