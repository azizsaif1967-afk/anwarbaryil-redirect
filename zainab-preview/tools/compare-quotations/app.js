/* Quotation & Invoice Comparison Dashboard — UI, comparison, decision frame, exports.
   Everything below runs in the browser; no file ever leaves the device. */
(function () {
  'use strict';
  const X = window.QX;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = X.esc;

  /* ------------------------------------------------------------------ state */
  const S = {
    recs: [],            // extracted records
    fx: Object.assign({}, X.FX_AED),
    base: 'AED',
    weights: { price: 50, payment: 20, delivery: 20, quality: 10 },
    sort: { key: 'grandBase', dir: -1 },
    tab: 'summary',
    decision: null,      // {sections:[{h,html}], door, generated}
    tables: {},          // view models, keyed by tab — exports read these
    evaluated: false
  };

  const CUR_LIST = Object.keys(X.FX_AED);
  const nfmt = (n, dp) => n == null || !isFinite(n) ? '—'
    : n.toLocaleString('en-US', { minimumFractionDigits: dp == null ? 2 : dp, maximumFractionDigits: dp == null ? 2 : dp });
  const money = (n, cur) => n == null || !isFinite(n) ? '—' : (cur ? cur + ' ' : '') + nfmt(n);
  const rate = cur => (S.fx[cur] != null ? S.fx[cur] : 1);
  const toBase = (n, cur) => n == null || !isFinite(n) ? null : n * rate(cur) / rate(S.base);
  const baseMoney = n => money(n, S.base);
  const todayISO = new Date().toISOString().slice(0, 10);

  /* --------------------------------------------------------------- ingestion */
  const fileInput = $('#fileInput'), drop = $('#drop'), chips = $('#chips'), bar = $('#bar'), errBox = $('#err');

  function showErr(msg) { errBox.innerHTML = msg; errBox.style.display = msg ? 'block' : 'none'; }
  function chip(name, cls, note) {
    const el = document.createElement('span');
    el.className = 'chip ' + (cls || '');
    el.innerHTML = `<span class="nm">${esc(name)}</span>${note ? ' <span class="muted">' + esc(note) + '</span>' : ''}`;
    return el;
  }

  // #pickBtn and #addBtn are <label for="fileInput"> — the browser opens the picker natively.
  // Only the empty area of the dropzone needs a JS click, and never over a control.
  drop.addEventListener('click', e => {
    if (e.target.closest('label, button, input, select, a')) return;
    fileInput.click();
  });
  $$('#pickBtn, #addBtn').forEach(l => l.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
  }));
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { if (e.dataTransfer.files.length) ingest([...e.dataTransfer.files]); });
  fileInput.addEventListener('change', () => { if (fileInput.files.length) { ingest([...fileInput.files]); fileInput.value = ''; } });

  async function ingest(files) {
    showErr('');
    bar.style.display = 'block';
    const problems = [];
    let done = 0;
    for (const f of files) {
      const c = chip(f.name, 'busy', 'reading…');
      chips.appendChild(c);
      const note = t => { c.querySelector('.muted') && (c.querySelector('.muted').textContent = t); };
      try {
        const raws = await X.readOne(f, { ocr: $('#optOcr').checked, sheetPerDoc: $('#optSheet').checked }, note, 0);
        const made = [];
        raws.forEach(r => {
          if (r.error) { problems.push(`<b>${esc(r.file)}</b> — ${esc(r.error)}`); return; }
          if (!r.text || r.text.replace(/\s/g, '').length < 20) { problems.push(`<b>${esc(r.file)}</b> — no readable text found (try the OCR option)`); return; }
          const rec = X.extractDoc(r);
          rec.id = 'd' + (S.recs.length + made.length + 1);
          rec.include = true;
          made.push(rec);
        });
        S.recs = S.recs.concat(made);
        c.className = 'chip ' + (made.length ? 'ok' : 'bad');
        c.innerHTML = `<span class="nm">${esc(f.name)}</span> <span class="muted">${made.length ? made.length + ' doc' + (made.length > 1 ? 's' : '') : 'unreadable'}</span>`;
      } catch (e) {
        c.className = 'chip bad';
        c.innerHTML = `<span class="nm">${esc(f.name)}</span> <span class="muted">failed</span>`;
        problems.push(`<b>${esc(f.name)}</b> — ${esc(e.message || e)}`);
      }
      done++;
      bar.querySelector('i').style.width = Math.round(done / files.length * 100) + '%';
    }
    bar.style.display = 'none';
    bar.querySelector('i').style.width = '0';
    if (problems.length) showErr('<b>Some files need attention:</b><br>' + problems.join('<br>'));
    if (S.recs.length) { drop.classList.add('ok'); afterLoad(); }
  }

  function afterLoad() {
    $('#dash').style.display = 'block';
    $('#evalBtn').disabled = false;
    $('#evalBtn').classList.add('pulse');
    $('#clearRow').style.display = 'block';
    $$('.expgrp .btn').forEach(b => b.disabled = false);
    $('#status').textContent = `${S.recs.length} document${S.recs.length > 1 ? 's' : ''} captured`;
    buildFilterOptions();
    buildFxRow();
    render();
  }

  /* Clear all — puts the page back exactly as it loads, without a page refresh. */
  function clearAll() {
    if (S.recs.length && !confirm('Clear all uploaded documents, filters and the decision frame, and start fresh?')) return;
    S.recs = []; S.decision = null; S.evaluated = false;
    S.weights = { price: 50, payment: 20, delivery: 20, quality: 10 };
    S.fx = Object.assign({}, X.FX_AED); S.base = 'AED'; S.tables = {};
    chips.innerHTML = '';
    drop.classList.remove('ok');
    $('#clearRow').style.display = 'none';
    $('#dash').style.display = 'none';
    $('#fx').classList.remove('on');
    $('#status').textContent = ''; $('#status').className = 'status';
    $('#evalBtn').disabled = true; $('#evalBtn').classList.remove('pulse');
    $$('.expgrp .btn').forEach(b => b.disabled = true);
    ['#q', '#fPart', '#fRef', '#fTerms', '#fMin', '#fMax', '#fFrom', '#fTo'].forEach(sel => $(sel).value = '');
    ['#fVendor', '#fType', '#fYear', '#fMonth', '#fCur'].forEach(sel => $(sel).value = '');
    $('#reportFrame').removeAttribute('srcdoc');
    $$('.pane').forEach(x => { x.classList.remove('active'); if (x.id !== 'paneReport') x.innerHTML = ''; });
    $$('.tab').forEach(x => x.classList.remove('active'));
    $('.tab[data-t="summary"]').classList.add('active');
    $('#paneSummary').classList.add('active');
    fileInput.value = '';
    showErr('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $('#resetBtn').addEventListener('click', clearAll);
  $('#clearBtn').addEventListener('click', e => { e.stopPropagation(); clearAll(); });

  /* ----------------------------------------------------------------- filters */
  const F = {};
  function readFilters() {
    F.q = $('#q').value.trim().toLowerCase();
    F.vendor = $('#fVendor').value; F.type = $('#fType').value;
    F.year = $('#fYear').value; F.month = $('#fMonth').value; F.cur = $('#fCur').value;
    F.part = $('#fPart').value.trim().toLowerCase(); F.ref = $('#fRef').value.trim().toLowerCase();
    F.terms = $('#fTerms').value.trim().toLowerCase();
    F.min = X.num($('#fMin').value); F.max = X.num($('#fMax').value);
    F.from = $('#fFrom').value; F.to = $('#fTo').value;
  }
  function blob(r) {
    return [r.file, r.vendor, r.type, r.ref, r.date && r.date.iso, r.date && r.date.month, r.date && r.date.y,
      r.currency, r.subtotal, r.vat, r.grand, r.payment, r.delivery, r.validity, r.warranty, r.incoterm, r.terms, r.trn,
      (r.contact.emails || []).join(' '), (r.contact.phones || []).join(' '), r.contact.site, r.contact.licence,
      r.contact.person, r.contact.address, r.parts.join(' '),
      r.items.map(i => [i.partNo, i.desc, i.qty, i.unitPrice, i.amount].join(' ')).join(' ')
    ].join(' ').toLowerCase();
  }
  function filtered() {
    readFilters();
    return S.recs.filter(r => {
      if (!r.include) return false;
      if (F.vendor && r.vendorKey !== F.vendor) return false;
      if (F.type && r.type !== F.type) return false;
      if (F.cur && r.currency !== F.cur) return false;
      if (F.year && String(r.date && r.date.y) !== F.year) return false;
      if (F.month && String(r.date && r.date.m) !== F.month) return false;
      if (F.ref && !(r.ref || '').toLowerCase().includes(F.ref)) return false;
      if (F.part && !(r.parts.join(' ') + ' ' + r.items.map(i => i.partNo + ' ' + i.desc).join(' ')).toLowerCase().includes(F.part)) return false;
      if (F.terms && !((r.terms || '') + ' ' + r.payment + ' ' + r.delivery + ' ' + r.validity + ' ' + r.warranty).toLowerCase().includes(F.terms)) return false;
      const b = toBase(r.grand, r.currency);
      if (F.min != null && (b == null || b < F.min)) return false;
      if (F.max != null && (b == null || b > F.max)) return false;
      if (F.from && (!r.date || r.date.iso < F.from)) return false;
      if (F.to && (!r.date || r.date.iso > F.to)) return false;
      if (F.q && !blob(r).includes(F.q)) return false;
      return true;
    });
  }

  function buildFilterOptions() {
    const uniq = (arr) => [...new Set(arr.filter(v => v != null && v !== ''))];
    const set = (sel, opts, keep) => {
      const cur = $(sel).value;
      $(sel).innerHTML = '<option value="">' + keep + '</option>' + opts.map(o => `<option value="${esc(o.v)}">${esc(o.t)}</option>`).join('');
      if (opts.some(o => String(o.v) === cur)) $(sel).value = cur;
    };
    const vendors = {};
    S.recs.forEach(r => { vendors[r.vendorKey] = r.vendor; });
    set('#fVendor', Object.keys(vendors).sort((a, b) => vendors[a].localeCompare(vendors[b])).map(k => ({ v: k, t: vendors[k] })), 'All companies');
    set('#fType', uniq(S.recs.map(r => r.type)).sort().map(v => ({ v, t: v })), 'All types');
    set('#fYear', uniq(S.recs.map(r => r.date && r.date.y)).sort((a, b) => b - a).map(v => ({ v, t: v })), 'All years');
    set('#fMonth', uniq(S.recs.map(r => r.date && r.date.m)).sort((a, b) => a - b).map(v => ({ v, t: X.MON_NAMES[v] })), 'All months');
    set('#fCur', uniq(S.recs.map(r => r.currency)).sort().map(v => ({ v, t: v })), 'All currencies');
  }

  function buildFxRow() {
    const curs = [...new Set(S.recs.map(r => r.currency))];
    const box = $('#fx');
    if (curs.length < 2) { box.classList.remove('on'); return; }
    box.classList.add('on');
    $('#fxRates').innerHTML = curs.map(c => `<div class="fxi"><label>1 ${esc(c)} = ? ${esc(S.base)}</label>
      <input type="number" step="0.0001" data-cur="${esc(c)}" value="${(rate(c) / rate(S.base)).toFixed(4)}"></div>`).join('');
    $('#fxRates').querySelectorAll('input').forEach(inp => inp.addEventListener('change', () => {
      const v = parseFloat(inp.value);
      if (isFinite(v) && v > 0) { S.fx[inp.dataset.cur] = v * rate(S.base); render(); }
    }));
    const bs = $('#fxBase');
    bs.innerHTML = CUR_LIST.map(c => `<option${c === S.base ? ' selected' : ''}>${c}</option>`).join('');
    bs.onchange = () => { S.base = bs.value; buildFxRow(); render(); };
  }

  /* ----------------------------------------------------------------- scoring */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function scoreAll(recs) {
    const totals = recs.map(r => toBase(r.grand, r.currency)).filter(v => v != null && v > 0);
    const best = totals.length ? Math.min(...totals) : null;
    const w = S.weights, wsum = w.price + w.payment + w.delivery + w.quality || 1;
    return recs.map(r => {
      const t = toBase(r.grand, r.currency);
      const sPrice = (t != null && t > 0 && best) ? clamp(best / t, 0, 1) : 0.45;
      const cd = r.creditDays;
      const sPay = cd == null ? 0.45 : clamp(cd / 60, 0, 1) * (r.advance === 100 ? 0.3 : 1);
      const ld = r.leadDays;
      const sDel = ld == null ? 0.45 : clamp((45 - ld) / 45, 0, 1);
      const expired = r.validUntil && r.validUntil.iso < todayISO;
      const sQual = clamp(r.completeness / 100 * (expired ? 0.6 : 1) * (r.ocr ? 0.9 : 1), 0, 1);
      const score = (sPrice * w.price + sPay * w.payment + sDel * w.delivery + sQual * w.quality) / wsum * 100;
      return Object.assign(r, { base: t, sPrice, sPay, sDel, sQual, expired, score: Math.round(score * 10) / 10 });
    }).sort((a, b) => b.score - a.score);
  }

  /* ------------------------------------------------------------ view models */
  function vmSummary(recs) {
    return {
      key: 'summary', title: 'All captured quotations & invoices',
      cols: ['File', 'Type', 'Company', 'Reference', 'Date', 'Month', 'Year', 'Cur', 'Subtotal', 'VAT', 'Grand total', `Total (${S.base})`, 'Payment terms', 'Delivery', 'Validity', 'Items', 'Parts', 'Captured'],
      num: [8, 9, 10, 11, 15, 16, 17],
      rows: recs.map(r => [
        r.file + (r.sheet ? ' › ' + r.sheet : ''), r.type, r.vendor, r.ref || '—',
        r.date ? r.date.label : '—', r.date ? r.date.month : '—', r.date ? r.date.y : '—',
        r.currency, nfmt(r.subtotal), nfmt(r.vat), nfmt(r.grand), nfmt(toBase(r.grand, r.currency)),
        r.payment || '—', r.delivery || '—', r.validity || '—', r.items.length, r.parts.length, r.completeness + '%'
      ])
    };
  }

  function vmItems(recs) {
    const rows = [];
    recs.forEach(r => r.items.forEach((i, n) => rows.push([
      r.vendor, r.type, r.ref || '—', r.date ? r.date.label : '—', n + 1,
      i.partNo || '—', i.desc || '—', nfmt(i.qty, 2), i.unit || '—', r.currency,
      nfmt(i.unitPrice), nfmt(i.amount), nfmt(toBase(i.amount, r.currency))
    ])));
    return {
      key: 'items', title: 'Every line item captured across all documents',
      cols: ['Company', 'Type', 'Reference', 'Date', '#', 'Part / code', 'Description', 'Qty', 'UoM', 'Cur', 'Unit price', 'Amount', `Amount (${S.base})`],
      num: [4, 7, 10, 11, 12], rows
    };
  }

  function partKey(i) {
    const p = (i.partNo || '').trim().toUpperCase();
    if (p && p !== '—') return p;
    return (i.desc || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 42);
  }
  function vmParts(recs) {
    const vendors = [];
    recs.forEach(r => { if (!vendors.some(v => v.k === r.vendorKey)) vendors.push({ k: r.vendorKey, n: r.vendor }); });
    const map = new Map();
    recs.forEach(r => r.items.forEach(i => {
      const k = partKey(i);
      if (!k) return;
      if (!map.has(k)) map.set(k, { label: i.partNo || i.desc || k, desc: i.desc || '', by: {} });
      const e = map.get(k);
      const up = toBase(i.unitPrice != null ? i.unitPrice : i.amount, r.currency);
      if (up == null) return;
      if (e.by[r.vendorKey] == null || up < e.by[r.vendorKey]) e.by[r.vendorKey] = up;
      if (i.partNo && !/^\d/.test(i.partNo)) e.label = i.partNo;
      if (i.desc && i.desc.length > (e.desc || '').length) e.desc = i.desc;
    }));
    const entries = [...map.entries()].sort((a, b) => Object.keys(b[1].by).length - Object.keys(a[1].by).length || a[1].label.localeCompare(b[1].label));
    const rows = [];
    const basket = {}; let bestBasket = 0, comparable = 0;
    entries.forEach(([, e]) => {
      const vals = vendors.map(v => e.by[v.k]);
      const have = vals.filter(v => v != null);
      const lo = have.length ? Math.min(...have) : null, hi = have.length ? Math.max(...have) : null;
      if (have.length > 1) { comparable++; bestBasket += lo; }
      vendors.forEach((v, idx) => { if (vals[idx] != null) basket[v.k] = (basket[v.k] || 0) + vals[idx]; });
      rows.push([
        { v: e.label }, { v: (e.desc || '').slice(0, 70) },
        ...vals.map(v => ({ v: v == null ? '—' : nfmt(v), cls: v == null ? '' : (have.length > 1 && v === lo ? 'best' : (have.length > 1 && v === hi ? 'worst' : '')) })),
        { v: have.length > 1 && lo > 0 ? nfmt((hi - lo) / lo * 100, 1) + '%' : '—' },
        { v: have.length ? vendors.filter((v, idx) => vals[idx] === lo).map(v => v.n).join(', ') : '—' }
      ]);
    });
    return {
      key: 'parts', title: 'Same part / line, priced side by side',
      cols: ['Part / code', 'Description', ...vendors.map(v => v.n + ` (${S.base})`), 'Spread', 'Cheapest'],
      num: vendors.map((v, i) => i + 2).concat([vendors.length + 2]),
      rows, vendors, basket, bestBasket, comparable
    };
  }

  function vmTerms(recs) {
    return {
      key: 'terms', title: 'Commercial terms, side by side',
      cols: ['Company', 'Reference', 'Payment terms', 'Credit days', 'Advance %', 'Delivery / lead time', 'Lead days', 'Validity', 'Warranty', 'Incoterm', 'TRN / VAT no', 'Contact'],
      num: [3, 4, 6],
      rows: recs.map(r => [
        r.vendor, r.ref || '—', r.payment || '—', r.creditDays == null ? '—' : r.creditDays,
        r.advance == null ? '—' : r.advance + '%', r.delivery || '—', r.leadDays == null ? '—' : r.leadDays,
        (r.validity || '—') + (r.expired ? '  (EXPIRED)' : ''), r.warranty || '—', r.incoterm || '—', r.trn || '—',
        [r.contact.email, r.contact.phone].filter(Boolean).join(' · ') || '—'
      ])
    };
  }

  /* One row per company — the identity block you only ever want to capture once. */
  function vmContacts(recs) {
    const by = new Map();
    recs.forEach(r => {
      if (!by.has(r.vendorKey)) by.set(r.vendorKey, { name: r.vendor, docs: [], emails: [], phones: [], site: '', trn: '', lic: '', person: '', addr: '', refs: [] });
      const e = by.get(r.vendorKey);
      e.docs.push(r);
      (r.contact.emails || []).forEach(v => { if (!e.emails.includes(v)) e.emails.push(v); });
      (r.contact.phones || []).forEach(v => { if (!e.phones.includes(v)) e.phones.push(v); });
      ['site', 'trn', 'person', 'addr'].forEach(k => { });
      if (!e.site && r.contact.site) e.site = r.contact.site;
      if (!e.trn && r.contact.trn) e.trn = r.contact.trn;
      if (!e.lic && r.contact.licence) e.lic = r.contact.licence;
      if (!e.person && r.contact.person) e.person = r.contact.person;
      if (!e.addr && r.contact.address) e.addr = r.contact.address;
      if (r.ref) e.refs.push(r.ref);
      if (r.vendor.length > e.name.length && !/^[a-z]/.test(r.vendor)) e.name = r.vendor;
    });
    const rows = [...by.values()].map(e => {
      const dated = e.docs.filter(d => d.date).sort((a, b) => a.date.iso < b.date.iso ? 1 : -1);
      const total = e.docs.reduce((a, d) => a + (toBase(d.grand, d.currency) || 0), 0);
      return [
        e.name, e.person || '—', e.phones.join(' · ') || '—', e.emails.join(' · ') || '—',
        e.site || '—', e.trn || '—', e.lic || '—', e.addr || '—',
        e.docs.length, e.refs.join(', ') || '—',
        dated.length ? dated[0].date.label : '—', nfmt(total),
        e.docs.map(d => d.currency).filter((v, i, a) => a.indexOf(v) === i).join('/')
      ];
    }).sort((a, b) => X.num(b[11]) - X.num(a[11]));
    return {
      key: 'contacts', title: 'Companies & contacts captured from the documents',
      cols: ['Company', 'Contact person', 'Phone', 'Email', 'Website', 'TRN / VAT no', 'Licence / CR no', 'Address', 'Docs', 'References', 'Latest quote', `Total quoted (${S.base})`, 'Cur'],
      num: [8, 11], rows
    };
  }

  function vmRanking(recs) {
    return {
      key: 'ranking', title: 'Weighted evaluation — best value first',
      cols: ['Rank', 'Company', 'Reference', 'Date', `Total (${S.base})`, 'vs best', 'Price', 'Payment', 'Delivery', 'Data quality', 'Score /100'],
      num: [0, 4, 5, 6, 7, 8, 9, 10],
      rows: recs.map((r, n) => {
        const best = recs.length ? recs.reduce((m, x) => (x.base != null && (m == null || x.base < m) ? x.base : m), null) : null;
        return [
          n + 1, r.vendor, r.ref || '—', r.date ? r.date.label : '—', nfmt(r.base),
          (best && r.base != null && best > 0) ? (r.base === best ? 'best' : '+' + nfmt((r.base - best) / best * 100, 1) + '%') : '—',
          Math.round(r.sPrice * 100), Math.round(r.sPay * 100), Math.round(r.sDel * 100), Math.round(r.sQual * 100), r.score
        ];
      })
    };
  }

  /* ------------------------------------------------------------- table paint */
  function renderTable(vm, opts) {
    opts = opts || {};
    const numSet = new Set(vm.num || []);
    const head = '<tr>' + vm.cols.map((c, i) => `<th class="${numSet.has(i) ? 'num ' : ''}sortable" data-i="${i}">${esc(c)}</th>`).join('') + '</tr>';
    if (!vm.rows.length) return `<div class="empty">Nothing matches the current search / filters.</div>`;
    const body = vm.rows.map((r, ri) => '<tr' + (opts.bestRow != null && ri === opts.bestRow ? ' class="best"' : '') + '>' +
      r.map((c, i) => {
        const v = (c && typeof c === 'object') ? c.v : c;
        const cls = ((c && typeof c === 'object' && c.cls) ? c.cls + ' ' : '') + (numSet.has(i) ? 'num' : '');
        const t = String(v == null ? '' : v);
        return `<td class="${cls.trim()}"${t.length > 22 ? ` title="${esc(t)}"` : ''}>${esc(t)}</td>`;
      }).join('') + '</tr>').join('');
    return `<div class="scroll"><table><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  }

  function wireSort(container, vm, redraw) {
    container.querySelectorAll('th.sortable').forEach(th => th.addEventListener('click', () => {
      const i = +th.dataset.i;
      const dir = (container._si === i && container._sd === 1) ? -1 : 1;
      container._si = i; container._sd = dir;
      const val = c => { const v = (c && typeof c === 'object') ? c.v : c; const n = X.num(v); return n == null ? String(v).toLowerCase() : n; };
      vm.rows.sort((a, b) => {
        const x = val(a[i]), y = val(b[i]);
        if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
        return String(x).localeCompare(String(y)) * dir;
      });
      redraw();
    }));
  }

  /* ----------------------------------------------------------------- render */
  function render() {
    const recs = scoreAll(filtered());
    S.tables = {
      summary: vmSummary(recs), items: vmItems(recs), parts: vmParts(recs),
      terms: vmTerms(recs), ranking: vmRanking(recs), contacts: vmContacts(recs)
    };
    renderKpis(recs);
    $('#nSummary').textContent = recs.length;
    $('#nItems').textContent = S.tables.items.rows.length;
    $('#nParts').textContent = S.tables.parts.rows.length;
    $('#nTerms').textContent = recs.length;
    $('#nRank').textContent = recs.length;
    $('#nRaw').textContent = recs.length;
    $('#nContacts').textContent = S.tables.contacts.rows.length;

    paint('#paneSummary', S.tables.summary);
    paint('#paneContacts', S.tables.contacts);
    paint('#paneItems', S.tables.items);
    paintParts(recs);
    paint('#paneTerms', S.tables.terms, termsExtra(recs));
    paintRanking(recs);
    paintRaw(recs);
    if (S.evaluated) renderDecision(recs);
    else $('#paneDecision').innerHTML = `<div class="card" style="text-align:center;padding:40px 24px">
      <h3>The decision frame is one click away</h3>
      <div class="desc">Press <b>Evaluate all</b> in the bar above and this page will name the real decision, lay out the options, fix the three criteria that matter, surface the two unknowns worth chasing, and commit to an honest default.</div>
      <button class="btn gold" onclick="document.getElementById('evalBtn').click()">Evaluate all — one click</button></div>`;
  }

  function paint(sel, vm, extraHtml) {
    const el = $(sel);
    const draw = () => {
      el.innerHTML = `<div class="card"><div class="cardhead"><div><h3>${esc(vm.title)}</h3>
        <div class="desc">${vm.rows.length} row${vm.rows.length === 1 ? '' : 's'} · click a column heading to sort</div></div>
        <div class="spacer"></div><button class="btn ghost sm" data-csv="${vm.key}">⬇ CSV</button></div>
        ${renderTable(vm)}</div>` + (extraHtml || '');
      wireSort(el, vm, draw);
      el.querySelectorAll('[data-csv]').forEach(b => b.onclick = () => downloadCSV(vm));
    };
    draw();
  }

  function renderKpis(recs) {
    const totals = recs.map(r => toBase(r.grand, r.currency)).filter(v => v != null);
    const lo = totals.length ? Math.min(...totals) : null, hi = totals.length ? Math.max(...totals) : null;
    const vendors = new Set(recs.map(r => r.vendorKey)).size;
    const items = recs.reduce((a, r) => a + r.items.length, 0);
    const spread = (lo && hi && lo > 0) ? (hi - lo) / lo * 100 : null;
    const winner = recs.length ? recs[0] : null;
    const k = (cls, lab, val, sub) => `<div class="kpi ${cls}"><div class="lab">${lab}</div><div class="val">${val}</div><div class="sub2">${sub}</div></div>`;
    $('#kpis').innerHTML =
      k('info', 'Documents in view', recs.length, `${vendors} compan${vendors === 1 ? 'y' : 'ies'} · ${items} line items`) +
      k('', 'Total quoted value', baseMoney(totals.reduce((a, b) => a + b, 0)), `all documents in view, in ${S.base}`) +
      k('good', 'Lowest quotation', baseMoney(lo), lo != null ? esc((recs.find(r => toBase(r.grand, r.currency) === lo) || {}).vendor || '') : '—') +
      k('bad', 'Highest quotation', baseMoney(hi), spread == null ? '—' : `spread ${nfmt(spread, 1)}% vs lowest`) +
      k('good', 'Best weighted score', winner ? winner.score + ' / 100' : '—', winner ? esc(winner.vendor) : 'run Evaluate all');
  }

  function paintParts(recs) {
    const vm = S.tables.parts;
    const el = $('#paneParts');
    const draw = () => {
      let basketHtml = '';
      if (vm.vendors.length > 1 && vm.comparable > 0) {
        const rows = vm.vendors.map(v => [v.n, nfmt(vm.basket[v.k]), vm.bestBasket ? nfmt((vm.basket[v.k] - vm.bestBasket) / vm.bestBasket * 100, 1) + '%' : '—']);
        basketHtml = `<div class="card"><h3>Cherry-pick saving</h3>
          <div class="desc">${vm.comparable} line${vm.comparable === 1 ? '' : 's'} are quoted by more than one company. Buying each line from whoever is cheapest costs <b>${baseMoney(vm.bestBasket)}</b>.</div>
          <div class="scroll"><table><thead><tr><th>If everything came from</th><th class="num">Basket total (${esc(S.base)})</th><th class="num">Vs cherry-picked</th></tr></thead>
          <tbody>${rows.map(r => `<tr><td>${esc(r[0])}</td><td class="num">${esc(r[1])}</td><td class="num">${esc(r[2])}</td></tr>`).join('')}
          <tr class="total"><td>Cheapest of each line</td><td class="num">${nfmt(vm.bestBasket)}</td><td class="num">—</td></tr></tbody></table></div></div>`;
      }
      el.innerHTML = `<div class="card"><div class="cardhead"><div><h3>${esc(vm.title)}</h3>
        <div class="desc">Matched on part / item code where present, otherwise on the description text. Lowest unit price in each row is highlighted; prices converted to ${esc(S.base)}.</div></div>
        <div class="spacer"></div><button class="btn ghost sm" data-csv="1">↓ CSV</button></div>${renderTable(vm)}</div>` + basketHtml;
      wireSort(el, vm, draw);
      el.querySelectorAll('[data-csv]').forEach(b => b.onclick = () => downloadCSV(vm));
    };
    draw();
  }

  function termsExtra(recs) {
    const withT = recs.filter(r => r.terms);
    if (!withT.length) return '';
    return `<div class="card"><h3>Terms &amp; conditions, in full</h3>
      <div class="desc">Captured verbatim from each document — searchable with the box above.</div>
      ${withT.map(r => `<details class="tc"><summary>${esc(r.vendor)} — ${esc(r.ref || r.file)}</summary><pre>${esc(r.terms)}</pre></details>`).join('')}</div>`;
  }

  function paintRanking(recs) {
    const vm = S.tables.ranking;
    const w = S.weights;
    const slider = (k, lab) => `<span class="w">${lab} <input type="range" min="0" max="70" step="5" value="${w[k]}" data-w="${k}"> <b data-wv="${k}">${w[k]}%</b></span>`;
    const el = $('#paneRank');
    el.innerHTML = `<div class="card"><div class="cardhead"><div><h3>${esc(vm.title)}</h3>
      <div class="desc">Each quotation is scored 0–100 on four weighted criteria. Move a slider to test how sensitive the winner is to what you care about.</div></div>
      <div class="spacer"></div><button class="btn ghost sm" id="rankCsv">↓ CSV</button></div>
      <div class="weights">${slider('price', 'Price')}${slider('payment', 'Payment terms')}${slider('delivery', 'Delivery')}${slider('quality', 'Data quality')}</div>
      ${renderTable(vm, { bestRow: 0 })}
      <div class="hintline">Price scores lowest-total = 100. Payment scores credit days (60+ days = 100, 100% advance is penalised). Delivery scores lead time (≤7 days ≈ 100, 45+ days = 0). Data quality reflects how many fields were captured, whether the quote is still valid, and whether it came from OCR.</div></div>`;
    el.querySelectorAll('[data-w]').forEach(inp => inp.addEventListener('input', () => {
      S.weights[inp.dataset.w] = +inp.value;
      el.querySelector(`[data-wv="${inp.dataset.w}"]`).textContent = inp.value + '%';
      render();
      $('.tab[data-t="rank"]').click();
    }));
    $('#rankCsv').onclick = () => downloadCSV(vm);
  }

  function paintRaw(recs) {
    $('#paneRaw').innerHTML = recs.map(r => `<div class="card">
      <div class="cardhead"><div><h3>${esc(r.vendor)} — ${esc(r.file)}${r.sheet ? ' › ' + esc(r.sheet) : ''}</h3>
      <div class="desc">${esc(r.type)} · ${r.ref ? 'Ref ' + esc(r.ref) + ' · ' : ''}${r.date ? esc(r.date.label) + ' · ' : ''}${esc(r.currency)} ${nfmt(r.grand)}
      ${r.ocr ? ' · <span class="pill y">read by OCR</span>' : ''}${r.lossy ? ' · <span class="pill y">legacy .doc — partial text</span>' : ''}
      · <span class="pill ${r.completeness >= 75 ? 'g' : r.completeness >= 45 ? 'y' : 'r'}">${r.completeness}% captured</span></div></div></div>
      <details class="tc"><summary>Show the exact text this tool read (check anything that looks wrong)</summary><div class="raw">${esc(r.text)}</div></details>
    </div>`).join('') || '<div class="empty">Nothing matches the current search / filters.</div>';
  }

  /* ------------------------------------------------------- decision framer */
  function pickUnknowns(recs) {
    const out = [];
    const noVat = recs.filter(r => r.vat == null && r.grand != null);
    const noDel = recs.filter(r => !r.leadDays);
    const noPay = recs.filter(r => !r.payment);
    const upfront = recs.filter(r => r.advance === 100);
    const expired = recs.filter(r => r.expired);
    const noVal = recs.filter(r => !r.validity);
    const vm = S.tables.parts;
    const cover = {};
    vm.vendors.forEach(v => cover[v.k] = 0);
    vm.rows.forEach(r => vm.vendors.forEach((v, i) => { if (r[i + 2].v !== '—') cover[v.k]++; }));
    const short = vm.vendors.filter(v => cover[v.k] < vm.rows.length * 0.75);
    const top = recs[0], second = recs[1];

    if (short.length && vm.vendors.length > 1) out.push({
      q: `Is ${short.map(v => v.n).join(' / ')} actually quoting the same scope? ${short.map(v => `${v.n} covers ${cover[v.k]} of ${vm.rows.length} lines`).join('; ')}.`,
      how: 'Send the cheapest quote back with your own line list and ask for a like-for-like re-quote — one email, usually a same-day answer.'
    });
    if (noVat.length) out.push({
      q: `Are the totals VAT-inclusive? ${noVat.length} document${noVat.length === 1 ? '' : 's'} show${noVat.length === 1 ? 's' : ''} no VAT line, so a 5% gap may be hiding in the comparison.`,
      how: 'Ask each supplier to confirm "total is inclusive of 5% VAT" in writing, or check whether their TRN appears on the document.'
    });
    if (noDel.length) out.push({
      q: `What is the real lead time? ${noDel.length} of ${recs.length} quote${recs.length === 1 ? '' : 's'} state no delivery date.`,
      how: 'One WhatsApp per supplier: "confirmed delivery date if we order today?" — treat anything unwritten as not committed.'
    });
    if (upfront.length) out.push({
      q: `What protects the money paid up front? ${upfront.map(r => r.vendor).join(', ')} want${upfront.length === 1 ? 's' : ''} 100% in advance, so the whole amount is at risk between payment and delivery.`,
      how: 'Ask for 50/50 against delivery, or a post-dated cheque / bank guarantee for the balance — free to ask, and it tells you how confident the supplier is.'
    });
    if (noPay.length) out.push({
      q: `What credit is on offer? ${noPay.length} quote${noPay.length === 1 ? '' : 's'} carr${noPay.length === 1 ? 'ies' : 'y'} no payment terms at all.`,
      how: 'Ask for 30 days or 50/50 in writing before awarding — this is free to ask and often granted.'
    });
    if (expired.length) out.push({
      q: `Are the expired prices still honoured? ${expired.map(r => r.vendor).join(', ')} quoted validity that has already lapsed.`,
      how: 'Request a one-line revalidation email; if the price moves, the ranking below changes.'
    });
    if (top && second && Math.abs(top.score - second.score) < 4) out.push({
      q: `Which of ${top.vendor} and ${second.vendor} performs better in practice — the scores are within ${nfmt(Math.abs(top.score - second.score), 1)} points, which is inside the noise of what was captured.`,
      how: 'Ask both for two recent references on the same scope, and check who has actually delivered for you before.'
    });
    if (noVal.length) out.push({
      q: `How long do these prices hold? ${noVal.length} document${noVal.length === 1 ? '' : 's'} carry no validity period.`,
      how: 'Ask for a price-hold date in writing before you circulate the comparison internally.'
    });
    return out.slice(0, 2);
  }

  function buildDecision(recs) {
    const totals = recs.map(r => r.base).filter(v => v != null);
    const lo = totals.length ? Math.min(...totals) : null, hi = totals.length ? Math.max(...totals) : null;
    const spread = (lo && hi && lo > 0) ? (hi - lo) / lo * 100 : 0;
    const gap = (lo != null && hi != null) ? hi - lo : 0;
    const top = recs[0], second = recs[1];
    const vendors = [...new Set(recs.map(r => r.vendorKey))].length;
    const oneWay = (hi != null && hi > 50000) || spread > 40 || recs.some(r => r.advance === 100);
    const scopeBits = [];
    if (S.tables.parts.rows.length) scopeBits.push(`${S.tables.parts.rows.length} line${S.tables.parts.rows.length === 1 ? '' : 's'}`);
    const dateRange = recs.map(r => r.date && r.date.label).filter(Boolean);
    const scope = scopeBits.join(', ') || 'this purchase';

    const sec = [];
    sec.push({
      h: 'The Real Decision',
      html: `<p>Not "which quotation looks cheapest" — the decision is <b>which of ${vendors} compan${vendors === 1 ? 'y' : 'ies'} to award ${esc(scope)} to, and on whose payment and delivery terms</b>, across ${recs.length} document${recs.length === 1 ? '' : 's'} worth ${baseMoney(lo)} to ${baseMoney(hi)}. The money actually in play is the <b>${baseMoney(gap)}</b> gap between the cheapest and dearest offer${spread ? ` (${nfmt(spread, 1)}%)` : ''}${dateRange.length ? `, on quotes dated ${esc(dateRange[dateRange.length - 1])} to ${esc(dateRange[0])}` : ''}.</p>`
    });

    const opts = recs.slice(0, 4).map(r => `<li><b>${esc(r.vendor)}</b> — ${baseMoney(r.base)}${r.ref ? `, ref ${esc(r.ref)}` : ''}. ${esc(r.payment || 'payment terms not stated')}; ${esc(r.delivery || 'delivery not stated')}. Score ${r.score}/100.</li>`);
    opts.push(`<li><b>Re-tender / negotiate first</b> — go back to the two strongest with a like-for-like line list before awarding anything. Costs a day, and typically moves ${spread > 15 ? 'the price materially' : 'terms more than price'}.</li>`);
    sec.push({ h: 'The Options', html: `<ol>${opts.join('')}</ol>` });

    const crit = [];
    crit.push(`<li><b>Landed cost, like for like</b> — the quotes span ${nfmt(spread, 1)}%${gap ? ` (${baseMoney(gap)})` : ''}. Only comparable once VAT, freight and any missing lines are on the same basis.</li>`);
    const anyLead = recs.some(r => r.leadDays != null);
    if (anyLead) crit.push(`<li><b>Delivery / lead time</b> — quoted lead times run ${nfmt(Math.min(...recs.filter(r => r.leadDays != null).map(r => r.leadDays)), 0)} to ${nfmt(Math.max(...recs.filter(r => r.leadDays != null).map(r => r.leadDays)), 0)} days. A late delivery costs more than the price gap on most jobs.</li>`);
    else crit.push(`<li><b>Scope completeness</b> — ${S.tables.parts.comparable} of ${S.tables.parts.rows.length} lines are quoted by more than one supplier, so part of this comparison is not yet like-for-like.</li>`);
    crit.push(`<li><b>Cash exposure on the terms</b> — ${recs.filter(r => r.advance === 100).length ? `${recs.filter(r => r.advance === 100).map(r => r.vendor).join(', ')} want 100% up front` : 'credit days differ across the offers'}; who holds the money until delivery matters as much as the headline number.</li>`);
    sec.push({ h: 'The 3 Criteria That Matter', html: `<ol>${crit.join('')}</ol>` });

    const unk = pickUnknowns(recs);
    sec.push({
      h: 'The 2 Key Unknowns',
      html: `<ol>${(unk.length ? unk : [{ q: 'Whether the cheapest quote covers the identical scope.', how: 'Send your own line list back for a like-for-like re-quote.' },
        { q: 'Whether the quoted prices are still valid at the time of ordering.', how: 'Ask for a written price hold.' }])
        .map(u => `<li><b>${esc(u.q)}</b><br><span class="muted">How to find out cheaply: ${esc(u.how)}</span></li>`).join('')}</ol>`
    });

    let final;
    if (!top) final = '<p>No priced document in view — load quotations, or clear the filters.</p>';
    else if (second && Math.abs(top.score - second.score) < 3) {
      final = `<p><b>Too close to call between ${esc(top.vendor)} (${top.score}) and ${esc(second.vendor)} (${second.score}).</b> The tie-breaker is unknown #1 above — resolve it and re-run this page. If you must decide today, take <b>${esc(top.vendor)}</b> at ${baseMoney(top.base)}, because ${top.base <= second.base ? 'it is also the cheaper of the two' : 'its terms are stronger'}.</p>`;
    } else {
      const weak = [['price', top.sPrice, 'it is not the cheapest quote in the set'], ['payment', top.sPay, top.advance === 100 ? 'it demands 100% in advance' : 'its payment terms are the weaker part of the offer'], ['delivery', top.sDel, top.leadDays == null ? 'it never commits to a delivery date' : `its lead time is ${top.leadDays} days`], ['data', top.sQual, 'a lot of its detail could not be read from the document']]
        .sort((a, b) => a[1] - b[1])[0];
      final = `<p><b>Award to ${esc(top.vendor)}</b> — ${baseMoney(top.base)}${top.ref ? `, ref ${esc(top.ref)}` : ''}, score ${top.score}/100${second ? `, ahead of ${esc(second.vendor)} on ${second.score}` : ''}.</p>
        <p><b>The main risk:</b> ${esc(weak[2])}. ${lo != null && top.base > lo ? `You are paying ${baseMoney(top.base - lo)} more than the cheapest offer on the table — that premium is only worth it if the terms hold in writing.` : 'Get the terms confirmed on the purchase order before releasing anything.'} ${oneWay ? 'Treat this as a one-way door: settle the two unknowns above <b>before</b> you commit.' : 'This is a two-way door — if it goes wrong, you can switch supplier next cycle at little cost.'}</p>`;
    }
    sec.push({ h: 'The Honest Default', html: final, final: true });

    return { sections: sec, oneWay, generated: new Date().toLocaleString('en-GB') };
  }

  function renderDecision(recs) {
    if (!recs.length) { $('#paneDecision').innerHTML = '<div class="empty">Nothing matches the current search / filters.</div>'; return; }
    if (!S.decision || !S.decision.locked) S.decision = buildDecision(recs);
    const d = S.decision;
    $('#paneDecision').innerHTML = `<div class="decision" id="decisionBox">
      <div class="dh"><h3>Decision frame</h3><span class="sk">/decision-framer</span>
        <span class="doorpill ${d.oneWay ? 'one' : 'two'}">${d.oneWay ? 'One-way door' : 'Two-way door'}</span></div>
      <div class="lead">Generated from the ${recs.length} document${recs.length === 1 ? '' : 's'} currently in view · ${esc(d.generated)} · every section is editable — click the text and type, your edits carry into every export.</div>
      ${d.sections.map((s, i) => `<div class="dsec${s.final ? ' final' : ''}">
        <h4><span>${i + 1}.</span>${esc(s.h)}</h4>
        <div class="body" contenteditable="true" data-sec="${i}">${s.html}</div></div>`).join('')}
      <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn ghost sm" id="regenDec">↻ Regenerate from data</button>
        <span class="hintline" style="margin:0;align-self:center">Edits are kept until you regenerate.</span>
      </div></div>`;
    $('#paneDecision').querySelectorAll('[data-sec]').forEach(el => el.addEventListener('input', () => {
      S.decision.sections[+el.dataset.sec].html = el.innerHTML;
      S.decision.locked = true;
    }));
    $('#regenDec').onclick = () => { S.decision = null; renderDecision(scoreAll(filtered())); };
  }

  /* ------------------------------------------------------------------- tabs */
  $$('.tab').forEach(t => t.addEventListener('click', () => {
    $$('.tab').forEach(x => x.classList.remove('active'));
    $$('.pane').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    $('#pane' + t.dataset.t.charAt(0).toUpperCase() + t.dataset.t.slice(1)).classList.add('active');
    S.tab = t.dataset.t;
  }));

  $('#evalBtn').addEventListener('click', () => {
    S.evaluated = true;
    S.decision = null;
    $('#evalBtn').classList.remove('pulse');
    $('#status').className = 'status done';
    render();
    $('.tab[data-t="rank"]').click();
    $('#dash').scrollIntoView({ behavior: 'smooth', block: 'start' });
    const recs = scoreAll(filtered());
    $('#status').textContent = recs.length ? `Evaluated — best value: ${recs[0].vendor}` : 'Nothing to evaluate';
  });

  /* --------------------------------------------------------------- searching */
  let tmr;
  ['#q', '#fPart', '#fRef', '#fTerms', '#fMin', '#fMax'].forEach(s =>
    $(s).addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(render, 180); }));
  ['#fVendor', '#fType', '#fYear', '#fMonth', '#fCur', '#fFrom', '#fTo'].forEach(s =>
    $(s).addEventListener('change', render));
  $('#clearF').addEventListener('click', () => {
    ['#q', '#fPart', '#fRef', '#fTerms', '#fMin', '#fMax', '#fFrom', '#fTo'].forEach(s => $(s).value = '');
    ['#fVendor', '#fType', '#fYear', '#fMonth', '#fCur'].forEach(s => $(s).value = '');
    render();
  });

  /* ---------------------------------------------------------------- exports */
  const cellV = c => (c && typeof c === 'object') ? c.v : c;
  const stamp = () => new Date().toISOString().slice(0, 10);
  function save(blobData, name) {
    const url = URL.createObjectURL(blobData);
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 400);
  }
  function toCSV(vm) {
    const q = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return [vm.cols.map(q).join(','), ...vm.rows.map(r => r.map(c => q(cellV(c))).join(','))].join('\r\n');
  }
  function downloadCSV(vm) { save(new Blob(['﻿' + toCSV(vm)], { type: 'text/csv;charset=utf-8' }), `quotations-${vm.key}-${stamp()}.csv`); }

  function decisionPlain() {
    if (!S.decision) return [];
    const tmp = document.createElement('div');
    return S.decision.sections.map((s, i) => {
      // keep list structure — without this every option runs into the next one
      tmp.innerHTML = s.html.replace(/<li[^>]*>/gi, '\n• ').replace(/<\/(p|li|div|h\d)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n');
      const t = tmp.textContent.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      return { h: `${i + 1}. ${s.h}`, t };
    });
  }

  $('#expExcel').addEventListener('click', () => {
    const wb = window.XLSX.utils.book_new();
    const add = (vm, name) => {
      const aoa = [vm.cols, ...vm.rows.map(r => r.map(c => {
        const v = cellV(c); const n = X.num(v);
        return (n != null && /^[\d,.\-() ]+%?$/.test(String(v))) ? n : v;
      }))];
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(aoa), name);
    };
    add(S.tables.summary, 'Summary');
    add(S.tables.ranking, 'Evaluation');
    add(S.tables.parts, 'Part comparison');
    add(S.tables.items, 'Line items');
    add(S.tables.terms, 'Terms');
    add(S.tables.contacts, 'Companies');
    const dec = decisionPlain();
    if (dec.length) window.XLSX.utils.book_append_sheet(wb,
      window.XLSX.utils.aoa_to_sheet([['Decision frame — /decision-framer'], [''], ...dec.flatMap(d => [[d.h], [d.t], ['']])]), 'Decision');
    window.XLSX.writeFile(wb, `quotation-comparison-${stamp()}.xlsx`);
  });

  $('#expCsv').addEventListener('click', () => downloadCSV(S.tables[S.tab] || S.tables.summary));

  function reportHTML(forWord) {
    const recs = scoreAll(filtered());
    const totals = recs.map(r => r.base).filter(v => v != null);
    const lo = totals.length ? Math.min(...totals) : null, hi = totals.length ? Math.max(...totals) : null;
    const tbl = vm => `<h2>${esc(vm.title)}</h2><table><thead><tr>${vm.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${vm.rows.map(r => `<tr>${r.map(c => {
        const o = (c && typeof c === 'object') ? c : { v: c };
        return `<td${o.cls === 'best' ? ' class="best"' : ''}>${esc(o.v)}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table>`;
    const dec = decisionPlain();
    const css = `body{font-family:${forWord ? "'Calibri',Arial,sans-serif" : "'Inter',-apple-system,Segoe UI,Helvetica,Arial,sans-serif"};color:#17181A;line-height:1.5;margin:26px;font-size:12px;font-variant-numeric:tabular-nums}
      h1{font-size:23px;font-weight:650;letter-spacing:-.5px;margin:0 0 6px;border-bottom:2px solid #1F5F4B;padding-bottom:9px}
      h2{font-size:15px;font-weight:650;letter-spacing:-.2px;margin:22px 0 8px;color:#17181A}
      .sub{color:#6C7076;font-size:11px;margin-bottom:16px}
      table{border-collapse:collapse;width:100%;font-size:10.5px;margin-bottom:10px}
      th{background:#F2F1ED;color:#4A4E53;text-align:left;padding:6px 7px;font-size:9.5px;text-transform:uppercase;letter-spacing:.5px;border-top:1px solid #E7E4DE;border-bottom:1px solid #E7E4DE}
      td{border-bottom:1px solid #F0EFEB;padding:5px 7px;vertical-align:top}
      td.best{background:#EDF4F0;font-weight:bold;color:#1F5F4B}
      .kpi{display:inline-block;border:1px solid #E7E4DE;border-radius:8px;padding:9px 14px;margin:0 8px 8px 0;min-width:150px}
      .kpi b{display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:.9px;color:#93979C;font-weight:600}
      .kpi span{font-size:17px;font-weight:650;letter-spacing:-.4px}
      .dec{border:1px solid #E7E4DE;border-left:3px solid #1F5F4B;border-radius:8px;padding:15px 18px;margin-top:12px}
      .dec h3{font-size:10.5px;text-transform:uppercase;letter-spacing:1.2px;margin:15px 0 5px;color:#4A4E53}
      .dec h3:first-child{margin-top:0}
      .foot{margin-top:26px;border-top:1px solid #E7E4DE;padding-top:10px;color:#93979C;font-size:10px}`;
    const body = `<h1>Quotation comparison &amp; decision report</h1>
      <div class="sub">${recs.length} document(s) · ${new Set(recs.map(r => r.vendorKey)).size} ${new Set(recs.map(r => r.vendorKey)).size === 1 ? 'company' : 'companies'} · values shown in ${esc(S.base)} · generated ${new Date().toLocaleString('en-GB')} · prepared with zainabaccountingservices.com/quotations</div>
      <div>
        <div class="kpi"><b>Documents</b><span>${recs.length}</span></div>
        <div class="kpi"><b>Lowest quotation</b><span>${baseMoney(lo)}</span></div>
        <div class="kpi"><b>Highest quotation</b><span>${baseMoney(hi)}</span></div>
        <div class="kpi"><b>Gap</b><span>${lo != null && hi != null ? baseMoney(hi - lo) : '—'}</span></div>
        <div class="kpi"><b>Best score</b><span>${recs.length ? recs[0].score + '/100' : '—'}</span></div>
      </div>
      ${dec.length ? `<h2>Decision frame <span style="font-size:10px;color:#1F5F4B">/decision-framer</span></h2>
        <div class="dec">${dec.map(d => `<h3>${esc(d.h)}</h3><div>${esc(d.t).replace(/\n/g, '<br>')}</div>`).join('')}</div>` : ''}
      ${tbl(S.tables.ranking)}${tbl(S.tables.summary)}${tbl(S.tables.parts)}${tbl(S.tables.terms)}${tbl(S.tables.contacts)}${tbl(S.tables.items)}
      <div class="foot">Figures were read automatically from the uploaded documents and may need a spot-check against the originals before you commit. Nothing in this report left your browser.</div>`;
    return `<!doctype html><html><head><meta charset="utf-8"><title>Quotation comparison — ${stamp()}</title>
      ${forWord ? '<meta name="ProgId" content="Word.Document">' : '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">'}
      <style>${css}</style></head><body>${body}</body></html>`;
  }

  $('#expHtml').addEventListener('click', () => save(new Blob([reportHTML(false)], { type: 'text/html;charset=utf-8' }), `quotation-comparison-${stamp()}.html`));
  $('#expWord').addEventListener('click', () => save(new Blob(['﻿' + reportHTML(true)], { type: 'application/msword' }), `quotation-comparison-${stamp()}.doc`));
  $('#expScreen').addEventListener('click', () => {
    $$('.tab').forEach(x => x.classList.remove('active'));
    $$('.pane').forEach(x => x.classList.remove('active'));
    $('#paneReport').classList.add('active');
    $('.tab[data-t="report"]').classList.add('active');
    const f = $('#reportFrame');
    f.srcdoc = reportHTML(false);
    $('#paneReport').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('#expPdf').addEventListener('click', () => {
    const jsPDFctor = window.jspdf && window.jspdf.jsPDF;
    if (!jsPDFctor) { alert('PDF engine still loading — try again in a second.'); return; }
    const recs = scoreAll(filtered());
    const doc = new jsPDFctor({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const W = doc.internal.pageSize.getWidth();
    doc.setFillColor(23, 24, 26); doc.rect(0, 0, W, 62, 'F');
    doc.setFillColor(31, 95, 75); doc.rect(0, 60, W, 2.5, 'F');
    doc.setTextColor(255).setFontSize(17).setFont(undefined, 'bold');
    doc.text('Quotation comparison & decision report', 40, 30);
    doc.setFontSize(9).setFont(undefined, 'normal').setTextColor(190);
    doc.text(`${recs.length} document(s) · values in ${S.base} · ${new Date().toLocaleString('en-GB')} · zainabaccountingservices.com/quotations`, 40, 47);
    let y = 84;
    doc.setTextColor(17).setFontSize(11).setFont(undefined, 'bold');

    const dec = decisionPlain();
    if (dec.length) {
      doc.text('Decision frame  (/decision-framer)', 40, y); y += 14;
      doc.setFontSize(8.5);
      dec.forEach(d => {
        const need = 22 + doc.splitTextToSize(d.t, W - 80).length * 10;
        if (y + need > doc.internal.pageSize.getHeight() - 40) { doc.addPage(); y = 46; }
        doc.setFont(undefined, 'bold').setTextColor(31, 95, 75).text(d.h.toUpperCase(), 40, y); y += 11;
        doc.setFont(undefined, 'normal').setTextColor(40);
        const lines = doc.splitTextToSize(d.t, W - 80);
        doc.text(lines, 40, y); y += lines.length * 9.6 + 8;
      });
      y += 6;
    }

    const addTable = (vm) => {
      if (!vm.rows.length) return;
      doc.autoTable({
        head: [vm.cols], body: vm.rows.map(r => r.map(c => String(cellV(c)))),
        startY: y, margin: { left: 40, right: 40 }, styles: { fontSize: 6.6, cellPadding: 2.6, overflow: 'linebreak' },
        headStyles: { fillColor: [242, 241, 237], textColor: [74, 78, 83], fontSize: 6.2, lineColor: [231, 228, 222], lineWidth: .3 },
        alternateRowStyles: { fillColor: [250, 249, 247] },
        didDrawPage: () => { }, tableWidth: 'auto',
        willDrawCell: d => { if (d.section === 'body' && vm.key === 'ranking' && d.row.index === 0) doc.setFillColor(237, 244, 240); }
      });
      y = doc.lastAutoTable.finalY + 18;
      if (y > doc.internal.pageSize.getHeight() - 90) { doc.addPage(); y = 46; }
    };
    const head = t => { doc.setFontSize(11).setFont(undefined, 'bold').setTextColor(17).text(t, 40, y); y += 12; };
    head('Weighted evaluation'); addTable(S.tables.ranking);
    head('All captured documents'); addTable(S.tables.summary);
    head('Part / line comparison'); addTable(S.tables.parts);
    head('Commercial terms'); addTable(S.tables.terms);
    head('Companies & contacts'); addTable(S.tables.contacts);
    head('Line items'); addTable(S.tables.items);
    doc.save(`quotation-comparison-${stamp()}.pdf`);
  });

  $('#expPrint').addEventListener('click', () => window.print());

  /* --------------------------------------------------------------- demo data */
  $('#demoBtn').addEventListener('click', () => {
    const samples = [
      { file: 'AlHilal-Foodstuff-Quotation-QT-2481.txt', text:
`AL HILAL FOODSTUFF TRADING L.L.C
P.O. Box 43221, Deira, USA &amp; Canada   TRN 100234567800003
Tel +971 4 229 8841   sales@alhilalfoodstuff.ae

QUOTATION
Quotation No: QT-2481          Date: 06/07/2026
To: Le Pearl Restaurant, Dubai

Sr  Item Code   Description                     Qty  UoM   Unit Price   Amount
1   CHK-BRST    Chicken breast, fresh chilled    120  KG        18.50     2220.00
2   BSM-RICE    Basmati rice 1121 sella          40   BAG       92.00     3680.00
3   OLV-OIL5    Olive oil extra virgin 5L        24   CAN       78.00     1872.00
4   MZR-CHS     Mozzarella cheese block          30   KG        24.75      742.50
Subtotal                                                                 8514.50
VAT 5%                                                                    425.73
Grand Total                                                        AED   8940.23

Terms and Conditions
Payment terms: 30 days credit from invoice date
Delivery: 2 working days from order confirmation
Validity: This quotation is valid for 30 days
Warranty: Goods once delivered are not returnable unless damaged` },
      { file: 'Gulf-Fresh-Menu-Rate-Card-Jul2026.txt', text:
`GULF FRESH GENERAL TRADING FZCO
Jebel Ali Free Zone, Dubai    TRN 100987654300003

PRICE LIST / QUOTATION      Ref: GF/QTN/1109      Dated: 09-07-2026

Item Code   Description                      Qty  Unit  Rate    Amount
CHK-BRST    Chicken breast fresh chilled     120  KG    17.90   2148.00
BSM-RICE    Basmati rice 1121 sella          40   BAG   95.50   3820.00
OLV-OIL5    Olive oil extra virgin 5 litre   24   CAN   74.00   1776.00
TOM-PLM     Tomato plum grade A              60   KG     6.40    384.00
Sub Total                                                       8128.00
VAT 5%                                                           406.40
Total Amount                                             AED    8534.40

Terms & Conditions
Payment: 100% advance with order
Delivery time: 5 - 7 working days
Validity: offer valid till 31/07/2026
Warranty: 24 hours for chilled items` },
      { file: 'Emirates-Catering-Supplies-INV.txt', text:
`EMIRATES CATERING SUPPLIES EST
Al Quoz Industrial 3, Dubai   TRN 100445566700003

PROFORMA INVOICE
Invoice No: ECS-PI-7734    Date: July 2, 2026

Item      Description                        Qty  UOM  Unit Rate  Value
CHK-BRST  Chicken breast chilled 1kg pack    120  KG       19.25  2310.00
BSM-RICE  Basmati sella rice 1121            40   BAG      89.00  3560.00
MZR-CHS   Mozzarella cheese 2kg block        30   KG       23.90   717.00
OLV-OIL5  Olive oil EV 5L tin                24   CAN      80.50  1932.00
TOM-PLM   Plum tomato                        60   KG        6.10   366.00
                                             Sub Total            8885.00
                                             VAT 5%                444.25
                                             Grand Total   AED    9329.25

TERMS AND CONDITIONS
Payment terms: 50% advance, balance 15 days
Delivery: next day delivery within Dubai
Validity: prices valid for 14 days from date of this offer
Warranty: replacement for any short or damaged supply within 24 hrs` }
    ];
    samples.forEach(s => {
      const rec = X.extractDoc({ file: s.file, ext: 'txt', text: s.text });
      rec.id = 'd' + (S.recs.length + 1); rec.include = true;
      S.recs.push(rec);
      chips.appendChild(chip(s.file, 'ok', 'sample'));
    });
    drop.classList.add('ok');
    afterLoad();
    $('#evalBtn').click();
  });
})();
