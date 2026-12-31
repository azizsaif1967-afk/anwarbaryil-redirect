// Elegance Limit: every WhatsApp and Call tap is logged to nsd-leads-api (seen at azizsaif.com/elegance-admin/).
// WhatsApp taps also carry a ref tag and show a welcome panel. data-text sets the message (used by the Arabic page).
// Load with <script src="/assets/elegance-wa.js" data-area="MUW" data-place="Muwaileh" defer></script>
(() => {
  const me = document.currentScript;
  const AREA = (me.dataset.area || 'MAIN').toUpperCase(), PLACE = me.dataset.place || 'Muwaileh';
  const NUM = '971525003482';
  const API = 'https://nsd-leads-api.vercel.app/api/e';
  const q = new URLSearchParams(location.search);
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let ref;
  try { ref = sessionStorage.getItem('el_ref'); } catch (e) {}
  if (!ref || !ref.startsWith('EL-' + AREA + '-')) {
    ref = 'EL-' + AREA + '-' + Array.from(crypto.getRandomValues(new Uint8Array(4)), b => abc[b % abc.length]).join('');
    try { sessionStorage.setItem('el_ref', ref); } catch (e) {}
  }
  const text = (me.dataset.text || `Hi Elegance Limit, I found you online (${PLACE}). I'd like to book a visit.`) + ` [${ref}]`;
  const panel = document.createElement('div');
  panel.id = 'el-panel'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Shop details');
  panel.innerHTML = '<div class="el-box"><button type="button" class="el-x" aria-label="Close">×</button>'
    + '<h3>Welcome to the shop for a wonderful experience</h3>'
    + '<p><strong>Elegance Limit Gents Saloon</strong><br>Ground Floor, 5176 Sheikh Khalifa Bin Zayed Al Nahyan Street, Muwaileh Commercial, Sharjah, behind City Centre Al Zahia, near Umm Ayman Mosque</p>'
    + '<p><a href="https://www.google.com/maps/dir/?api=1&amp;destination=25.305705,55.454985" target="_blank" rel="noopener">Open map and directions</a></p>'
    + '<p><strong>Timings:</strong> Saturday to Thursday 10 AM to 12 AM. Friday 2 PM to 12 AM.</p>'
    + '<p><strong>Contact person:</strong> Azeem, <a href="tel:+971525003482">+971 52 500 3482</a></p>'
    + '<div lang="ar" dir="rtl"><h3>أهلاً وسهلاً بكم في صالون إليجانس ليمت للرجال</h3>'
    + '<p><strong>الموقع:</strong> خلف سيتي سنتر الزاهية، شارع الشيخ خليفة بن زايد آل نهيان، مويلح التجارية، الشارقة، بالقرب من مسجد أم أيمن</p>'
    + '<p><strong>المواعيد:</strong> السبت إلى الخميس من 10 صباحاً حتى 12 منتصف الليل. الجمعة من 2 ظهراً حتى 12 منتصف الليل.</p>'
    + '<p><strong>للتواصل:</strong> عظيم، <a href="tel:+971525003482" dir="ltr">+971 52 500 3482</a></p></div>'
    + '<p class="el-ref">Your booking ref: ' + ref + '</p></div>';
  const css = document.createElement('style');
  css.textContent = '#el-panel{position:fixed;inset:0;z-index:99;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px}'
    + '#el-panel[hidden]{display:none}.el-box{background:#fff;color:#111;max-width:440px;width:100%;max-height:90vh;overflow:auto;border-radius:14px;padding:22px;position:relative}'
    + '.el-box h3{color:#C62828;margin:0 0 10px;padding-right:24px}.el-box p{margin:8px 0}.el-x{position:absolute;top:8px;right:12px;border:0;background:none;font-size:28px;cursor:pointer}.el-ref{font-size:13px;color:#444}';
  document.head.append(css);
  const ready = () => {
    document.body.append(panel);
    panel.querySelector('.el-x').onclick = () => { panel.hidden = true; };
    panel.onclick = e => { if (e.target === panel) panel.hidden = true; };
    document.querySelectorAll('a[href^="https://wa.me/' + NUM + '"]').forEach(a => {
      a.href = 'https://wa.me/' + NUM + '?text=' + encodeURIComponent(text);
      a.target = '_blank'; a.rel = 'noopener';
    });
    document.addEventListener('click', e => {
      const href = e.target.closest?.('a')?.href || '';
      const t = href.startsWith('https://wa.me/' + NUM) ? 'wa' : href.startsWith('tel:') ? 'call' : '';
      if (!t) return;
      fetch(API, {method: 'POST', headers: {'Content-Type': 'text/plain'}, keepalive: true, body: JSON.stringify({
        t, ref, page: location.pathname, button: PLACE, referrer: document.referrer || 'direct',
        utm_source: q.get('utm_source') || '', utm_campaign: q.get('utm_campaign') || '', ua: navigator.userAgent})}).catch(() => {});
      if (t === 'wa') panel.hidden = false;
    });
  };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', ready) : ready();
})();
