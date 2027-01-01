/* Zainab Accounting Services: navigation, shop cart, service details, dashboards, templates, voice forms, WhatsApp */
(() => {
  'use strict';
  const C = window.ZAS || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (msg, ms = 3200) => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms); };
  const money = (n, d = 0) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
  const pct = n => (isFinite(n) ? n.toFixed(1) : '0.0') + '%';

  /* ---------------- nav ---------------- */
  const nav = $('#nav');
  const onScroll = () => { nav.classList.toggle('scrolled', scrollY > 30); $('#totop').classList.toggle('show', scrollY > 900); };
  addEventListener('scroll', onScroll, {passive: true}); onScroll();
  $('#burger').addEventListener('click', () => { const o = nav.classList.toggle('open'); $('#burger').setAttribute('aria-expanded', o); $('#burger').setAttribute('aria-label', o ? 'Close menu' : 'Open menu'); });
  $$('.menu a').forEach(a => a.addEventListener('click', () => { nav.classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false'); }));
  $('#totop').addEventListener('click', () => scrollTo({top: 0, behavior: 'smooth'}));
  const links = $$('.menu a[href^="#"]');
  const spy = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id));
  }), {rootMargin: '-45% 0px -50% 0px'});
  links.forEach(a => { const s = document.getElementById(a.getAttribute('href').slice(1)); if (s) spy.observe(s); });

  /* ---------------- service detail (hash routed: #service/<id>) ---------------- */
  const svcModal = $('#svc-modal');
  const openSvc = id => {
    const s = (C.services || []).find(x => x.id === id); if (!s) return;
    $('#svc-body').innerHTML = `<div class="ic">${s.iconSvg}</div><span class="eyebrow">Zainab service</span>
      <h2 id="svc-title" style="font-size:1.8rem">${esc(s.title)}</h2><p class="lead" style="font-size:1.05rem">${esc(s.lead)}</p>
      <h3 style="font-size:1.05rem">What's included</h3><ul class="ticks" style="columns:2;column-gap:28px">${s.items.map(i => `<li style="break-inside:avoid">${esc(i)}</li>`).join('')}</ul>
      <h3 style="font-size:1.05rem;margin-top:22px">How it runs</h3>
      <div class="sflow">${($('#flow-' + s.id + ' .sflow') || {}).innerHTML || ''}</div>
      <p class="note-s" style="margin-top:14px">${esc(C.serviceNote)}</p>
      <div class="form-actions" style="margin-top:18px">
        <button class="btn btn-pri" data-add="${s.id}">${(C.icons||{}).cart||''} Add to cart</button>
        <button class="btn btn-wa" data-wa="${s.id}">${C.waIcon} WhatsApp request</button></div>`;
    svcModal.classList.add('show'); svcModal.setAttribute('aria-hidden', 'false');
    $('#svc-modal .x').focus();
  };
  const closeSvc = () => { svcModal.classList.remove('show'); svcModal.setAttribute('aria-hidden', 'true'); if (location.hash.startsWith('#service/')) history.replaceState(null, '', location.pathname + location.search); };
  $$('.svc').forEach(c => {
    const go = e => { if (e.target.closest('button')) return; location.hash = 'service/' + c.dataset.id; };
    c.addEventListener('click', go);
    c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(e); } });
  });
  const route = () => { const m = location.hash.match(/^#service\/([\w-]+)/); if (m) openSvc(m[1]); else if (svcModal.classList.contains('show')) closeSvc(); };
  addEventListener('hashchange', route); route();
  $('#svc-modal .x').addEventListener('click', closeSvc);
  svcModal.addEventListener('click', e => { if (e.target === svcModal) closeSvc(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') { closeSvc(); closeWa(); } });

  // Enquire / WhatsApp buttons anywhere on the page
  document.addEventListener('click', e => {
    const en = e.target.closest('[data-enquire]'); const wa = e.target.closest('[data-wa]');
    if (en) { e.preventDefault(); closeSvc(); const sel = $('#f-service'); if (en.dataset.enquire && sel) sel.value = titleOf(en.dataset.enquire); $('#contact').scrollIntoView({behavior: 'smooth'}); setTimeout(() => $('#f-name').focus({preventScroll: true}), 700); }
    if (wa) { e.preventDefault(); closeSvc(); openWa(wa.dataset.wa ? titleOf(wa.dataset.wa) : ''); }
  });
  const titleOf = id => ((C.services || []).find(x => x.id === id) || {}).title || '';

  /* ---------------- SVG charts ---------------- */
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (w, h, label = 'Chart') => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" xmlns="${NS}">`;
  const fmtK = v => Math.abs(v) >= 1000 ? (v / 1000).toFixed(Math.abs(v) >= 100000 ? 0 : 1).replace('.0', '') + 'k' : String(Math.round(v));
  const nice = x => { const p = 10 ** Math.floor(Math.log10(x || 1)), f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
  function barChart({labels, series, line, w = 560, h = 300, stacked = false, title}) {
    const pad = {l: 48, r: 12, t: 14, b: 34};
    const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    const totals = labels.map((_, i) => stacked ? series.reduce((a, s) => a + Math.max(0, s.values[i]), 0) : Math.max(...series.map(s => s.values[i])));
    const mins = labels.map((_, i) => Math.min(0, ...series.map(s => s.values[i]), ...(line ? [line.values[i]] : [])));
    let max = Math.max(...totals, ...(line ? line.values : [0])), min = Math.min(...mins);
    const step = nice((max - min) / 5); max = Math.ceil(max * 1.05 / step) * step; min = Math.floor(min / step) * step;
    const y = v => pad.t + ih - (v - min) / (max - min) * ih;
    let out = svg(w, h, title);
    for (let v = min; v <= max + 1e-6; v += step) { out += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="#f3dbe8"/><text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#6b7280">${fmtK(v)}</text>`; }
    const gw = iw / labels.length, bw = stacked ? gw * .5 : gw * .7 / series.length;
    labels.forEach((lb, i) => {
      let acc = 0;
      series.forEach((s, j) => {
        const v = s.values[i];
        const x = pad.l + gw * i + (stacked ? gw * .25 : gw * .15 + bw * j);
        const y0 = stacked ? y(acc + Math.max(0, v)) : y(Math.max(0, v)), y1 = stacked ? y(acc) : y(Math.min(0, v));
        out += `<rect x="${x}" y="${y0}" width="${bw - 2}" height="${Math.max(1, y1 - y0)}" rx="3" fill="${s.color}"><title>${esc(s.name)} ${esc(lb)}: ${money(v)}</title></rect>`;
        if (stacked) acc += Math.max(0, v);
      });
      out += `<text x="${pad.l + gw * i + gw / 2}" y="${h - 12}" text-anchor="middle" font-size="12" fill="#374151">${esc(lb)}</text>`;
    });
    if (line) {
      const pts = line.values.map((v, i) => `${pad.l + gw * i + gw / 2},${y(v)}`);
      out += `<polyline points="${pts.join(' ')}" fill="none" stroke="${line.color}" stroke-width="3"/>` + line.values.map((v, i) => `<circle cx="${pad.l + gw * i + gw / 2}" cy="${y(v)}" r="4.5" fill="#fff" stroke="${line.color}" stroke-width="2.5"><title>${esc(line.name)} ${esc(labels[i])}: ${money(v)}</title></circle>`).join('');
    }
    out += '</svg>';
    const leg = [...series, ...(line ? [line] : [])].map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('');
    return `<div class="chart">${title ? `<h4>${esc(title)}</h4>` : ''}${out}<div class="legend">${leg}</div></div>`;
  }
  function donut({parts, title, w = 300}) {
    const total = parts.reduce((a, p) => a + p.value, 0), r = 90, cx = w / 2, cy = 110, sw = 34;
    let a0 = -Math.PI / 2, out = svg(w, 240);
    parts.forEach(p => {
      const a1 = a0 + p.value / total * Math.PI * 2, large = a1 - a0 > Math.PI ? 1 : 0;
      out += `<path d="M ${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A ${r} ${r} 0 ${large} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}" fill="none" stroke="${p.color}" stroke-width="${sw}"><title>${esc(p.name)}: ${money(p.value)} (${pct(p.value / total * 100)})</title></path>`;
      a0 = a1;
    });
    out += `<text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="13" fill="#6b7280">Total</text><text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="20" font-weight="700" fill="#3b1d4a">${fmtK(total)}</text></svg>`;
    return `<div class="chart">${title ? `<h4>${esc(title)}</h4>` : ''}${out}<div class="legend">${parts.map(p => `<span><i style="background:${p.color}"></i>${esc(p.name)} ${pct(p.value / total * 100)}</span>`).join('')}</div></div>`;
  }
  function hbars({rows, title, w = 520}) { // rows: {name, a, b} budget vs actual
    const h = rows.length * 46 + 20, max = Math.max(...rows.flatMap(r => [r.a, r.b])) * 1.05, lw = 150, iw = w - lw - 20;
    let out = svg(w, h);
    rows.forEach((r, i) => {
      const y = 10 + i * 46;
      out += `<text x="0" y="${y + 18}" font-size="12.5" fill="#374151">${esc(r.name)}</text>`
        + `<rect x="${lw}" y="${y + 4}" width="${r.b / max * iw}" height="12" rx="3" fill="#cbd5e1"><title>Budget ${money(r.b)}</title></rect>`
        + `<rect x="${lw}" y="${y + 19}" width="${r.a / max * iw}" height="12" rx="3" fill="${r.good ? '#16a34a' : '#c62828'}"><title>Actual ${money(r.a)}</title></rect>`;
    });
    out += '</svg>';
    return `<div class="chart">${title ? `<h4>${esc(title)}</h4>` : ''}${out}<div class="legend"><span><i style="background:#cbd5e1"></i>Budget</span><span><i style="background:#16a34a"></i>Actual, favourable</span><span><i style="background:#c62828"></i>Actual, adverse</span></div></div>`;
  }

  /* ---------------- sample accounting data (fictional) ---------------- */
  const M = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const PL = {
    'Revenue': [182400, 176900, 195300, 201800, 188600, 214500],
    'Cost of sales': [105800, 101900, 112100, 115600, 108900, 122300],
    exp: {
      'Salaries and wages': [31200, 31200, 31800, 31800, 32400, 32400], 'Rent': [6500, 6500, 6500, 6500, 6500, 6500],
      'Marketing': [5200, 4800, 6100, 6900, 5400, 7800], 'Software and IT': [2100, 2100, 2250, 2250, 2250, 2400],
      'Professional fees': [1800, 1500, 1800, 1650, 1800, 2100], 'Utilities': [1350, 1420, 1290, 1310, 1380, 1450],
      'Depreciation': [1900, 1900, 1900, 1900, 1900, 1900], 'Other operating expenses': [1150, 980, 1320, 1240, 1090, 1460]
    }
  };
  const sum = a => a.reduce((x, y) => x + y, 0);
  const GP = PL.Revenue.map((v, i) => v - PL['Cost of sales'][i]);
  const OPEX = PL.Revenue.map((_, i) => sum(Object.values(PL.exp).map(a => a[i])));
  const NP = GP.map((v, i) => v - OPEX[i]);
  const last = 5;

  const kpi = (label, val, note, cls = '') => `<div class="kpi"><span>${label}</span><b>${val}</b><i class="${cls}">${note || ''}</i></div>`;
  const head = (t, sub) => `<div class="dash-head"><div><h3>${t}</h3><small>${sub}</small></div><span class="badge">SAMPLE DATA · ILLUSTRATION ONLY</span></div>`;

  const DASH = {
    pl() {
      const rev = PL.Revenue[last], ytdRev = sum(PL.Revenue);
      const row = (name, m, y, cls = '', ind = false) => `<tr class="${cls}"><td class="${ind ? 'ind' : ''}">${name}</td><td>${money(m)}</td><td>${pct(m / rev * 100)}</td><td>${money(y)}</td><td>${pct(y / ytdRev * 100)}</td></tr>`;
      let rows = row('Revenue', rev, ytdRev, 'sub') + row('Cost of sales', PL['Cost of sales'][last], sum(PL['Cost of sales']), '', true)
        + row('Gross profit', GP[last], sum(GP), 'sub');
      for (const [k, a] of Object.entries(PL.exp)) rows += row(k, a[last], sum(a), '', true);
      rows += row('Total operating expenses', OPEX[last], sum(OPEX), 'sub') + row('Net profit', NP[last], sum(NP), 'tot');
      const chg = (NP[last] - NP[last - 1]) / NP[last - 1] * 100;
      return head('Profit & Loss Statement', 'Sample Client Co. · December and 6 months year to date · USD')
        + `<div class="kpis">${kpi('Revenue (Dec)', money(rev), '▲ ' + pct((rev - PL.Revenue[4]) / PL.Revenue[4] * 100) + ' vs Nov', 'up')}${kpi('Gross margin', pct(GP[last] / rev * 100), 'of revenue')}${kpi('Net profit (Dec)', money(NP[last]), (chg >= 0 ? '▲ ' : '▼ ') + pct(Math.abs(chg)) + ' vs Nov', chg >= 0 ? 'up' : 'down')}${kpi('Net margin YTD', pct(sum(NP) / ytdRev * 100), 'of revenue')}</div>`
        + `<div class="dash-body"><div class="tscroll"><table class="fin"><thead><tr><th>Account</th><th>Dec</th><th>% of rev</th><th>YTD</th><th>% of rev</th></tr></thead><tbody>${rows}</tbody></table></div>`
        + `<div>${barChart({labels: M, series: [{name: 'Revenue', color: '#d6448f', values: PL.Revenue}, {name: 'Total costs', color: '#94a3b8', values: PL.Revenue.map((v, i) => v - NP[i])}], line: {name: 'Net profit', color: '#c62828', values: NP}, title: 'Revenue, costs and net profit by month'})}</div></div>`;
    },
    bs() {
      const A = [['Cash at bank', 148250], ['Accounts receivable', 96430], ['Inventory', 61200], ['Prepayments', 8400]];
      const FA = [['Fixed assets at cost', 118000], ['Less accumulated depreciation', -31400]];
      const L = [['Accounts payable', 58760], ['Accruals', 14320], ['Payroll liabilities', 9850], ['Tax payable', 12480]];
      const ca = sum(A.map(x => x[1])), fa = sum(FA.map(x => x[1])), ta = ca + fa, cl = sum(L.map(x => x[1])), loan = 60000, tl = cl + loan, cap = 50000, re = ta - tl - cap;
      const r = (n, v, cls = '', ind = true) => `<tr class="${cls}"><td class="${ind ? 'ind' : ''}">${n}</td><td>${money(v)}</td><td>${pct(v / ta * 100)}</td></tr>`;
      const rows = `<tr class="sub"><td>Current assets</td><td></td><td></td></tr>` + A.map(x => r(x[0], x[1])).join('') + r('Total current assets', ca, 'sub', false)
        + FA.map(x => r(x[0], x[1])).join('') + r('Total assets', ta, 'tot', false)
        + `<tr class="sub"><td>Liabilities</td><td></td><td></td></tr>` + L.map(x => r(x[0], x[1])).join('') + r('Long-term loan', loan) + r('Total liabilities', tl, 'sub', false)
        + `<tr class="sub"><td>Equity</td><td></td><td></td></tr>` + r('Share capital', cap) + r('Retained earnings', re) + r('Total liabilities and equity', tl + cap + re, 'tot', false);
      return head('Balance Sheet', 'Sample Client Co. · as at 31 December · USD')
        + `<div class="kpis">${kpi('Total assets', money(ta))}${kpi('Current ratio', (ca / cl).toFixed(2) + 'x', 'healthy above 1.5x', 'up')}${kpi('Working capital', money(ca - cl))}${kpi('Debt to equity', (tl / (cap + re)).toFixed(2) + 'x')}</div>`
        + `<div class="dash-body"><div class="tscroll"><table class="fin"><thead><tr><th>Line</th><th>Amount</th><th>% of total assets</th></tr></thead><tbody>${rows}</tbody></table></div>`
        + `<div>${donut({title: 'Asset mix', parts: [{name: 'Cash', value: 148250, color: '#d6448f'}, {name: 'Receivables', value: 96430, color: '#3b1d4a'}, {name: 'Inventory', value: 61200, color: '#94a3b8'}, {name: 'Prepayments', value: 8400, color: '#fbbf24'}, {name: 'Fixed assets (net)', value: fa, color: '#c62828'}]})}</div></div>`;
    },
    cf() {
      const op = [['Net profit', NP[last]], ['Add back depreciation', 1900], ['Increase in receivables', -8240], ['Increase in inventory', -2100], ['Increase in payables', 5380], ['Increase in accruals', 1150]];
      const inv = [['Purchase of equipment', -6500]], fin = [['Loan repayment', -2500]];
      const o = sum(op.map(x => x[1])), iv = sum(inv.map(x => x[1])), fn = sum(fin.map(x => x[1])), net = o + iv + fn, close = 148250, open = close - net;
      const r = (n, v, cls = '', ind = true) => `<tr class="${cls}"><td class="${ind ? 'ind' : ''}">${n}</td><td>${money(v)}</td></tr>`;
      const rows = `<tr class="sub"><td>Operating activities</td><td></td></tr>` + op.map(x => r(...x)).join('') + r('Net cash from operating activities', o, 'sub', false)
        + `<tr class="sub"><td>Investing activities</td><td></td></tr>` + inv.map(x => r(...x)).join('') + r('Net cash used in investing', iv, 'sub', false)
        + `<tr class="sub"><td>Financing activities</td><td></td></tr>` + fin.map(x => r(...x)).join('') + r('Net cash used in financing', fn, 'sub', false)
        + r('Opening cash', open, '', false) + r('Net change in cash', net, '', false) + r('Closing cash', close, 'tot', false);
      const opM = NP.map((v, i) => v + 1900 + [-3100, 2400, -6200, -1800, 3900, -2810][i]);
      return head('Cash Flow Statement', 'Sample Client Co. · December · indirect method · USD')
        + `<div class="kpis">${kpi('Operating cash flow', money(o), 'December', o >= 0 ? 'up' : 'down')}${kpi('Free cash flow', money(o + iv))}${kpi('Closing cash', money(close))}${kpi('Cash conversion', pct(o / NP[last] * 100), 'of net profit')}</div>`
        + `<div class="dash-body"><div class="tscroll"><table class="fin"><thead><tr><th>Line</th><th>December</th></tr></thead><tbody>${rows}</tbody></table></div>`
        + `<div>${barChart({labels: M, series: [{name: 'Operating cash flow', color: '#d6448f', values: opM}], line: {name: 'Net profit', color: '#3b1d4a', values: NP}, title: 'Operating cash flow vs net profit'})}</div></div>`;
    },
    ageing() {
      const B = ['Current', '1-30', '31-60', '61-90', '90+'];
      const ar = [52180, 24650, 11300, 5120, 3180], ap = [34900, 15260, 6180, 1620, 800];
      const cust = [['Client A', 18420, 6200, 2400, 0, 0], ['Client B', 12760, 5100, 3900, 2150, 0], ['Client C', 9300, 4850, 0, 1870, 3180], ['Client D', 6400, 5300, 2600, 1100, 0], ['Other clients', 5300, 3200, 2400, 0, 0]];
      const rows = cust.map(c => { const t = sum(c.slice(1)); const over = sum(c.slice(3)); return `<tr><td>${c[0]}</td>${c.slice(1).map(v => `<td>${v ? money(v) : '-'}</td>`).join('')}<td><b>${money(t)}</b></td><td><span class="status ${c[5] ? 's-bad' : over ? 's-warn' : 's-ok'}">${c[5] ? 'Escalate' : over ? 'Chase' : 'OK'}</span></td></tr>`; }).join('');
      const dso = Math.round(sum(ar) / PL.Revenue[last] * 31);
      return head('AR & AP Ageing', 'Sample Client Co. · as at 31 December · USD')
        + `<div class="kpis">${kpi('Receivables', money(sum(ar)))}${kpi('Over 60 days (AR)', money(ar[3] + ar[4]), pct((ar[3] + ar[4]) / sum(ar) * 100) + ' of AR', 'down')}${kpi('Payables', money(sum(ap)))}${kpi('Days sales outstanding', dso + ' days')}</div>`
        + `<div class="dash-body wide"><div class="tscroll"><table class="fin"><thead><tr><th>Customer</th>${B.map(b => `<th>${b}</th>`).join('')}<th>Total</th><th>Action</th></tr></thead><tbody>${rows}<tr class="tot"><td>Total AR</td>${ar.map(v => `<td>${money(v)}</td>`).join('')}<td>${money(sum(ar))}</td><td></td></tr></tbody></table></div>`
        + `<div>${barChart({labels: B, series: [{name: 'Receivables', color: '#d6448f', values: ar}, {name: 'Payables', color: '#3b1d4a', values: ap}], title: 'Ageing buckets, receivables vs payables'})}</div></div>`;
    },
    bankrec() {
      const bank = 151630, dit = [['29 Dec', 'Deposit: Client B', 3120], ['31 Dec', 'Card settlement', 1700]], unp = [['27 Dec', 'Cheque 100482', 5400], ['30 Dec', 'Cheque 100485', 2800]];
      const adj = bank + sum(dit.map(x => x[2])) - sum(unp.map(x => x[2])), ledger = 148250;
      const items = [['02 Dec', 'Card gateway payout', 12480, 'Matched'], ['05 Dec', 'Supplier payment: Vendor 14', -8600, 'Matched'], ['11 Dec', 'Bank charges', -45, 'Matched'], ['18 Dec', 'Unidentified receipt (in suspense)', 1250, 'Investigating'], ['22 Dec', 'Payroll transfer', -32400, 'Matched'], ['30 Dec', 'Customer receipt: Client A', 6200, 'Matched']];
      const st = s => `<span class="status ${s === 'Matched' ? 's-ok' : s === 'Investigating' ? 's-bad' : 's-warn'}">${s}</span>`;
      const rec = `<tr><td>Balance per bank statement</td><td>${money(bank)}</td></tr>` + dit.map(d => `<tr><td class="ind">Add: ${d[0]} ${d[1]}</td><td>${money(d[2])}</td></tr>`).join('')
        + unp.map(d => `<tr><td class="ind">Less: ${d[0]} ${d[1]}</td><td>${money(-d[2])}</td></tr>`).join('')
        + `<tr class="sub"><td>Adjusted bank balance</td><td>${money(adj)}</td></tr><tr><td>Balance per ledger</td><td>${money(ledger)}</td></tr><tr class="tot"><td>Difference</td><td>${money(adj - ledger)}</td></tr>`;
      return head('Bank Reconciliation', 'Sample Client Co. · Operating account · 31 December · USD')
        + `<div class="kpis">${kpi('Bank balance', money(bank))}${kpi('Ledger balance', money(ledger))}${kpi('Difference', money(adj - ledger), adj === ledger ? 'Reconciled' : 'Check', adj === ledger ? 'up' : 'down')}${kpi('Items to investigate', '1', 'unidentified receipt', 'down')}</div>`
        + `<div class="dash-body"><div class="tscroll"><table class="fin"><thead><tr><th>Reconciliation</th><th>Amount</th></tr></thead><tbody>${rec}</tbody></table></div>`
        + `<div class="tscroll"><table class="fin"><thead><tr><th>Statement line</th><th>Amount</th><th>Status</th></tr></thead><tbody>${items.map(i => `<tr><td>${i[0]} ${i[1]}</td><td>${money(i[2])}</td><td>${st(i[3])}</td></tr>`).join('')}</tbody></table></div></div>`;
    },
    bva() {
      const rows = [['Revenue', 205000, PL.Revenue[last], true], ['Cost of sales', 118900, PL['Cost of sales'][last], false], ['Salaries and wages', 32000, 32400, false], ['Marketing', 6000, 7800, false], ['Software and IT', 2500, 2400, false], ['Professional fees', 2000, 2100, false], ['Other operating expenses', 1500, 1460, false]];
      const np = NP[last], npB = 205000 - 118900 - 32000 - 6500 - 6000 - 2500 - 2000 - 1400 - 1900 - 1500;
      const tr = rows.map(([n, b, a, inc]) => { const v = inc ? a - b : b - a; return `<tr><td>${n}</td><td>${money(b)}</td><td>${money(a)}</td><td class="${v >= 0 ? 'up' : 'down'}">${money(v)}</td><td class="${v >= 0 ? 'up' : 'down'}">${pct(v / b * 100)}</td></tr>`; }).join('');
      return head('Budget vs Actual', 'Sample Client Co. · December · USD · favourable variances in green')
        + `<div class="kpis">${kpi('Revenue vs budget', pct((PL.Revenue[last] - 205000) / 205000 * 100), 'above budget', 'up')}${kpi('Net profit', money(np))}${kpi('Budgeted net profit', money(npB))}${kpi('Marketing overspend', money(1800), '30.0% over', 'down')}</div>`
        + `<div class="dash-body"><div class="tscroll"><table class="fin"><thead><tr><th>Account</th><th>Budget</th><th>Actual</th><th>Variance</th><th>Var %</th></tr></thead><tbody>${tr}</tbody></table></div>`
        + `<div>${hbars({title: 'Budget vs actual by line', rows: rows.slice(2).map(([n, b, a]) => ({name: n, b, a, good: a <= b}))})}</div></div>`;
    },
    close() {
      const tasks = [['Record sales invoices', 'Done'], ['Record supplier bills', 'Done'], ['Bank reconciliations', 'Done'], ['Card and gateway reconciliations', 'Done'], ['Payroll journals', 'Done'], ['Accruals and prepayments', 'Done'], ['Depreciation', 'Done'], ['AR/AP sub-ledger reconciliation', 'In review'], ['Suspense account review', 'In progress'], ['Balance sheet sign-off', 'Not started'], ['Prepare P&L, BS, cash flow', 'Not started'], ['Quality review and delivery', 'Not started']];
      const done = tasks.filter(t => t[1] === 'Done').length;
      const cls = s => s === 'Done' ? 's-ok' : s === 'Not started' ? 's-bad' : 's-warn';
      const ring = Math.round(done / tasks.length * 100);
      const c = 2 * Math.PI * 70;
      return head('Month-End Close Tracker', 'Sample client portfolio · December close · working day 4 of 5')
        + `<div class="kpis">${kpi('Tasks complete', done + ' / ' + tasks.length)}${kpi('Close progress', ring + '%')}${kpi('In review', '1')}${kpi('Target delivery', 'WD5')}</div>`
        + `<div class="dash-body"><div class="tscroll"><table class="fin"><thead><tr><th>Task</th><th>Status</th></tr></thead><tbody>${tasks.map(t => `<tr><td>${t[0]}</td><td><span class="status ${cls(t[1])}">${t[1]}</span></td></tr>`).join('')}</tbody></table></div>`
        + `<div class="chart"><h4>Close progress</h4>${svg(300, 220)}<circle cx="150" cy="110" r="70" fill="none" stroke="#f3dbe8" stroke-width="22"/><circle cx="150" cy="110" r="70" fill="none" stroke="#d6448f" stroke-width="22" stroke-dasharray="${c * ring / 100} ${c}" transform="rotate(-90 150 110)" stroke-linecap="round"/><text x="150" y="118" text-anchor="middle" font-size="30" font-weight="700" fill="#3b1d4a">${ring}%</text></svg></div></div>`;
    }
  };
  const tabs = $$('.tab');
  const showDash = k => { tabs.forEach(t => t.setAttribute('aria-selected', t.dataset.d === k)); $('#dash').innerHTML = DASH[k](); };
  tabs.forEach(t => t.addEventListener('click', () => showDash(t.dataset.d)));
  if ($('#dash')) showDash('pl');

  /* ---------------- service flow tabs ---------------- */
  $$('.ftab').forEach(t => t.addEventListener('click', () => {
    $$('.ftab').forEach(x => x.setAttribute('aria-selected', x === t));
    $$('.flow-card').forEach(p => p.hidden = p.id !== 'flow-' + t.dataset.f);
  }));

  /* ---------------- templates (CSV, built in the browser) ---------------- */
  const csv = rows => rows.map(r => r.map(c => /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c).join(',')).join('\r\n');
  $$('[data-dl]').forEach(b => b.addEventListener('click', () => {
    const t = C.templates.find(x => x.id === b.dataset.dl);
    const blob = new Blob(['\ufeff' + csv(t.rows)], {type: 'text/csv;charset=utf-8'});
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'Zainab-' + t.name.replace(/[^\w]+/g, '-') + '.csv';
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Downloaded ' + t.name + ' (CSV, opens in Excel or Google Sheets)');
  }));
  $$('[data-prev]').forEach(b => b.addEventListener('click', () => {
    const box = $('#prev-' + b.dataset.prev), t = C.templates.find(x => x.id === b.dataset.prev);
    if (!box.innerHTML) box.innerHTML = '<table>' + t.rows.map(r => '<tr>' + r.map(c => `<td>${esc(c)}</td>`).join('') + '</tr>').join('') + '</table>';
    const on = box.classList.toggle('show'); b.textContent = on ? 'Hide preview' : 'Preview';
  }));

  /* ---------------- voice input ---------------- */
  let guided = false;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceOk = !!SR;
  const norm = {
    email: t => t.toLowerCase().replace(/\s+at\s+/g, '@').replace(/\s+(dot|period)\s+/g, '.').replace(/\s+underscore\s+/g, '_').replace(/\s+(dash|hyphen)\s+/g, '-').replace(/\s+/g, '').replace(/\.$/, ''),
    tel: t => { const w = {zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9}; let s = t.toLowerCase().replace(/\b(zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/g, m => w[m]).replace(/plus/g, '+'); s = s.replace(/double\s*(\d)/g, '$1$1').replace(/triple\s*(\d)/g, '$1$1$1'); return s.replace(/[^\d+]/g, ''); },
    text: t => t.charAt(0).toUpperCase() + t.slice(1)
  };
  const matchOption = (sel, said) => {
    const s = said.toLowerCase(); let best = null, score = 0;
    for (const o of sel.options) { if (!o.value) continue; const words = o.text.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2); const sc = words.filter(w => s.includes(w)).length / (words.length || 1) + (s.includes(o.text.toLowerCase()) ? 1 : 0); if (sc > score) { score = sc; best = o; } }
    const alias = {usa: 'United States', america: 'United States', 'united states': 'United States', uk: 'United Kingdom', britain: 'United Kingdom', england: 'United Kingdom', emirates: 'United Arab Emirates', dubai: 'United Arab Emirates', 'abu dhabi': 'United Arab Emirates', uae: 'United Arab Emirates', saudi: 'Saudi Arabia', ksa: 'Saudi Arabia', 'new zealand': 'New Zealand', kiwi: 'New Zealand'};
    for (const [k, v] of Object.entries(alias)) if (s.includes(k)) { const o = [...sel.options].find(o => o.text === v); if (o) return o; }
    return score > 0 ? best : null;
  };
  const applyVoice = (el, text) => {
    text = text.trim(); if (!text) return false;
    if (el.tagName === 'SELECT') { const o = matchOption(el, text); if (o) { el.value = o.value; return true; } toast('Heard "' + text + '" but no matching option. Please pick from the list.'); return false; }
    const kind = el.type === 'email' ? 'email' : el.type === 'tel' ? 'tel' : 'text';
    const v = norm[kind](text);
    el.value = el.tagName === 'TEXTAREA' && el.value ? el.value.trim() + ' ' + v : v;
    el.dispatchEvent(new Event('input', {bubbles: true}));
    return true;
  };
  window.ZASVoice = {applyVoice, norm, supported: voiceOk};
  let rec = null;
  const listen = (onText, onEnd) => {
    if (!voiceOk) { toast('Voice input works in Chrome, Edge and Safari. Please type instead.', 4500); onEnd && onEnd(false); return null; }
    try { rec && rec.abort(); } catch (e) {}
    rec = new SR(); rec.lang = document.documentElement.lang === 'en' ? (navigator.language || 'en-US') : 'en-US'; rec.interimResults = true; rec.maxAlternatives = 1;
    let final = '';
    rec.onresult = e => { let interim = ''; for (const r of e.results) { if (r.isFinal) final = r[0].transcript; else interim = r[0].transcript; } onText(final || interim, !!final); };
    rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { guided = false; $$('[data-voice-fill]').forEach(b => { b.classList.remove('on'); b.lastChild.textContent = ' Fill the form by voice'; }); $$('.heard').forEach(h => h.textContent = ''); } toast(e.error === 'not-allowed' ? 'Microphone access was blocked. Allow the microphone in your browser to use voice.' : e.error === 'no-speech' ? 'I did not hear anything. Tap the mic and try again.' : 'Voice input stopped (' + e.error + ').', 4500); };
    rec.onend = () => onEnd && onEnd(!!final, final);
    rec.start(); return rec;
  };
  // per-field mics
  $$('.mic').forEach(m => m.addEventListener('click', () => {
    const el = document.getElementById(m.dataset.for);
    if (m.classList.contains('on')) { rec && rec.stop(); return; }
    m.classList.add('on'); m.setAttribute('aria-pressed', 'true');
    listen((t, fin) => { if (fin) applyVoice(el, t); }, () => { m.classList.remove('on'); m.setAttribute('aria-pressed', 'false'); });
  }));
  // guided voice fill: asks each question aloud, listens, fills, moves on
  const speak = t => new Promise(res => { if (!('speechSynthesis' in window)) return res(); const u = new SpeechSynthesisUtterance(t); u.rate = 1.02; u.onend = res; u.onerror = res; speechSynthesis.cancel(); speechSynthesis.speak(u); setTimeout(res, 6000); });
  const runGuided = async (form, btn) => {
    if (!voiceOk) { toast('Voice form filling works in Chrome, Edge and Safari. Please type instead.', 4500); return; }
    if (guided) { guided = false; rec && rec.abort(); speechSynthesis && speechSynthesis.cancel(); btn.classList.remove('on'); btn.lastChild.textContent = ' Fill the form by voice'; $('.heard', form).textContent = ''; return; }
    guided = true; btn.classList.add('on'); btn.lastChild.textContent = ' Stop voice filling';
    const heard = $('.heard', form);
    for (const el of $$('[data-ask]', form)) {
      if (!guided) break;
      el.scrollIntoView({block: 'center', behavior: 'smooth'}); el.focus({preventScroll: true});
      heard.textContent = el.dataset.ask;
      await speak(el.dataset.ask);
      if (!guided) break;
      const got = await new Promise(res => listen((t, fin) => { heard.textContent = '"' + t + '"'; if (fin) applyVoice(el, t); }, (ok) => res(ok)));
      if (!got && el.required && guided) { await speak('Sorry, I missed that. Let us try once more.'); await new Promise(res => listen((t, fin) => { heard.textContent = '"' + t + '"'; if (fin) applyVoice(el, t); }, res)); }
    }
    if (guided) { heard.textContent = 'All done. Check the details, then press Send enquiry.'; speak('All done. Please check the details and press send enquiry.'); }
    guided = false; btn.classList.remove('on'); btn.lastChild.textContent = ' Fill the form by voice';
  };
  $$('[data-voice-fill]').forEach(b => b.addEventListener('click', () => runGuided(document.getElementById(b.dataset.voiceFill), b)));
  if (!voiceOk) $$('.voice-bar p').forEach(p => p.textContent = 'Voice filling needs Chrome, Edge or Safari. You can still type in every field.');


  /* ---------------- shop cart (localStorage, no payment) ---------------- */
  const KEY = 'zas_cart';
  let cart = []; try { cart = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { cart = []; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} paint(); };
  const cartEl = $('#cart'), veil = $('#cart-veil');
  const openCart = () => { cartEl.classList.add('show'); veil.classList.add('show'); cartEl.setAttribute('aria-hidden', 'false'); };
  const closeCart = () => { cartEl.classList.remove('show'); veil.classList.remove('show'); cartEl.setAttribute('aria-hidden', 'true'); };
  const cartText = () => cart.length ? cart.map((c, i) => `${i + 1}. ${c.title} | ${c.opt} | ${c.bill} | ${c.qty} ${c.qty > 1 ? 'companies' : 'company'}`).join('\n') : '(no items in cart)';
  function paint() {
    const n = cart.reduce((s, c) => s + 1, 0);
    $('#cart-count').textContent = n;
    const body = $('#cart-body');
    body.innerHTML = cart.length ? cart.map((c, i) => `<div class="ci"><b>${esc(c.title)}</b><small>${esc(c.opt)} · ${esc(c.bill)}</small>
      <div class="row"><button data-cq="${i}" data-d="-1" aria-label="Fewer">−</button><span>${c.qty} ${c.qty > 1 ? 'companies' : 'company'}</span><button data-cq="${i}" data-d="1" aria-label="More">+</button><button class="rm" data-rm="${i}" aria-label="Remove">${(C.icons || {}).trash || '×'}</button></div></div>`).join('')
      : `<div class="cart-empty"><p><b>Your cart is empty.</b></p><p>Add services from the shop, then send the request form.</p><a class="btn btn-pri btn-sm" href="${C.root}#shop">Shop services</a></div>`;
    const sum = $('#cart-sum');
    if (sum) sum.innerHTML = cart.length ? `<b>Your cart (${cart.length})</b><ol>${cart.map(c => `<li>${esc(c.title)}: ${esc(c.opt)}, ${esc(c.bill)}, ${c.qty} ${c.qty > 1 ? 'companies' : 'company'}</li>`).join('')}</ol><button type="button" data-open-cart>Edit cart</button>`
      : `<b>Your cart is empty.</b> <a href="#shop">Shop services</a> first, or pick one service in the form.`;
    const fs = $('#f-service'); if (fs && cart.length && !fs.value) fs.value = 'Items in my cart';
  }
  const addItem = (id, opt, bill, qty) => {
    const s = (C.services || []).find(x => x.id === id); if (!s) return;
    const card = document.getElementById('p-' + id);
    opt = opt || (card ? $('.o-opt', card).value : '');
    bill = bill || (card ? $('.o-bill', card).value : '');
    qty = Math.max(1, Math.min(99, parseInt(qty || (card ? $('.o-qty', card).value : 1), 10) || 1));
    const same = cart.find(c => c.id === id && c.opt === opt && c.bill === bill);
    if (same) same.qty = Math.min(99, same.qty + qty); else cart.push({id, title: s.title, opt, bill, qty});
    save();
    const b = $('#cart-btn'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
    if (card) { card.classList.add('added'); setTimeout(() => card.classList.remove('added'), 900); }
    toast('Added to cart: ' + s.title);
  };
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-addcard]'); if (a) { e.preventDefault(); addItem(a.dataset.addcard); return; }
    const d = e.target.closest('[data-add]');
    if (d) { e.preventDefault(); closeSvc(); const card = document.getElementById('p-' + d.dataset.add);
      if (card) { addItem(d.dataset.add); } else { addItem(d.dataset.add, 'To be discussed', 'Monthly', 1); } return; }
    if (e.target.closest('[data-open-cart]')) { e.preventDefault(); openCart(); return; }
    const q = e.target.closest('[data-cq]'); if (q) { const c = cart[+q.dataset.cq]; c.qty = Math.max(1, Math.min(99, c.qty + (+q.dataset.d))); save(); return; }
    const r = e.target.closest('[data-rm]'); if (r) { cart.splice(+r.dataset.rm, 1); save(); return; }
    const qb = e.target.closest('.q-m,.q-p'); if (qb) { const inp = $('.o-qty', qb.closest('.qty')); inp.value = Math.max(1, Math.min(99, (+inp.value || 1) + (qb.classList.contains('q-p') ? 1 : -1))); }
  });
  $('#cart-btn').addEventListener('click', openCart);
  $('#cart-close').addEventListener('click', closeCart);
  veil.addEventListener('click', closeCart);
  $('#cart-clear').addEventListener('click', () => { cart = []; save(); });
  $('#cart-checkout').addEventListener('click', () => {
    closeCart();
    if ($('#contact')) { $('#contact').scrollIntoView({behavior: 'smooth'}); setTimeout(() => $('#f-name') && $('#f-name').focus({preventScroll: true}), 700); }
    else location.href = C.root + '#contact';
  });
  addEventListener('keydown', e => { if (e.key === 'Escape') closeCart(); });
  paint();

  /* ---------------- enquiry form ---------------- */
  const ref = () => 'ZAS-' + Array.from(crypto.getRandomValues(new Uint8Array(3)), b => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('') + '-' + new Date().toISOString().slice(5, 10).replace('-', '');
  const validate = form => {
    let ok = true;
    $$('.field', form).forEach(f => {
      const el = $('input,select,textarea', f); if (!el) return; const err = $('.err', f); let msg = '';
      if (el.required && !el.value.trim()) msg = 'Please fill this in.';
      else if (el.type === 'email' && el.value && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value)) msg = 'Please check the email address.';
      else if (el.type === 'tel' && el.value && el.value.replace(/\D/g, '').length < 7) msg = 'Please include the full number with country code.';
      f.classList.toggle('bad', !!msg); if (err) err.textContent = msg; if (msg) ok = false;
    });
    return ok;
  };
  const buildMsg = (d, r) => `Assalamu Alaikum / Hello Zainab Accounting Services, please send me a quote.\n\nRef: ${r}\nName: ${d.name}\nCompany: ${d.company || '-'}\nEmail: ${d.email}\nPhone/WhatsApp: ${d.phone || '-'}\nCountry: ${d.country || '-'}\nState/Province: ${d.state || '-'}\nI am a: ${d.type || '-'}\nSoftware: ${d.software || '-'}\nMain service: ${d.service || '-'}\nMonthly transactions: ${d.volume || '-'}\n\nCart:\n${cartText()}\n\nMessage: ${d.message || '-'}\n\n(Sent from ${location.origin + location.pathname})`;
  const form = $('#enquiry');
  if (form) {
    form.addEventListener('input', e => { const f = e.target.closest('.field'); if (f && f.classList.contains('bad')) { f.classList.remove('bad'); $('.err', f).textContent = ''; } });
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!validate(form)) { toast('Please fix the highlighted fields.'); $('.bad input,.bad select,.bad textarea', form)?.focus(); return; }
      if (!$('#f-consent').checked) { toast('Please tick the consent box so we can contact you.'); return; }
      const d = Object.fromEntries(new FormData(form)); const r = ref(); const msg = buildMsg(d, r);
      try { const all = JSON.parse(localStorage.getItem('zas_requests') || '[]'); all.push({ref: r, at: new Date().toISOString(), ...d}); localStorage.setItem('zas_requests', JSON.stringify(all.slice(-20))); } catch (e) {}
      const res = $('#result');
      res.innerHTML = `<b>Thank you, ${esc(d.name.split(' ')[0])}. Your request is ready. Reference <span class="ref">${r}</span>.</b><br>WhatsApp and email are now unlocked. Both open with your details and cart already filled in.
        <div class="row"><a class="btn btn-wa" id="send-wa" target="_blank" rel="noopener" href="https://wa.me/${C.wa}?text=${encodeURIComponent(msg)}">${C.waIcon} Send on WhatsApp</a>
        <a class="btn btn-dark" id="send-mail" href="mailto:${C.email}?subject=${encodeURIComponent('Service request ' + r + ' - Zainab Accounting Services')}&body=${encodeURIComponent(msg)}">Send by email</a>
        <button type="button" class="btn btn-line" id="copy-msg">Copy details</button></div>`;
      res.classList.add('show'); res.scrollIntoView({block: 'nearest', behavior: 'smooth'});
      $('#copy-msg').onclick = () => navigator.clipboard?.writeText(msg).then(() => toast('Enquiry details copied.'), () => toast('Copy not allowed here. Use WhatsApp or email.'));
    });
  }

  /* ---------------- WhatsApp mini form ---------------- */
  const pop = $('#wa-pop');
  function openWa(service) { pop.classList.add('show'); $('#fab').setAttribute('aria-expanded', 'true'); if (service) $('#w-service').value = service; setTimeout(() => $('#w-name').focus(), 50); }
  function closeWa() { pop.classList.remove('show'); $('#fab').setAttribute('aria-expanded', 'false'); }
  $('#fab').addEventListener('click', () => pop.classList.contains('show') ? closeWa() : openWa());
  $('#wa-close').addEventListener('click', closeWa);
  $('#wa-form').addEventListener('submit', e => {
    e.preventDefault(); const f = e.target;
    if (!validate(f)) return;
    const d = Object.fromEntries(new FormData(f)); const r = ref();
    const msg = `Hello Zainab Accounting Services, I'm interested in ${d.service || 'your services'}.\nRef: ${r}\nName: ${d.name}\nEmail: ${d.email}\nPhone/WhatsApp: ${d.phone}\nCountry: ${d.country || '-'}\n\nCart:\n${cartText()}\n${d.message ? '\nMessage: ' + d.message : ''}`;
    window.open(`https://wa.me/${C.wa}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    toast('Opening WhatsApp with your details. Ref ' + r, 4000); closeWa();
  });
})();
