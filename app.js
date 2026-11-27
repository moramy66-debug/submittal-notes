/* Ramz — ملاحظات الاعتماد | v1 */
(function () {
  'use strict';

  var LS = 'ramzNotes.v1';
  var AR_D = '٠١٢٣٤٥٦٧٨٩';
  function arNum(n) { return String(n).replace(/\d/g, function (d) { return AR_D[+d]; }); }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }
  function $(id) { return document.getElementById(id); }
  function todayISO() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function fmtDate(iso) { if (!iso) return ''; var p = iso.split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : iso; }

  var CODES = {
    A: 'معتمد',
    B: 'معتمد مع ملاحظات - إعادة التقديم غير ضرورية',
    C: 'معاد للتعديل وإعادة التقديم',
    D: 'مرفوض'
  };

  var STD_NOTES = [
    { id: 'limits', label: 'حدود الاعتماد', codes: 'AB', text: 'الاعتماد يقتصر على المطابقة العامة للتصميم والمواصفات، ولا يُخلي المقاول من مسؤوليته عن مطابقة صحة الأقطار والمناسيب والأبعاد والكميات للمواصفات والتصميم والمخططات المعتمدة.' },
    { id: 'coord', label: 'التنسيق بين التخصصات', codes: 'AB', text: 'المقاول مسؤول عن التنسيق مع الكهرباء والتكييف والحريق والإنشائي والمعماري قبل التنفيذ.' },
    { id: 'mats', label: 'المواد والمعدات', codes: 'AB', text: 'التوريد والتركيب وفق الـ Material Submittals المعتمدة فقط، واعتماد هذا الطلب لا يُعد اعتمادًا لأي مادة لم ترد فيه صراحة.' },
    { id: 'tests', label: 'الاختبارات', codes: 'B', text: 'إجراء اختبارات التشغيل والأداء وضبطها وفق منحنيات المُصنّع ومتطلبات المواصفات قبل التسليم.' },
    { id: 'mods', label: 'التعديلات', codes: 'B', text: 'أي تعديل عن المخطط المعتمد يُقدَّم ويُعتمد قبل التنفيذ.' },
    { id: 'extraworks', label: 'الأعمال الإضافية', codes: 'AB', text: 'لا يُعد هذا الاعتماد موافقة على أي أعمال إضافية.' },
    { id: 'newitems', label: 'البنود المستحدثة', codes: 'AB', text: 'أي بنود مستحدثة يتم تقديم ملف فني ومالي للاعتماد بشكل منفصل.' },
    { id: 'pumps', label: 'قدرات المضخات', codes: '', text: 'مطابقة السعة ومستوى الرفع ومنحنيات الأداء والخصائص الكهربائية لحسابات التصميم المعتمدة مسؤولية المقاول قبل التوريد.' }
  ];

  function defaultState() {
    return {
      theme: 'dark',
      code: 'B',
      codeLabels: Object.assign({}, CODES),
      fields: { no: '', rev: '', item: '', proj: '', cont: '', name: 'محمد رامي', title: 'مهندس الكتروميكانيك', date: todayISO() },
      reasons: '',
      notes: STD_NOTES.map(function (n) { return { id: n.id, label: n.label, text: n.text, on: n.codes.indexOf('B') >= 0, custom: false }; }),
      sig: null
    };
  }

  var st;
  try { st = JSON.parse(localStorage.getItem(LS)) || defaultState(); }
  catch (e) { st = defaultState(); }
  (function () {
    var d = defaultState();
    if (!st.fields) st.fields = d.fields;
    if (!st.notes || !st.notes.length) st.notes = d.notes;
    if (!st.codeLabels) st.codeLabels = d.codeLabels;
    if (!st.code) st.code = d.code;
    if (!st.theme) st.theme = d.theme;
  })();

  var saveT;
  function save() { clearTimeout(saveT); saveT = setTimeout(function () { try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) {} }, 250); }

  /* ---------- theme ---------- */
  function applyTheme() {
    document.body.setAttribute('data-theme', st.theme);
    $('themeBtn').textContent = st.theme === 'dark' ? 'Light' : 'Dark';
  }
  $('themeBtn').addEventListener('click', function () {
    st.theme = st.theme === 'dark' ? 'light' : 'dark'; applyTheme(); save();
  });

  /* ---------- new ---------- */
  $('newBtn').addEventListener('click', function () {
    var keep = { theme: st.theme, name: st.fields.name, title: st.fields.title, proj: st.fields.proj, cont: st.fields.cont, sig: st.sig };
    var d = defaultState();
    d.theme = keep.theme; d.sig = keep.sig;
    d.fields.name = keep.name; d.fields.title = keep.title; d.fields.proj = keep.proj; d.fields.cont = keep.cont;
    st = d; bindAll(); save();
  });

  /* ---------- fields ---------- */
  var FIELD_IDS = { fNo: 'no', fRev: 'rev', fItem: 'item', fProj: 'proj', fCont: 'cont', fName: 'name', fTitle: 'title', fDate: 'date' };
  Object.keys(FIELD_IDS).forEach(function (elId) {
    $(elId).addEventListener('input', function () { st.fields[FIELD_IDS[elId]] = this.value; renderPreview(); save(); });
  });
  $('fReasons').addEventListener('input', function () { st.reasons = this.value; renderPreview(); save(); });

  /* ---------- codes ---------- */
  function renderCodes() {
    var wrap = $('codes'); wrap.innerHTML = '';
    ['A', 'B', 'C', 'D'].forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = c;
      if (st.code === c) b.className = 'on';
      b.addEventListener('click', function () { setCode(c); });
      wrap.appendChild(b);
    });
    $('fCodeLabel').value = st.codeLabels[st.code] || '';
    $('reasonsWrap').hidden = !(st.code === 'C' || st.code === 'D');
  }
  function setCode(c) {
    st.code = c;
    st.notes.forEach(function (n) {
      if (n.custom) return;
      var def = STD_NOTES.filter(function (s) { return s.id === n.id; })[0];
      n.on = def ? def.codes.indexOf(c) >= 0 : false;
    });
    renderCodes(); renderNotes(); renderPreview(); save();
  }
  $('fCodeLabel').addEventListener('input', function () { st.codeLabels[st.code] = this.value; renderPreview(); save(); });

  /* ---------- notes ---------- */
  function renderNotes() {
    var wrap = $('notesList'); wrap.innerHTML = '';
    st.notes.forEach(function (n, i) {
      var box = document.createElement('div');
      box.className = 'note' + (n.on ? '' : ' off');
      var nh = document.createElement('div'); nh.className = 'nh';
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = n.on;
      cb.addEventListener('change', function () { n.on = cb.checked; box.className = 'note' + (n.on ? '' : ' off'); renderPreview(); save(); });
      var b = document.createElement('b'); b.textContent = n.label || 'ملاحظة';
      var ed = document.createElement('button'); ed.type = 'button'; ed.className = 'sec'; ed.textContent = 'Edit';
      var ta = document.createElement('textarea'); ta.value = n.text; ta.hidden = true; ta.dir = 'rtl';
      ta.addEventListener('input', function () { n.text = ta.value; renderPreview(); save(); });
      ed.addEventListener('click', function () { ta.hidden = !ta.hidden; ed.textContent = ta.hidden ? 'Edit' : 'Done'; });
      nh.appendChild(cb); nh.appendChild(b); nh.appendChild(ed);
      if (n.custom) {
        var del = document.createElement('button'); del.type = 'button'; del.className = 'sec'; del.textContent = 'X';
        del.addEventListener('click', function () { st.notes.splice(i, 1); renderNotes(); renderPreview(); save(); });
        nh.appendChild(del);
      }
      box.appendChild(nh); box.appendChild(ta);
      wrap.appendChild(box);
    });
  }
  $('addNote').addEventListener('click', function () {
    var t = $('cText').value.trim(); if (!t) return;
    st.notes.push({ id: 'c' + Date.now(), label: $('cLabel').value.trim(), text: t, on: true, custom: true });
    $('cLabel').value = ''; $('cText').value = '';
    renderNotes(); renderPreview(); save();
  });

  /* ---------- signature ---------- */
  $('fSig').addEventListener('change', function () {
    var f = this.files && this.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 480, w = img.width, h = img.height;
        if (w > max) { h = h * max / w; w = max; }
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        st.sig = cv.toDataURL('image/png');
        renderSig(); renderPreview(); save();
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(f);
    this.value = '';
  });
  $('sigClear').addEventListener('click', function () { st.sig = null; renderSig(); renderPreview(); save(); });
  function renderSig() {
    $('sigPrev').hidden = !st.sig; $('sigClear').hidden = !st.sig;
    if (st.sig) $('sigPrev').src = st.sig;
  }

  /* ---------- output model ---------- */
  function activeNotes() { return st.notes.filter(function (n) { return n.on && n.text.trim(); }); }
  function reasonLines() { return st.reasons.split('\n').map(function (s) { return s.trim(); }).filter(Boolean); }

  function renderPreview() {
    var p = $('paper');
    var f = st.fields;
    var codeLine = 'الكود: ' + st.code + (st.codeLabels[st.code] ? ' — ' + st.codeLabels[st.code] : '');
    var meta = [];
    if (f.no) meta.push('الطلب: ' + esc(f.no) + (f.rev ? ' Rev ' + esc(f.rev) : ''));
    if (f.item) meta.push(esc(f.item));
    if (f.proj) meta.push('المشروع: ' + esc(f.proj));
    if (f.cont) meta.push('المقاول: ' + esc(f.cont));
    var h = '<div class="ph"><b>ملاحظات الاستشاري</b><div class="meta">' + esc(codeLine) + (meta.length ? ' · ' + meta.join(' · ') : '') + '</div></div>';
    var i = 0;
    if (st.code === 'C' || st.code === 'D') {
      var rs = reasonLines();
      h += '<ol class="rej">';
      rs.forEach(function (r) { i++; h += '<li>' + arNum(i) + ') ' + esc(r) + '</li>'; });
      h += '</ol>';
      var on = activeNotes();
      if (on.length) {
        on.forEach(function (n) { i++; h += '<div>' + arNum(i) + ') ' + (n.label ? '<b>' + esc(n.label) + ':</b> ' : '') + esc(n.text) + '</div>'; });
      }
    } else {
      h += '<ol>';
      activeNotes().forEach(function (n) {
        i++;
        h += '<li>' + arNum(i) + ') ' + (n.label ? '<b>' + esc(n.label) + ':</b> ' : '') + esc(n.text) + '</li>';
      });
      h += '</ol>';
    }
    if (i === 0) h += '<div class="hint" style="color:#8a8fb5">اختار الكود والملاحظات عشان تظهر هنا.</div>';
    h += '<div class="sigrow"><div class="who">الاسم: ' + esc(f.name) + '<br>الوظيفة: ' + esc(f.title) + '<br>التاريخ: ' + esc(fmtDate(f.date)) + '</div>'
      + (st.sig ? '<img src="' + st.sig + '" alt="التوقيع">' : '<div></div>') + '</div>';
    p.innerHTML = h;
  }

  function buildText() {
    var f = st.fields, L = [];
    L.push('ملاحظات الاستشاري');
    L.push('الكود: ' + st.code + (st.codeLabels[st.code] ? ' — ' + st.codeLabels[st.code] : ''));
    if (f.no) L.push('الطلب: ' + f.no + (f.rev ? ' Rev ' + f.rev : ''));
    if (f.item) L.push(f.item);
    if (f.proj) L.push('المشروع: ' + f.proj);
    if (f.cont) L.push('المقاول: ' + f.cont);
    L.push('');
    var i = 0;
    if (st.code === 'C' || st.code === 'D') {
      reasonLines().forEach(function (r) { i++; L.push(arNum(i) + ') ' + r); });
      activeNotes().forEach(function (n) { i++; L.push(arNum(i) + ') ' + (n.label ? n.label + ': ' : '') + n.text); });
    } else {
      activeNotes().forEach(function (n) { i++; L.push(arNum(i) + ') ' + (n.label ? n.label + ': ' : '') + n.text); });
    }
    L.push('');
    L.push('الاسم: ' + f.name);
    L.push('الوظيفة: ' + f.title);
    L.push('التاريخ: ' + fmtDate(f.date));
    return L.join('\n');
  }

  $('copyBtn').addEventListener('click', function () {
    var t = buildText();
    function done() { $('copyMsg').textContent = 'اتنسخت — جاهزة تلصق في خانة ملاحظات الاستشاري.'; setTimeout(function () { $('copyMsg').textContent = ''; }, 3000); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta);
      ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} document.body.removeChild(ta);
    }
  });
  $('printBtn').addEventListener('click', function () { window.print(); });

  /* ---------- PDF viewer ---------- */
  var pdfDoc = null, pdfPageNo = 1;
  $('pdfBtn').addEventListener('click', function () { $('pdfCard').hidden = !$('pdfCard').hidden; });
  $('pdfFile').addEventListener('change', function () {
    var f = this.files && this.files[0]; if (!f) return;
    if (!window.pdfjsLib) { $('pdfHint').textContent = 'مكتبة الـ PDF محملتش (شيك النت) — الملاحظات شغالة عادي.'; return; }
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    var rd = new FileReader();
    rd.onload = function () {
      window.pdfjsLib.getDocument({ data: rd.result }).promise.then(function (d) {
        pdfDoc = d; pdfPageNo = 1; $('pdfWrap').hidden = false; drawPage();
      }).catch(function () { $('pdfHint').textContent = 'الملف ده مش قادر يتفتح.'; });
    };
    rd.readAsArrayBuffer(f);
  });
  function drawPage() {
    if (!pdfDoc) return;
    pdfDoc.getPage(pdfPageNo).then(function (pg) {
      var cv = $('pdfCanvas');
      var base = pg.getViewport({ scale: 1 });
      var scale = Math.min(1.6, (cv.parentElement.clientWidth - 4) / base.width);
      var vp = pg.getViewport({ scale: scale });
      cv.width = vp.width; cv.height = vp.height;
      pg.render({ canvasContext: cv.getContext('2d'), viewport: vp });
      $('pdfPage').textContent = pdfPageNo + ' / ' + pdfDoc.numPages;
    });
  }
  $('pdfPrev').addEventListener('click', function () { if (pdfDoc && pdfPageNo > 1) { pdfPageNo--; drawPage(); } });
  $('pdfNext').addEventListener('click', function () { if (pdfDoc && pdfPageNo < pdfDoc.numPages) { pdfPageNo++; drawPage(); } });

  /* ---------- init ---------- */
  function bindAll() {
    Object.keys(FIELD_IDS).forEach(function (elId) { $(elId).value = st.fields[FIELD_IDS[elId]] || ''; });
    $('fReasons').value = st.reasons || '';
    applyTheme(); renderCodes(); renderNotes(); renderSig(); renderPreview();
  }
  bindAll();

  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
