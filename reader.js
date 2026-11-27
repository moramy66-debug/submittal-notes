/* Ramz — PDF reader: prefills request fields from the PDF text layer. Runs on-device only. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var FIELDS = { no: 'fNo', rev: 'fRev', item: 'fItem', proj: 'fProj', cont: 'fCont' };
  var NAMES = { no: 'رقم الطلب', rev: 'Rev', item: 'البند', proj: 'المشروع', cont: 'المقاول' };
  var LABELS = {
    proj: /^(project(\s*(name|title))?|اسم المشروع|المشروع)\s*[:：\-]?$/i,
    cont: /^((main\s*|sub[\s-]*)?contractor(\s*name)?|اسم المقاول|المقاول)\s*[:：\-]?$/i,
    item: /^(submittal\s*(title|description|subject)|description|subject|title|material|item|وصف البند|البند|الوصف|الموضوع|وصف)\s*[:：\-]?$/i,
    no: /^(submittal\s*(no\.?|number|ref\.?)|document\s*(no\.?|number)|ref(erence)?\s*(no\.?)?|رقم الطلب|رقم المستند)\s*[:：\-]?$/i
  };
  var DOCNO = /\bCB[_\-][A-Za-z0-9]+(?:[_\-][A-Za-z0-9]+)*?[_\-]R[_\-]?\d{1,2}\b/i;
  var DOCNO_LOOSE = /\b[A-Z]{2,5}[_\-][A-Za-z0-9]{2,}(?:[_\-][A-Za-z0-9]+){2,}\b/;

  var flagged = {}, srcInfo = {}, lastText = '', lastPages = 0, lastFile = null;

  function norm(s) {
    s = (s || '').normalize('NFKC').replace(/[\u0640\u064B-\u065F]/g, '');
    return s.replace(/\s+/g, ' ').trim();
  }

  /* Some PDFs store Arabic as shaped glyphs in visual (left-to-right) order. Detect and restore logical order. */
  var PRES = /[\uFB50-\uFDFF\uFE70-\uFEFF]/, ARB = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
  function cellText(its) {
    var raw = its.map(function (i) { return i.s; }).join('');
    if (!PRES.test(raw)) return its.map(function (i, k) { return (k && i.x - (its[k - 1].x + its[k - 1].w) > 1.5 ? ' ' : '') + i.s; }).join('');
    var runs = [], cur = null;
    its.forEach(function (i) {
      var a = ARB.test(i.s) || (cur && cur.a && /^\s*$/.test(i.s));
      if (!cur || cur.a !== a) { cur = { a: a, t: [] }; runs.push(cur); }
      cur.t.push(i.s.normalize('NFKC'));
    });
    runs.reverse();
    return runs.map(function (r) { return r.a ? r.t.reverse().join('') : r.t.join(''); }).join('');
  }

  /* group text items into lines of cells */
  function pageLines(items) {
    var rows = [];
    items.forEach(function (it) {
      if (!it.str || (!it.str.trim() && (it.width || 0) >= 8)) return;
      var y = it.transform[5], x = it.transform[4], w = it.width || 0, h = it.height || 8;
      var row = null;
      for (var i = 0; i < rows.length; i++) if (Math.abs(rows[i].y - y) < Math.max(2.5, h * 0.4)) { row = rows[i]; break; }
      if (!row) { row = { y: y, its: [] }; rows.push(row); }
      row.its.push({ s: it.str, x: x, w: w });
    });
    rows.sort(function (a, b) { return b.y - a.y; });
    return rows.map(function (r) {
      r.its.sort(function (a, b) { return a.x - b.x; });
      var cells = [], cur = null;
      r.its.forEach(function (it) {
        if (cur && it.x - (cur.x + cur.w) < 8) { cur.its.push(it); cur.w = it.x + it.w - cur.x; }
        else { cur = { its: [it], x: it.x, w: it.w }; cells.push(cur); }
      });
      return cells.map(function (c) { return { s: norm(cellText(c.its)), x: c.x }; }).filter(function (c) { return c.s; });
    }).filter(function (l) { return l.length; });
  }

  function lineStr(l) { return l.map(function (c) { return c.s; }).join(' | '); }

  function findLabeled(lines, re) {
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      for (var j = 0; j < l.length; j++) {
        var c = l[j].s;
        var m = c.match(/^(.{2,30}?)\s*[:：]\s*(.+)$/);
        if (m && re.test(m[1] + ':') && m[2].length > 1) return { v: m[2], conf: 'high', src: lineStr(l) };
        if (re.test(c)) {
          var others = l.filter(function (o, k) { return k !== j && !isLabelish(o.s); });
          if (others.length) {
            others.sort(function (a, b) { return Math.abs(a.x - l[j].x) - Math.abs(b.x - l[j].x); });
            return { v: others[0].s, conf: 'high', src: lineStr(l) };
          }
          if (lines[i + 1] && lines[i + 1][0] && !isLabelish(lines[i + 1][0].s)) return { v: lines[i + 1][0].s, conf: 'low', src: c + ' ↵ ' + lines[i + 1][0].s };
        }
      }
    }
    return null;
  }
  function isLabelish(s) { return Object.keys(LABELS).some(function (k) { return LABELS[k].test(s); }) || /^[\s:：\-]*$/.test(s); }

  function extract(pages) {
    var all = []; pages.forEach(function (p) { all = all.concat(p); });
    var text = all.map(function (l) { return l.map(function (c) { return c.s; }).join(' '); }).join('\n');
    var out = {};
    var m = text.match(DOCNO) || text.match(DOCNO_LOOSE);
    if (m) out.no = { v: m[0], conf: DOCNO.test(m[0]) ? 'high' : 'low', src: m[0] };
    else { var r = findLabeled(all, LABELS.no); if (r) { r.conf = 'low'; out.no = r; } }
    if (out.no) {
      var rv = out.no.v.match(/[_\-]R[_\-]?(\d{1,2})$/i);
      if (rv) out.rev = { v: rv[1], conf: 'high', src: 'من رقم الطلب' };
    }
    if (!out.rev) {
      var rm = text.match(/\bRev(?:ision)?\.?\s*[:\-]?\s*(\d{1,2}|[A-Z])\b/i);
      if (rm) out.rev = { v: rm[1], conf: 'low', src: rm[0] };
    }
    ['proj', 'cont', 'item'].forEach(function (k) {
      var r = findLabeled(all, LABELS[k]);
      if (r) { r.v = r.v.slice(0, 140); out[k] = r; }
    });
    return { fields: out, text: text };
  }

  /* ---------- UI ---------- */
  function setField(k, r) {
    var el = $(FIELDS[k]);
    el.value = r.v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    flagged[k] = true; markField(k);
  }
  function markField(k) {
    var el = $(FIELDS[k]);
    el.classList.toggle('chk', !!flagged[k]);
  }
  Object.keys(FIELDS).forEach(function (k) {
    var el = $(FIELDS[k]);
    el.addEventListener('input', function (ev) { if (ev.isTrusted && flagged[k]) { flagged[k] = false; markField(k); renderStatus(); } });
  });

  var statusData = null;
  function renderStatus() {
    var box = $('rdBox'); if (!statusData) { box.hidden = true; return; }
    box.hidden = false;
    var h = '<div class="rdhead">' + statusData.head + '</div>';
    Object.keys(FIELDS).forEach(function (k) {
      var r = statusData.fields[k];
      var el = $(FIELDS[k]);
      var cls, tag;
      if (!r) { cls = 'miss'; tag = 'مش لاقيه — اكتبه'; }
      else if (!flagged[k]) { cls = 'ok'; tag = 'اتأكد'; }
      else { cls = r.conf === 'high' ? 'chk' : 'low'; tag = r.conf === 'high' ? 'راجعه' : 'مش متأكد — راجعه'; }
      h += '<div class="rdrow ' + cls + '"><b>' + NAMES[k] + '</b><span class="rdv" dir="auto">' + esc(r ? (flagged[k] || !el.value ? r.v : el.value) : '—') + '</span><em>' + tag + '</em>'
        + (r && r.src && flagged[k] ? '<small dir="auto">المصدر: ' + esc(r.src) + '</small>' : '') + '</div>';
    });
    if (statusData.note) h += '<p class="hint">' + statusData.note + '</p>';
    box.innerHTML = h;
    var ob = $('ocrBtn'); if (ob) ob.hidden = !statusData.scanned;
  }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }

  /* ---------- suggestions (never auto-added) ---------- */
  var SUG = [
    { re: /pump|مضخ|مضخة|booster/i, id: 'pumps', label: 'قدرات المضخات', text: 'مطابقة السعة ومستوى الرفع ومنحنيات الأداء والخصائص الكهربائية لحسابات التصميم المعتمدة مسؤولية المقاول قبل التوريد.' },
    { re: /chiller|\bAHU\b|\bFCU\b|air\s*handling|fan\s*coil|تكييف|مناول/i, label: 'السعات والأداء', text: 'مطابقة السعة التبريدية وتصرفات الهواء والخصائص الكهربائية لحسابات التصميم والمواصفات مسؤولية المقاول قبل التوريد.' },
    { re: /valve|صمام|محبس|strainer/i, label: 'الصمامات', text: 'مطابقة ضغط التشغيل والقطر ونوع الوصلات للمواصفات والتصميم، وتركيب الصمامات في أماكن يسهل الوصول إليها للصيانة.' },
    { re: /\bpipe|piping|\bPPR\b|\bHDPE\b|\bGI\b|مواسير|ماسورة|خطوط/i, label: 'المواسير', text: 'اختبار المواسير بالضغط وفق المواصفات قبل الدفن أو التغطية، وتقديم تقرير الاختبار للاعتماد.' },
    { re: /cable|panel|\bMCC\b|switchgear|كابل|لوحة/i, label: 'الكهرباء', text: 'مطابقة الأحمال وأحجام الكابلات وأجهزة الحماية لحسابات التصميم، والتنسيق مع الاستشاري الكهربائي قبل التركيب.' },
    { re: /fire|sprinkler|hydrant|حريق|رشاش/i, label: 'الحريق', text: 'مطابقة النظام لاشتراطات الدفاع المدني ومتطلبات الـ NFPA المذكورة بالمواصفات، وتقديم الموافقات اللازمة قبل التنفيذ.' },
    { re: /tank|خزان/i, label: 'الخزانات', text: 'مطابقة السعة والأبعاد ومواد التصنيع والملحقات للمواصفات والمخططات المعتمدة قبل التوريد.' }
  ];
  function renderSug(text) {
    var card = $('sugCard'), list = $('sugList'); list.innerHTML = '';
    var hits = SUG.filter(function (s) { return s.re.test(text); });
    card.hidden = !hits.length;
    hits.forEach(function (s) {
      var d = document.createElement('div'); d.className = 'sug';
      d.innerHTML = '<b>' + esc(s.label) + '</b><p dir="rtl">' + esc(s.text) + '</p>';
      var b = document.createElement('button'); b.type = 'button'; b.className = 'sec'; b.textContent = 'Add';
      b.addEventListener('click', function () {
        if (s.id) {
          var boxes = document.querySelectorAll('#notesList .note');
          for (var i = 0; i < boxes.length; i++) if (boxes[i].querySelector('b').textContent === s.label) {
            var cb = boxes[i].querySelector('input[type=checkbox]');
            if (!cb.checked) { cb.checked = true; cb.dispatchEvent(new Event('change')); }
            b.textContent = 'Added'; b.disabled = true; return;
          }
        }
        $('cLabel').value = s.label; $('cText').value = s.text; $('addNote').click();
        b.textContent = 'Added'; b.disabled = true;
      });
      d.appendChild(b); list.appendChild(d);
    });
  }

  /* ---------- run ---------- */
  function finish(res, pageCount, chars, ocr) {
    Object.keys(FIELDS).forEach(function (k) { flagged[k] = false; markField(k); });
    var found = 0;
    Object.keys(FIELDS).forEach(function (k) {
      var r = res.fields[k];
      if (r) { found++; if (ocr) r.conf = 'low'; setField(k, r); }
    });
    lastText = res.text;
    statusData = {
      fields: res.fields,
      scanned: false,
      head: (ocr ? 'OCR: ' : 'قرا ') + found + ' من 5 — راجع كل حقل قبل ما تكمل. الكود تختاره انت.',
      note: ocr ? 'القراءة بالـ OCR أضعف، خصوصًا العربي. اتأكد من كل حاجة.' : ''
    };
    renderStatus(); renderSug(res.text);
  }

  function readFile(f) {
    lastFile = f;
    if (!window.pdfjsLib) { statusData = { fields: {}, head: 'مكتبة الـ PDF محملتش (شيك النت).', scanned: false }; renderStatus(); return; }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    statusData = { fields: {}, head: 'بيقرا الملف…', scanned: false }; renderStatus();
    var rd = new FileReader();
    rd.onload = function () {
      window.pdfjsLib.getDocument({ data: rd.result.slice(0) }).promise.then(function (d) {
        lastPages = d.numPages;
        var n = Math.min(d.numPages, 3), pages = [], chars = 0, i = 1;
        (function next() {
          if (i > n) {
            if (chars < 40 * n) {
              Object.keys(FIELDS).forEach(function (k) { flagged[k] = false; markField(k); });
              statusData = { fields: {}, scanned: true, head: 'الملف ده شكله سكان (مفيش نص يتقري). اكتب البيانات بإيدك، أو جرّب OCR.', note: 'الـ OCR بيحمّل أداة مجانية (حوالي 15 MB أول مرة) وبيقرا الصفحة الأولى بس.' };
              renderStatus(); $('sugCard').hidden = true; return;
            }
            return finish(extract(pages), d.numPages, chars, false);
          }
          d.getPage(i).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
            var ls = pageLines(tc.items); pages.push(ls);
            ls.forEach(function (l) { l.forEach(function (c) { chars += c.s.length; }); });
            i++; next();
          });
        })();
      }).catch(function () { statusData = { fields: {}, head: 'الملف ده مش قادر يتفتح.', scanned: false }; renderStatus(); });
    };
    rd.readAsArrayBuffer(f);
  }

  $('pdfFile').addEventListener('change', function () { var f = this.files && this.files[0]; if (f) readFile(f); });

  /* OCR fallback (free, on-device, loaded only on demand) */
  $('ocrBtn').addEventListener('click', function () {
    if (!lastFile) return;
    var b = this; b.disabled = true; b.textContent = 'Loading…';
    function load(cb) {
      if (window.Tesseract) return cb();
      var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      s.onload = cb; s.onerror = function () { b.disabled = false; b.textContent = 'OCR'; statusData.head = 'OCR محملش (شيك النت).'; renderStatus(); };
      document.head.appendChild(s);
    }
    load(function () {
      var rd = new FileReader();
      rd.onload = function () {
        window.pdfjsLib.getDocument({ data: rd.result }).promise.then(function (d) { return d.getPage(1); }).then(function (pg) {
          var vp = pg.getViewport({ scale: 2.2 }), cv = document.createElement('canvas');
          cv.width = vp.width; cv.height = vp.height;
          return pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise.then(function () { return cv; });
        }).then(function (cv) {
          b.textContent = 'Reading…';
          return window.Tesseract.recognize(cv, 'eng+ara');
        }).then(function (r) {
          var lines = r.data.text.split('\n').map(function (t) { return norm(t); }).filter(Boolean).map(function (t) {
            var parts = t.split(/\s{3,}|\|/).map(norm).filter(Boolean);
            return parts.map(function (s, i) { return { s: s, x: i * 100 }; });
          });
          b.disabled = false; b.textContent = 'OCR';
          finish(extract([lines]), 1, 0, true);
        }).catch(function () { b.disabled = false; b.textContent = 'OCR'; statusData.head = 'الـ OCR فشل.'; renderStatus(); });
      };
      rd.readAsArrayBuffer(lastFile);
    });
  });
  window.__ramzReader = { readFile: readFile };
})();
