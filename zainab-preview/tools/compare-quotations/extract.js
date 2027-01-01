/* Quotation & Invoice extraction engine — runs entirely in the browser.
   readFiles()  : PDF (text + scanned/OCR), Excel, CSV, Word, ZIP, images, plain text
   extractDoc() : one parsed quotation/invoice record out of text + optional sheet rows
*/
window.QX = (function () {
  'use strict';

  /* ------------------------------------------------------------------ utils */
  const MONTHS = { jan:1, feb:2, mar:3, apr:4, may:5, jun:6, jul:7, aug:8, sep:9, oct:10, nov:11, dec:12 };
  const MON_NAMES = ['','January','February','March','April','May','June','July','August','September','October','November','December'];

  const CURRENCIES = {
    AED:['AED','DHS','DHS.','DIRHAM','DIRHAMS','د.إ'], USD:['USD','US$','$','USD.','DOLLAR','DOLLARS'],
    EUR:['EUR','€','EURO','EUROS'], GBP:['GBP','£','POUND','STERLING'], INR:['INR','₹','RS.','RS','RUPEE','RUPEES'],
    SAR:['SAR','SR','RIYAL'], QAR:['QAR','QR'], OMR:['OMR','RO','R.O.','RIAL'], KWD:['KWD','KD'],
    BHD:['BHD','BD'], PKR:['PKR'], CNY:['CNY','RMB','¥'], JPY:['JPY'], CAD:['CAD'], AUD:['AUD'], SGD:['SGD'], CHF:['CHF'], ZAR:['ZAR'], TRY:['TRY']
  };
  // Indicative rates → 1 unit of currency in AED. User-editable in the UI.
  const FX_AED = { AED:1, USD:3.6725, EUR:3.99, GBP:4.66, INR:0.0425, SAR:0.979, QAR:1.009, OMR:9.54, KWD:11.95,
                   BHD:9.74, PKR:0.0131, CNY:0.505, JPY:0.0235, CAD:2.66, AUD:2.39, SGD:2.72, CHF:4.16, ZAR:0.20, TRY:0.10 };

  const LEGAL = /\b(l\.?l\.?c|f\.?z\.?(?:c|e|co)?|d\.?m\.?c\.?c|s\.?p\.?c|w\.?l\.?l|ltd|limited|inc\.?|corp(?:oration)?|pvt|private|p\.?l\.?c|gmbh|s\.?a\.?r\.?l|b\.?v|co\.?|company|est(?:ablishment)?|trading|traders|general|contracting|industries|industrial|enterprises|technolog|solutions|services|systems|group|international|foodstuff|catering|restaurant|kitchen|supplies|supplier|equipment|electricals?|electronics?|engineering|associates|holdings)\b/i;
  const NOT_VENDOR = /\b(quotation|quote|invoice|proforma|tax invoice|purchase order|delivery note|statement|proposal|price list|rate card|estimate|offer letter|bill to|billed to|ship to|sold to|customer|client|buyer|consignee|attention|attn|kind attn|subject|date|ref|page|tel|fax|mobile|p\.?o\.?\s*box|email|e-mail|website|trn|vat reg|address|terms|dear|greetings|thank)\b/i;
  const DOCTYPES = [
    ['Proforma Invoice', /\bproforma\s*(invoice)?\b|\bpro-?forma\b/i, 3],
    ['Tax Invoice',      /\btax\s*invoice\b/i, 4],
    ['Invoice',          /\binvoice\b/i, 2],
    ['Purchase Order',   /\bpurchase\s*order\b|\bp\.?o\.?\s*(no|number|#)/i, 3],
    ['Quotation',        /\bquotation\b|\bquote\b|\bofferte?\b|\bestimate\b|\bproposal\b|\bbid\b|\brate\s*(card|list)\b|\bprice\s*list\b|\bmenu\b/i, 3]
  ];

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));
  const extOf = n => (String(n).split('.').pop() || '').toLowerCase();
  const clean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

  /* "1,234.56" "1.234,56" "40,200" "18.50" all land on the right value: a separator
     followed by exactly 3 digits is a thousands separator unless it is the only one
     and the number starts with 0. */
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (v == null) return null;
    let s = String(v).trim();
    if (!s) return null;
    const neg = /^\(.*\)$/.test(s) || /^-/.test(s);
    s = s.replace(/[()]/g, '').replace(/[^0-9.,]/g, '');
    if (!/\d/.test(s)) return null;
    const seps = s.replace(/[0-9]/g, '');
    const parts = s.split(/[.,]/);
    let intPart = parts.join(''), decPart = '';
    if (seps) {
      const last = seps[seps.length - 1];
      const tail = parts[parts.length - 1];
      const mixed = new Set(seps).size > 1;
      let isDecimal;
      if (mixed) isDecimal = true;                            // both separators used → the last one is the decimal
      else if (seps.length > 1) isDecimal = false;            // 1.234.567 → all thousands
      else if (tail.length === 3) isDecimal = (last === '.' && parts[0] === '0');
      else isDecimal = tail.length > 0 && tail.length < 3;
      if (isDecimal) { decPart = tail; intPart = parts.slice(0, -1).join(''); }
    }
    const n = parseFloat((intPart || '0') + (decPart ? '.' + decPart : ''));
    if (!isFinite(n) || Math.abs(n) > 1e12) return null;
    return neg ? -Math.abs(n) : n;
  }

  const yr4 = y => { y = +y; return y < 100 ? (y < 70 ? 2000 + y : 1900 + y) : y; };
  function mk(y, m, d) {
    if (!(y >= 1990 && y <= 2100) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return null;
    const p = n => String(n).padStart(2, '0');
    return { y, m, d, iso: `${y}-${p(m)}-${p(d)}`, label: `${p(d)} ${MON_NAMES[m].slice(0,3)} ${y}`, month: MON_NAMES[m] };
  }

  function parseDate(s) {
    if (!s) return null;
    if (s instanceof Date && !isNaN(s)) return mk(s.getFullYear(), s.getMonth() + 1, s.getDate());
    s = String(s);
    let m;
    if ((m = s.match(/\b(20\d{2}|19\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/))) return mk(+m[1], +m[2], +m[3]);
    if ((m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\s\-/.,]{0,3}([A-Za-z]{3,9})[\s\-/.,]{0,3}(\d{2,4})\b/))) {
      const mo = MONTHS[m[2].slice(0, 3).toLowerCase()];
      if (mo) return mk(yr4(m[3]), mo, +m[1]);
    }
    if ((m = s.match(/\b([A-Za-z]{3,9})[\s\-/.]{0,3}(\d{1,2})(?:st|nd|rd|th)?[\s,\-/.]{0,3}(\d{2,4})\b/))) {
      const mo = MONTHS[m[1].slice(0, 3).toLowerCase()];
      if (mo) return mk(yr4(m[3]), mo, +m[2]);
    }
    if ((m = s.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/))) {
      const a = +m[1], b = +m[2], y = yr4(m[3]);
      if (a > 12 && b <= 12) return mk(y, b, a);
      if (b > 12 && a <= 12) return mk(y, a, b);
      return mk(y, b, a);                       // day-first (UAE / India convention)
    }
    return null;
  }

  /* -------------------------------------------------------------- file input */
  const OCR_LANG = 'eng';
  let tessPromise = null;
  function loadScript(src) {
    return new Promise((res, rej) => {
      if ([...document.scripts].some(s => s.src === src)) return res();
      const el = document.createElement('script');
      el.src = src; el.onload = res; el.onerror = () => rej(new Error('Could not load ' + src));
      document.head.appendChild(el);
    });
  }
  function tesseract() {
    if (!tessPromise) tessPromise = loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
    return tessPromise;
  }

  async function ocrCanvas(canvas, onNote) {
    await tesseract();
    onNote && onNote('OCR…');
    const r = await window.Tesseract.recognize(canvas, OCR_LANG);
    return (r && r.data && r.data.text) || '';
  }

  /* Rebuild reading-order lines from pdf.js text items (keeps column spacing). */
  function pdfLines(items) {
    const rows = new Map();
    items.forEach(it => {
      const str = it.str;
      if (!str || !str.trim()) return;
      const y = Math.round(it.transform[5] / 3) * 3;
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push({ x: it.transform[4], s: str, w: it.width || 0 });
    });
    return [...rows.keys()].sort((a, b) => b - a).map(y => {
      const cells = rows.get(y).sort((a, b) => a.x - b.x);
      let out = '', prevEnd = null;
      cells.forEach(c => {
        if (prevEnd != null) {
          const gap = c.x - prevEnd;
          out += gap > 14 ? '   ' : (gap > 1.2 ? ' ' : '');
        }
        out += c.s;
        prevEnd = c.x + c.w;
      });
      return out.replace(/\s+$/, '');
    }).filter(l => l.trim());
  }

  async function readPdf(buf, name, opts, onNote) {
    const pdfjs = window.pdfjsLib;
    if (!pdfjs) throw new Error('PDF engine not loaded');
    let doc;
    try {
      doc = await pdfjs.getDocument({ data: buf, password: opts.password || '' }).promise;
    } catch (e) {
      if (e && (e.name === 'PasswordException' || /password/i.test(e.message || ''))) {
        const pw = window.prompt(`"${name}" is password protected. Enter the PDF password:`);
        if (pw == null) throw new Error('Password required');
        doc = await pdfjs.getDocument({ data: buf, password: pw }).promise;
      } else throw e;
    }
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
      onNote && onNote(`page ${p}/${doc.numPages}`);
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      let txt = pdfLines(tc.items).join('\n');
      if (txt.replace(/\s/g, '').length < 60 && opts.ocr !== false) {      // scanned page → OCR
        const vp = page.getViewport({ scale: 2 });
        const cv = document.createElement('canvas');
        cv.width = vp.width; cv.height = vp.height;
        await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        txt = await ocrCanvas(cv, onNote);
        pages.push({ text: txt, ocr: true });
        cv.width = cv.height = 0;
        continue;
      }
      pages.push({ text: txt, ocr: false });
    }
    return { text: pages.map(p => p.text).join('\n'), ocr: pages.some(p => p.ocr), pageCount: doc.numPages };
  }

  function sheetsFromWorkbook(wb) {
    return wb.SheetNames.map(nm => ({
      name: nm,
      rows: window.XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1, raw: false, defval: '', blankrows: false })
        .map(r => r.map(c => clean(c)))
    })).filter(s => s.rows.length);
  }
  const rowsToText = rows => rows.map(r => r.filter(c => c !== '').join('   ')).filter(l => l.trim()).join('\n');

  /* Reads one File → array of raw documents (a ZIP yields many). */
  async function readOne(file, opts, onNote, depth) {
    depth = depth || 0;
    const ext = extOf(file.name);
    const out = [];
    const base = { file: file.name, size: file.size, ext };

    if (ext === 'zip') {
      if (depth > 2) return out;
      if (!window.JSZip) throw new Error('ZIP engine not loaded');
      const zip = await window.JSZip.loadAsync(file);
      const entries = Object.values(zip.files).filter(e => !e.dir && !/(^|\/)(__MACOSX|\.)/.test(e.name));
      for (const e of entries) {
        if (!/\.(pdf|xlsx?|xlsm|xlsb|csv|tsv|txt|docx?|png|jpe?g|webp|tiff?|bmp|zip)$/i.test(e.name)) continue;
        onNote && onNote(e.name.split('/').pop());
        const blob = await e.async('blob');
        const inner = new File([blob], e.name.split('/').pop(), { type: blob.type });
        const got = await readOne(inner, opts, onNote, depth + 1).catch(err => [{ ...base, file: e.name, error: err.message }]);
        got.forEach(g => { g.from = file.name; g.file = e.name.split('/').pop(); out.push(g); });
      }
      if (!out.length) throw new Error('No readable documents inside the ZIP');
      return out;
    }

    if (/^(xlsx|xls|xlsm|xlsb|ods)$/.test(ext)) {
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
      const sheets = sheetsFromWorkbook(wb);
      if (opts.sheetPerDoc && sheets.length > 1) {
        sheets.forEach(s => out.push({ ...base, sheet: s.name, rows: s.rows, text: rowsToText(s.rows) }));
      } else {
        out.push({ ...base, rows: sheets.length ? sheets[0].rows : [], sheets,
                   text: sheets.map(s => (sheets.length > 1 ? `# ${s.name}\n` : '') + rowsToText(s.rows)).join('\n') });
      }
      return out;
    }

    if (/^(csv|tsv|txt)$/.test(ext)) {
      const txt = await file.text();
      let rows = [];
      try {
        const wb = window.XLSX.read(txt, { type: 'string', raw: false });
        rows = sheetsFromWorkbook(wb)[0] ? sheetsFromWorkbook(wb)[0].rows : [];
      } catch (e) { /* plain text */ }
      out.push({ ...base, rows, text: rows.length ? rowsToText(rows) : txt });
      return out;
    }

    if (ext === 'pdf') {
      const r = await readPdf(await file.arrayBuffer(), file.name, opts, onNote);
      out.push({ ...base, text: r.text, ocr: r.ocr, pageCount: r.pageCount });
      return out;
    }

    if (ext === 'docx') {
      if (!window.mammoth) throw new Error('Word engine not loaded');
      const r = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      out.push({ ...base, text: r.value || '' });
      return out;
    }

    if (ext === 'doc' || ext === 'rtf') {                        // legacy binary — salvage readable runs
      const raw = new TextDecoder('latin1').decode(await file.arrayBuffer());
      const txt = raw.replace(/[^\x09\x0a\x0d\x20-\x7e]+/g, '\n').split('\n')
        .map(l => l.trim()).filter(l => l.length > 3 && /[A-Za-z]{3}/.test(l)).join('\n');
      if (txt.replace(/\s/g, '').length < 40) throw new Error('Legacy .doc could not be read — re-save as .docx or PDF');
      out.push({ ...base, text: txt, lossy: true });
      return out;
    }

    if (/^(png|jpe?g|webp|tiff?|bmp|gif)$/.test(ext)) {
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
        const sc = Math.min(2200 / Math.max(img.width, img.height), 2) || 1;
        const cv = document.createElement('canvas');
        cv.width = img.width * sc; cv.height = img.height * sc;
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        out.push({ ...base, text: await ocrCanvas(cv, onNote), ocr: true });
      } finally { URL.revokeObjectURL(url); }
      return out;
    }

    throw new Error('Unsupported file type: .' + ext);
  }

  /* --------------------------------------------------------- field extraction */
  function detectCurrency(text) {
    const up = ' ' + text.toUpperCase() + ' ';
    let best = null, bestN = 0;
    for (const code in CURRENCIES) {
      let n = 0;
      CURRENCIES[code].forEach(tok => {
        const t = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = /^[A-Z]/.test(tok) ? new RegExp('\\b' + t + '\\b', 'g') : new RegExp(t, 'g');
        n += (up.match(re) || []).length;
      });
      if (n > bestN) { bestN = n; best = code; }
    }
    return bestN ? best : null;
  }

  /* Many proposals never put the supplier in the letterhead — but they name themselves
     half a dozen times in the body. The most-repeated company-shaped phrase wins. */
  const COMPANY_WORD = /\b(catering|foodstuff|restaurant|kitchen|trading|traders|general|contracting|construction|industries|industrial|enterprises|technolog\w*|solutions|services|systems|supplies|equipment|electric\w*|electronics?|engineering|logistics|transport|group|international|holdings|hotel|resorts?|l\.?l\.?c|f\.?z\.?[ce]o?|dmcc|w\.?l\.?l|ltd|limited|est|company)\b/i;
  function frequentCompany(text) {
    const counts = new Map();
    const re = /\b([A-Z][A-Za-z&.+\-]{1,}(?:\s+(?:&|\+|and|[A-Z][A-Za-z&.+\-]{1,})){1,4})\b/g;
    let m;
    while ((m = re.exec(text))) {
      const p = clean(m[1]).replace(/[.,;:]+$/, '');
      if (p.length < 7 || p.length > 62) continue;
      if (!COMPANY_WORD.test(p) || NOT_VENDOR.test(p)) continue;
      counts.set(p, (counts.get(p) || 0) + 1);
    }
    let best = null, bn = 0;
    counts.forEach((n, p) => { if (n > bn || (n === bn && best && p.length > best.length)) { bn = n; best = p; } });
    return bn >= 3 ? best : '';
  }

  function pickVendor(lines, fileName, text) {
    const head = lines.slice(0, 26);
    let bestS = -99, best = null, blockPenalty = 0;
    head.forEach((raw, i) => {
      const l = clean(raw).replace(/^[|#>*\-\s]+/, '');
      if (/^(to|bill\s*to|billed\s*to|ship\s*to|sold\s*to|customer|client|buyer|consignee|m\/s)\b/i.test(l)) blockPenalty = 4;
      else if (blockPenalty > 0) blockPenalty--;
      if (l.length < 4 || l.length > 90) return;
      if (!/[A-Za-z]{3}/.test(l)) return;
      let s = 0;
      if (LEGAL.test(l)) s += 6;
      if (i < 8) s += 4 - Math.floor(i / 2);
      const letters = l.replace(/[^A-Za-z]/g, '');
      if (letters && letters === letters.toUpperCase()) s += 2;
      if (/^[A-Z][a-z]+(\s+[A-Z&][A-Za-z.&]*)+$/.test(l)) s += 2;
      if (NOT_VENDOR.test(l)) s -= 7;
      if (/\d{4,}/.test(l)) s -= 3;
      if ((l.match(/\d/g) || []).length > l.length * 0.3) s -= 4;
      if (/@|www\.|http/i.test(l)) s -= 2;
      if (blockPenalty > 0) s -= 6;
      if (s > bestS) { bestS = s; best = l; }
    });
    if (best && bestS >= 10) return clean(best.replace(/\s*[|:]\s*$/, ''));

    const explicit = text.match(/^\s*(?:from|supplier|vendor|seller|company\s*name)\s*[:\-]\s*(.{3,80})$/im);
    if (explicit) return clean(explicit[1]);
    const freq = frequentCompany(text);
    if (freq) return freq;
    if (best && bestS >= 4) return clean(best.replace(/\s*[|:]\s*$/, ''));
    const mail = text.match(/@([a-z0-9-]+)\.(?:com|ae|net|org|co|io|biz|info|om|sa|in|qa|bh|kw)\b/i);
    if (mail && !/gmail|yahoo|hotmail|outlook|icloud|live|aol/i.test(mail[1])) {
      return mail[1].replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    }
    if (best) return clean(best);
    return clean(fileName.replace(/\.[^.]+$/, '').replace(/[_\-]+/g, ' ').replace(/\b(quote|quotation|invoice|final|new|copy|scan|\d{2,})\b/gi, '')) || fileName;
  }

  const vendorKey = v => clean(v).toUpperCase()
    .replace(/\b(L\.?L\.?C|F\.?Z\.?[CE]|DMCC|W\.?L\.?L|LTD|LIMITED|INC|CORP|PVT|CO|COMPANY|EST|ESTABLISHMENT|TRADING|GENERAL|THE)\b/g, '')
    .replace(/[^A-Z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

  /* A label only counts when it starts its own line (bullets and numbering allowed) —
     otherwise "…prepayment is received" gets read as the payment terms. */
  function labelValue(text, labelSrc, maxLen) {
    const re = new RegExp('^[\\s•\\u2022*\\-–]{0,4}(?:\\d{1,2}[.)]\\s*)?(?:' + labelSrc + ')\\s*[:\\-–—]?\\s*(\\S.*)$', 'im');
    const m = text.match(re);
    if (!m) return '';
    const v = clean(m[1]).replace(/\s{3,}.*$/, '').replace(/^[:\-–—.\s|]+/, '');
    return v.length >= 2 ? v.slice(0, maxLen || 140) : '';
  }
  function sentenceWith(text, kwRe, maxLen, strongRe, badRe, strongOnly) {
    const sents = text.replace(/\r?\n/g, ' ').split(/(?<=[.;:])\s+|[••]/).map(clean)
      .filter(s => s.length > 14 && s.length < 320 && !/@/.test(s) && !CONTACT_LINE.test(s));
    let best = '', bestS = 0;
    for (const s of sents) {
      if (badRe && badRe.test(s)) continue;
      let sc = kwRe.test(s) ? 1 : 0;
      if (!sc) continue;
      if (strongRe && strongRe.test(s)) sc += 2;
      if (sc > bestS) { bestS = sc; best = s; }
      if (bestS === 3) break;
    }
    // never invent a term: the strong signal must open the sentence, not appear in passing
    if (strongOnly && (bestS < 3 || !strongRe.test(best.slice(0, 60)))) return '';
    return best ? best.slice(0, maxLen || 200) : '';
  }

  function afterLabel(text, labelRe, maxLen) {
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(labelRe);
      if (!m) continue;
      let rest = clean(lines[i].slice(m.index + m[0].length)).replace(/^[:\-–—.\s|]+/, '');
      if (rest.length < 2 && lines[i + 1]) rest = clean(lines[i + 1]);
      rest = rest.replace(/\s{3,}.*$/, '').trim();
      if (rest.length >= 2) return rest.slice(0, maxLen || 120);
    }
    return '';
  }

  function findRef(text) {
    const pats = [
      /\b(?:quotation|quote|offer|proforma|invoice|tax\s*invoice|bill|document|order|p\.?o\.?|reference|ref)\s*(?:no\.?|number|nr\.?|#|id)\s*[:.\-#]?\s*([A-Za-z0-9][A-Za-z0-9\/\-_.]{2,24})/i,
      /\b(?:quotation|quote|invoice|ref(?:erence)?)\s*[:#]\s*([A-Za-z0-9][A-Za-z0-9\/\-_.]{2,24})/i,
      /\b((?:QT|QTN|QUO|INV|PI|PO|EST|OFR|Q)[\/\-]?\d{2,}[A-Za-z0-9\/\-]*)\b/
    ];
    for (const p of pats) {
      const m = text.match(p);
      if (m && /\d/.test(m[1])) return m[1].replace(/[.,;:]$/, '');
    }
    return '';
  }

  function findDate(text) {
    const keyed = text.match(/\b(?:quotation\s*date|invoice\s*date|date\s*of\s*issue|issue\s*date|dated|date)\s*[:.\-]?\s*([^\n]{4,32})/i);
    if (keyed) { const d = parseDate(keyed[1]); if (d) return d; }
    const lines = text.split(/\r?\n/).slice(0, 45);
    for (const l of lines) { const d = parseDate(l); if (d) return d; }
    const d = parseDate(text);
    return d || null;
  }

  /* Phone numbers, box numbers, TRNs and IBANs are the main source of nonsense prices. */
  const CONTACT_LINE = /(\+\s?\d{1,3}[\s\-()]?\d)|\b(tel|telephone|phone|mob(?:ile)?|fax|whats\s?app|contact\s*(?:no|number|person)?|p\.?\s?o\.?\s*box|trn|tax\s*reg\w*|vat\s*(?:reg|no)|iban|swift|a\/c\s*no|account\s*(?:no|number)|licen[cs]e\s*(?:no|number)|www\.|http)\b/i;

  const TOTAL_PATS = [
    [/\b(grand\s*total|total\s*payable|amount\s*payable|net\s*payable|total\s*due|balance\s*due|total\s*amount\s*(?:due|payable)|total\s*(?:incl|inc|including)[^\n]{0,18}(?:vat|tax))\b/i, 5],
    [/\b(total\s*amount|net\s*(?:total|amount)|invoice\s*total|order\s*total|final\s*total)\b/i, 4],
    [/\b(total)\b/i, 2]
  ];
  function lastNumOn(line) {
    const nums = line.match(/-?\(?\d[\d,.]*\d\)?|\b\d\b/g);
    if (!nums) return null;
    for (let i = nums.length - 1; i >= 0; i--) {
      const n = num(nums[i]);
      if (n != null && Math.abs(n) < 1e10) return n;
    }
    return null;
  }

  function findTotals(text) {
    const lines = text.split(/\r?\n/);
    let grand = null, gScore = 0, sub = null, vat = null, vatRate = null;
    lines.forEach(l => {
      if (!/\d/.test(l)) return;
      if (CONTACT_LINE.test(l)) return;
      if (/\b(sub\s*-?\s*total|total\s*before|net\s*of\s*(?:vat|tax)|taxable\s*(?:amount|value))\b/i.test(l)) {
        const n = lastNumOn(l); if (n != null && sub == null) sub = n;
      }
      if (/\b(v\.?a\.?t\.?|tax|gst|s\.?t\.?)\b/i.test(l) && !/invoice|trn|reg/i.test(l) && !parseDate(l)) {
        const n = lastNumOn(l);
        const r = l.match(/(\d{1,2}(?:\.\d)?)\s*%/);
        if (r && vatRate == null) vatRate = +r[1];
        const yearish = n != null && Number.isInteger(n) && n >= 1990 && n <= 2100;
        if (n != null && vat == null && n !== vatRate && !yearish) vat = n;
      }
      for (const [pat, sc] of TOTAL_PATS) {
        if (pat.test(l)) {
          const n = lastNumOn(l);
          if (n != null && sc >= gScore) { grand = n; gScore = sc; }
          break;
        }
      }
    });
    return { grand, sub, vat, vatRate };
  }

  /* ------------------------------------------------------------- line items */
  const COLPATS = [
    ['partNo',    /^(part\s*(no|#|code)|item\s*(code|no|#)|model(\s*no)?|sku|mpn|art(icle)?\s*(no|code)|catalog(ue)?(\s*no)?|product\s*code|code|ref)\b/i],
    ['desc',      /(descrip|particular|item\s*name|item$|items$|product|material|nomenclature|details|scope|menu|dish|service)/i],
    ['qty',       /^(qty|quantity|nos|no\.?\s*of|units?|pax|persons?|count|pcs)\b/i],
    ['unit',      /^(uom|u\.?o\.?m|unit$|units$|pack|size|measure)\b/i],
    ['unitPrice', /(unit\s*(price|rate|cost)|price\s*\/|rate$|rate\b|price\s*per|per\s*(pax|unit|kg|pc)|selling\s*price|price$)/i],
    ['amount',    /(amount|total|value|net\s*amount|line\s*total|extended)/i]
  ];

  function itemsFromRows(rows) {
    if (!rows || !rows.length) return [];
    let hIdx = -1, map = null, bestHits = 0;
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const cells = rows[i].map(c => clean(c));
      if (cells.filter(c => c).length < 2) continue;
      const m = {}; let hits = 0;
      COLPATS.forEach(([key, re]) => {
        if (m[key] != null) return;
        const j = cells.findIndex((c, k) => c && re.test(c) && !Object.values(m).includes(k));
        if (j >= 0) { m[key] = j; hits++; }
      });
      const priced = m.amount != null || m.unitPrice != null;
      if (hits >= 2 && priced && hits > bestHits) { bestHits = hits; hIdx = i; map = m; }
    }
    if (hIdx < 0) return [];
    const items = [];
    let blanks = 0;
    for (let i = hIdx + 1; i < rows.length; i++) {
      const r = rows[i].map(c => clean(c));
      const joined = r.join(' ').trim();
      if (!joined) { if (++blanks >= 4) break; continue; }
      blanks = 0;
      if (/^(grand\s*)?(sub\s*-?)?total\b|^v\.?a\.?t\b|^discount\b|^terms?\b|^notes?\b|^thank/i.test(joined)) continue;
      const get = k => (map[k] != null ? r[map[k]] : '');
      const desc = clean(get('desc')) || clean(r.find((c, j) => c && j !== map.partNo && !/^[\d.,%]+$/.test(c)) || '');
      const amount = num(get('amount'));
      const unitPrice = num(get('unitPrice'));
      const qty = num(get('qty'));
      if (!desc && amount == null && unitPrice == null) continue;
      if (amount == null && unitPrice == null) continue;
      items.push({
        partNo: clean(get('partNo')) || guessPart(desc),
        desc: desc.slice(0, 180),
        qty, unit: clean(get('unit')),
        unitPrice: unitPrice != null ? unitPrice : (amount != null && qty ? amount / qty : null),
        amount: amount != null ? amount : (unitPrice != null && qty ? unitPrice * qty : unitPrice)
      });
    }
    return items;
  }

  const PART_RE = /\b[A-Z0-9]{2,}(?:[-/.][A-Z0-9]{1,}){1,}\b/;
  function guessPart(s) {
    if (!s) return '';
    const m = String(s).toUpperCase().match(PART_RE);
    if (!m) return '';
    const v = m[0];
    if (/^\d+[./-]\d+$/.test(v)) return '';                 // a fraction / date fragment
    if (parseDate(v)) return '';
    return v;
  }

  function itemsFromText(text) {
    const items = [];
    text.split(/\r?\n/).forEach(raw => {
      const l = raw.replace(/\s+$/, '');
      if (!l || l.length < 6) return;
      if (/\b(grand\s*total|sub\s*-?total|total|v\.?a\.?t|discount|balance|amount\s*in\s*words|terms|page\s*\d)\b/i.test(l)) return;
      if (CONTACT_LINE.test(l)) return;
      const trail = l.match(/((?:\s{1,}(?:[A-Z]{1,4}\s*)?-?\(?\d[\d,]*(?:\.\d{1,3})?\)?){2,6})\s*$/);
      if (!trail) return;
      const desc = clean(l.slice(0, l.length - trail[0].length)).replace(/^\d{1,3}[).\-]\s*/, '');
      if (desc.replace(/[^A-Za-z]/g, '').length < 3) return;
      const nums = trail[1].trim().split(/\s{1,}/).map(num).filter(n => n != null);
      if (nums.length < 2) return;
      const amount = nums[nums.length - 1];
      let unitPrice = nums[nums.length - 2], qty = nums.length >= 3 ? nums[nums.length - 3] : null;
      if (qty == null && unitPrice && amount && unitPrice !== amount) {
        const q = amount / unitPrice;
        if (q > 0 && Math.abs(q - Math.round(q)) < 0.02 && q < 100000) qty = Math.round(q);
      }
      if (unitPrice && amount && qty && Math.abs(unitPrice * qty - amount) > Math.max(1, amount * 0.05)) {
        if (Math.abs(nums[0] * unitPrice - amount) < Math.max(1, amount * 0.05)) qty = nums[0];
      }
      items.push({ partNo: guessPart(desc) || guessPart(l), desc: desc.slice(0, 180), qty, unit: '', unitPrice, amount });
    });
    return items;
  }

  /* ---------------------------------------------------- terms and conditions */
  const TC_START = /\b(terms\s*(?:&|and)\s*conditions|terms\s*of\s*(?:sale|business|payment)|general\s*conditions|^\s*terms\s*:|conditions\s*:|note\s*s?\s*:)/i;
  const TC_END = /^(thank(ing)? you|best regards|regards|yours (faithfully|sincerely)|for\s+[A-Z].{2,}|authoris?zed signator|signature|prepared by|page \d+)/i;

  function extractTerms(text) {
    const lines = text.split(/\r?\n/);
    let start = -1;
    for (let i = 0; i < lines.length; i++) if (TC_START.test(lines[i])) { start = i; break; }
    let block = '';
    if (start >= 0) {
      const out = [];
      for (let i = start; i < Math.min(lines.length, start + 45); i++) {
        const l = clean(lines[i]);
        if (i > start && TC_END.test(l)) break;
        if (l) out.push(l);
      }
      block = out.join('\n');
    }
    const pay = labelValue(text, 'payment\\s*terms?|terms\\s*of\\s*payment|payment|mode\\s*of\\s*payment', 160)
      || (text.match(/\b(\d{1,3})\s*days?\s*(?:credit|from|net|pdc)/i) || [])[0]
      || (text.match(/\b(100|50|30|25|20|10)\s*%\s*(advance|down\s*payment|on\s*order|upfront)/i) || [])[0]
      || (text.match(/\b(advance\s*payment|cash\s*on\s*delivery|c\.?o\.?d\.?|letter\s*of\s*credit|l\.?c\s*at\s*sight|net\s*\d{1,3})\b/i) || [])[0]
      || sentenceWith(text, /\b(paid|payable|payment|advance|prepayment|credit\s*(?:terms|days)|deposit)\b/i, 220,
        /\b(payment\s*terms?|paid\s*in\s*full|must\s*be\s*paid|shall\s*be\s*paid|payable\s*(?:on|within|in)|prepayment|advance\s*payment|credit\s*(?:terms|days)|net\s*\d{1,3}\s*days)\b/i,
        /\bcancel\w*|refund|penalt/i, true);
    const del = labelValue(text, 'delivery\\s*(?:time|period|terms|schedule|date)?|lead\\s*time|dispatch|shipment|completion\\s*time|installation', 160)
      || (text.match(/\b(\d{1,3}\s*[-–to]{1,3}\s*\d{0,3}\s*(?:working\s*)?(?:days?|weeks?|months?))\b/i) || [])[0]
      || sentenceWith(text, /\b(deliver\w*|lead\s*time|dispatch\w*|shipment|installed?|installation)\b/i, 220,
        /\b(delivery\s*(?:time|period|date|within|will|shall)|lead\s*time|will\s*be\s*deliver\w*|deliver\w*\s*within|dispatch\w*\s*within)\b/i,
        /\bcancel\w*|mobilization\s*fee|not\s*be\s*released/i, true);
    const val = labelValue(text, 'validity|valid\\s*(?:until|till|for|upto|up\\s*to)?|offer\\s*valid|quotation\\s*valid|expiry|expires?|price\\s*hold', 140)
      || sentenceWith(text, /\bvalid\w*\s+(?:for|until|till|up\s*to)\b|\bexpir\w+\b|\bprice\s*hold\b/i, 200);
    const war = labelValue(text, 'warranty|guarantee|guaranty', 140)
      || sentenceWith(text, /\bwarrant\w+\b|\bguarantee\w*\b/i, 200);
    const inco = (text.match(/\b(EXW|FOB|CIF|CFR|CPT|CIP|DAP|DDP|DPU|FCA|FAS)\b(?:\s+[A-Z][A-Za-z]+)?/) || [])[0] || '';
    return { block, pay: clean(pay), del: clean(del), val: clean(val), war: clean(war), inco: clean(inco) };
  }

  function daysIn(s) {
    if (!s) return null;
    const m = String(s).match(/(\d{1,3})\s*(?:-|–|to)?\s*(\d{1,3})?\s*(working\s*)?(day|week|month)/i);
    if (!m) return null;
    const base = m[2] ? (+m[1] + +m[2]) / 2 : +m[1];
    const mult = /week/i.test(m[4]) ? 7 : (/month/i.test(m[4]) ? 30 : 1);
    return Math.round(base * mult);
  }
  function creditDays(s) {
    if (!s) return null;
    if (/\b(100\s*%\s*advance|advance\s*100|full\s*advance|prepay|proforma\s*basis)\b/i.test(s)) return 0;
    if (/\b(c\.?o\.?d\.?|cash\s*on\s*delivery|cash\s*against\s*delivery|immediate|on\s*delivery)\b/i.test(s)) return 0;
    const m = String(s).match(/\b(?:net\s*)?(\d{1,3})\s*days?\b/i);
    if (m) return +m[1];
    if (/\bl\.?c\b/i.test(s)) return 45;
    return null;
  }
  function advancePct(s) {
    const t = String(s || '');
    const m = t.match(/\b(\d{1,3})\s*%\s*(?:advance|down|upfront|on\s*order|with\s*order)/i);
    if (m) return +m[1];
    if (/\b(100\s*%\s*advance|full\s*advance|in\s*full\s*in\s*advance|prepayment|paid\s*in\s*advance|payable\s*in\s*advance)\b/i.test(t)) return 100;
    return null;
  }

  /* ------------------------------------------------ company identity block */
  function extractContact(text) {
    const uniq = a => [...new Set(a.filter(Boolean))];
    const emails = uniq((text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [])
      .map(e => e.toLowerCase().replace(/[.,;]$/, '')));
    const phones = uniq((text.match(/(?:\+\s?\d{1,3}[\s\-().]{0,2})?(?:\(?\d{1,4}\)?[\s\-.]?){2,5}\d{3,4}/g) || [])
      .map(p => clean(p))
      .filter(p => {
        const d = p.replace(/\D/g, '');
        return d.length >= 8 && d.length <= 15 && /[\s\-()+]/.test(p) && !parseDate(p);
      })).slice(0, 4);
    const site = (text.match(/\b(?:https?:\/\/)?(?:www\.)[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/\S*)?/i) || [])[0] || '';
    const trn = (text.match(/\b(?:trn|tax\s*reg(?:istration)?(?:\s*(?:no|number))?|vat\s*(?:reg(?:istration)?\s*)?(?:no|number))\s*[:.#\-]?\s*(\d[\d\s-]{8,20})/i) || [])[1] || '';
    // the "no/number" is mandatory here — without it "credit" and "crockery" match
    let lic = (text.match(/\b(?:trade\s*licen[cs]e|licen[cs]e|c\.?\s?r\.?)\s*(?:no\.?|number)\s*[:.#\-]?\s*([A-Z0-9][A-Z0-9\-\/]{3,18})/i) || [])[1] || '';
    if (!/\d/.test(lic)) lic = '';
    let person = clean(labelValue(text, 'attn|kind\\s*attn|attention|contact\\s*person|prepared\\s*by|sales\\s*(?:executive|manager|person)|account\\s*manager|for\\s*enquiries', 70));
    if (/@|\d{4,}|www\./.test(person) || person.length < 3) person = '';
    let addr = clean(labelValue(text, 'address|office\\s*address|registered\\s*address', 140));
    if (!addr) {
      const m = text.match(/^[^\n]{0,60}\b(?:P\.?\s?O\.?\s*Box[^\n]{0,90}|(?:office|shop|building|street|road|st\.|rd\.|industrial|zone|area)[^\n]{0,80})$/im);
      if (m) addr = clean(m[0]);
    }
    return {
      email: emails[0] || '', emails: emails.slice(0, 4),
      phone: phones[0] || '', phones,
      site: clean(site), trn: clean(trn), licence: clean(lic), person, address: addr
    };
  }

  /* ----------------------------------------------------------- one record */
  function extractDoc(doc) {
    const text = doc.text || '';
    const lines = text.split(/\r?\n/).map(l => l.replace(/\s+$/, '')).filter(l => l.trim());
    let type = 'Document', tScore = 0;
    const head = text.slice(0, 2500);
    DOCTYPES.forEach(([nm, re, sc]) => { if (re.test(head) && sc > tScore) { tScore = sc; type = nm; } });
    if (tScore === 0) DOCTYPES.forEach(([nm, re, sc]) => { if (re.test(text) && sc > tScore) { tScore = sc; type = nm; } });

    const vendor = pickVendor(lines, doc.file, text);
    const date = findDate(text);
    const cur = detectCurrency(text) || 'AED';
    const t = findTotals(text);
    const terms = extractTerms(text);
    let items = itemsFromRows(doc.rows);
    if (items.length < 1) items = itemsFromText(text);
    items = items.filter(i => (i.amount != null || i.unitPrice != null)).slice(0, 500);

    const itemsSum = items.reduce((a, i) => a + (i.amount || 0), 0);
    let grand = t.grand;
    // a "total" 50× bigger than the lines it is supposed to add up is an id/phone, not money
    if (grand != null && itemsSum > 0 && (grand > itemsSum * 50 || grand < itemsSum / 50)) grand = null;
    if (grand == null && itemsSum > 0) grand = t.vat ? itemsSum + t.vat : itemsSum;
    let sub = t.sub != null ? t.sub : (itemsSum > 0 ? itemsSum : null);
    if (sub != null && grand != null && sub > grand * 1.5) sub = itemsSum > 0 ? itemsSum : null;

    const explicitParts = [];
    const pr = /\b(?:part|item|model|sku|mpn|catalog(?:ue)?|product)\s*(?:no\.?|number|code|#)\s*[:.\-]?\s*([A-Za-z0-9][A-Za-z0-9\-/.]{2,24})/gi;
    let pm; while ((pm = pr.exec(text)) && explicitParts.length < 80) explicitParts.push(pm[1].toUpperCase());
    const parts = [...new Set(items.map(i => i.partNo).concat(explicitParts).filter(Boolean))];

    const contact = extractContact(text);
    const trn = contact.trn;

    const filled = [vendor, date, grand, terms.pay, terms.del, terms.val, items.length ? 1 : 0, parts.length ? 1 : 0].filter(Boolean).length;
    return {
      file: doc.file, from: doc.from || '', sheet: doc.sheet || '', ext: doc.ext, ocr: !!doc.ocr, lossy: !!doc.lossy,
      pageCount: doc.pageCount || null, type, vendor, vendorKey: vendorKey(vendor),
      ref: findRef(text), date, currency: cur,
      subtotal: sub, vat: t.vat, vatRate: t.vatRate, grand,
      payment: terms.pay, delivery: terms.del, validity: terms.val, warranty: terms.war, incoterm: terms.inco,
      terms: terms.block, trn, contact,
      creditDays: creditDays(terms.pay), leadDays: daysIn(terms.del) , advance: advancePct(terms.pay),
      validUntil: parseDate(terms.val),
      items, parts, itemsSum,
      completeness: Math.round(filled / 8 * 100),
      text
    };
  }

  return {
    readOne, extractDoc, num, parseDate, esc, clean, extOf, vendorKey,
    MONTHS, MON_NAMES, FX_AED, CURRENCIES, guessPart, daysIn, creditDays
  };
})();
