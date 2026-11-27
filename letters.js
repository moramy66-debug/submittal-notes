/* Ramz — Letters: formal Arabic letter builder. On-device only (localStorage). */
(function () {
  'use strict';
  var KEY = 'ramzLetters.v1';
  var CLOSING = 'وتفضلوا بقبول فائق الاحترام والتقدير';
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function uid() { return 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function fmt(s) { if (!s) return ''; var p = s.split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }
  function rich(s) { return esc(s).replace(/\*\*([\s\S]+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>'); }
  function plain(s) { return String(s || '').replace(/\*\*/g, ''); }

  function blank() {
    return { title: '', date: today(), project: '', location: '', developer: '', consultant: '', contractor: '', subject: '', intro: '',
      findings: [{ id: uid(), t: '' }], recIntro: '', recs: [{ id: uid(), h: '', t: '' }], closingReq: '', closing: CLOSING, useClosing: true,
      company: '', engLabel: 'المهندس المشرف', engName: '', showSig: true, showStamp: true };
  }
  var db;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
  if (!db || !db.cur) db = {};
  db.cur = Object.assign(blank(), db.cur || {});
  db.head = Object.assign({ ar: '', en: '', footer: '', logo: '', stamp: '' }, db.head || {});
  db.drafts = db.drafts || [];
  db.phrases = db.phrases && db.phrases.length ? db.phrases : ['حسب معلوماتنا'];
  var saveT;
  function save() { clearTimeout(saveT); saveT = setTimeout(function () { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }, 250); }
  function storedSig() { try { return (JSON.parse(localStorage.getItem('ramzNotes.v1')) || {}).sig || null; } catch (e) { return null; } }

  /* ---------- tab ---------- */
  var tabs = $('tabs'), remMain = document.querySelector('main'), trMain = $('trackerMain');
  if (!tabs) return;
  var main = el('main'); main.id = 'lettersMain'; main.hidden = true; main.dir = 'ltr';
  (trMain || remMain).after(main);
  var bL = el('button', '', 'Letters'); bL.type = 'button'; tabs.appendChild(bL);
  function showL() {
    remMain.hidden = true; if (trMain) trMain.hidden = true; main.hidden = false;
    Array.prototype.forEach.call(tabs.children, function (b) { b.className = b === bL ? 'on' : ''; });
    build(); window.scrollTo(0, 0);
  }
  bL.addEventListener('click', showL);
  Array.prototype.forEach.call(tabs.children, function (b) {
    if (b !== bL) b.addEventListener('click', function () { main.hidden = true; bL.className = ''; });
  });

  /* ---------- helpers ---------- */
  var lastTA = null;
  function track(t) { t.addEventListener('focus', function () { lastTA = t; }); return t; }
  function onChange(fn) { return function () { fn.apply(this, arguments); save(); preview(); }; }
  function ta(val, rows, ph, set) {
    var t = el('textarea'); t.rows = rows || 3; t.dir = 'auto'; t.value = val || ''; if (ph) t.placeholder = ph;
    t.addEventListener('input', onChange(function () { set(t.value); })); return track(t);
  }
  function inp(val, set, type, ph) {
    var i = el('input'); i.type = type || 'text'; i.dir = type === 'date' ? 'ltr' : 'auto'; i.value = val || ''; if (ph) i.placeholder = ph;
    i.addEventListener('input', onChange(function () { set(i.value); })); return track(i);
  }
  function field(label, node, span) { var w = el('div', span ? 'span2' : ''); w.appendChild(el('label', '', label)); w.appendChild(node); return w; }
  function imgFile(maxW, cb) {
    var f = el('input'); f.type = 'file'; f.accept = 'image/*';
    f.addEventListener('change', function () {
      var file = f.files && f.files[0]; if (!file) return;
      var rd = new FileReader();
      rd.onload = function () {
        var img = new Image();
        img.onload = function () {
          var w = img.width, h = img.height; if (w > maxW) { h = h * maxW / w; w = maxW; }
          var cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h);
          cb(cv.toDataURL('image/png'));
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(file); f.value = '';
    });
    return f;
  }

  /* ---------- build form ---------- */
  var pv, warn, tpl;
  function build() {
    main.innerHTML = '';
    var c = db.cur;

    // templates
    var k0 = el('section', 'card l-card'); k0.appendChild(el('h2', '', 'Template'));
    var row0 = el('div', 'row');
    var sel = el('select'); sel.className = 'grow'; sel.style.width = 'auto';
    var list = [{ id: '', name: 'Blank letter', fields: null }].concat(window.RAMZ_LETTER_TEMPLATES || []);
    list.forEach(function (t) { var o = el('option', '', t.name); o.value = t.id; sel.appendChild(o); });
    var ap = el('button', 'sec', 'Apply'); ap.type = 'button'; var armed = false;
    row0.appendChild(sel); row0.appendChild(ap); k0.appendChild(row0);
    var th = el('p', 'hint', 'Applying a template fills the title, subject, findings and recommendations. The header, company and signature are kept.'); k0.appendChild(th);
    ap.addEventListener('click', function () {
      var t = list.filter(function (x) { return x.id === sel.value; })[0];
      var hasText = c.findings.some(function (f) { return f.t.trim(); }) || c.recs.some(function (r) { return r.h.trim() || r.t.trim(); }) || c.subject.trim() || c.title.trim();
      if (hasText && !armed) { armed = true; ap.textContent = 'Tap again to replace'; setTimeout(function () { armed = false; ap.textContent = 'Apply'; }, 3500); return; }
      armed = false; ap.textContent = 'Apply';
      if (!t || !t.fields) { var keep = blank(); ['date', 'project', 'location', 'developer', 'consultant', 'contractor', 'company', 'engLabel', 'engName'].forEach(function (k) { keep[k] = c[k]; }); db.cur = keep; }
      else applyTemplate(t.fields);
      save(); build();
    });
    main.appendChild(k0);

    // header
    var k1 = el('section', 'card l-card'); k1.appendChild(el('h2', '', 'Header'));
    var g1 = el('div', 'l-row');
    g1.appendChild(field('Title', inp(c.title, function (v) { c.title = v; }), true));
    g1.appendChild(field('Date', inp(c.date, function (v) { c.date = v; }, 'date')));
    g1.appendChild(field('Location', inp(c.location, function (v) { c.location = v; })));
    g1.appendChild(field('Project', inp(c.project, function (v) { c.project = v; }), true));
    g1.appendChild(field('Developer', inp(c.developer, function (v) { c.developer = v; }), true));
    g1.appendChild(field('Consultant', inp(c.consultant, function (v) { c.consultant = v; }), true));
    g1.appendChild(field('Contractor', inp(c.contractor, function (v) { c.contractor = v; }), true));
    g1.appendChild(field('Subject', inp(c.subject, function (v) { c.subject = v; }), true));
    k1.appendChild(g1); main.appendChild(k1);

    // findings
    var k2 = el('section', 'card l-card'); k2.appendChild(el('h2', '', 'Findings'));
    k2.appendChild(field('Intro (optional)', ta(c.intro, 2, '', function (v) { c.intro = v; })));
    var fl = el('div'); k2.appendChild(fl);
    function drawF() {
      fl.innerHTML = '';
      c.findings.forEach(function (f, i) {
        var box = el('div', 'l-item'); var lh = el('div', 'lh'); lh.appendChild(el('b', '', 'Finding ' + (i + 1)));
        lh.appendChild(mv('↑', function () { swap(c.findings, i, i - 1); drawF(); }, i === 0));
        lh.appendChild(mv('↓', function () { swap(c.findings, i, i + 1); drawF(); }, i === c.findings.length - 1));
        lh.appendChild(mv('X', function () { c.findings.splice(i, 1); drawF(); }, false));
        box.appendChild(lh); box.appendChild(ta(f.t, 4, '', function (v) { f.t = v; })); fl.appendChild(box);
      });
    }
    function mv(label, fn, dis) { var b = el('button', 'sec', label); b.type = 'button'; b.disabled = dis; b.addEventListener('click', function () { fn(); save(); preview(); }); return b; }
    function swap(a, i, j) { if (j < 0 || j >= a.length) return; var t = a[i]; a[i] = a[j]; a[j] = t; }
    drawF();
    var addF = el('button', 'sec', 'Add finding'); addF.type = 'button'; addF.style.marginTop = '10px';
    addF.addEventListener('click', function () { c.findings.push({ id: uid(), t: '' }); drawF(); save(); preview(); });
    k2.appendChild(addF); main.appendChild(k2);

    // recommendations
    var k3 = el('section', 'card l-card'); k3.appendChild(el('h2', '', 'Recommendations'));
    k3.appendChild(field('Intro', ta(c.recIntro, 2, '', function (v) { c.recIntro = v; })));
    var rl = el('div'); k3.appendChild(rl);
    function drawR() {
      rl.innerHTML = '';
      c.recs.forEach(function (r, i) {
        var box = el('div', 'l-item'); var lh = el('div', 'lh'); lh.appendChild(el('b', '', 'Item ' + (i + 1)));
        lh.appendChild(mv('↑', function () { swap(c.recs, i, i - 1); drawR(); }, i === 0));
        lh.appendChild(mv('↓', function () { swap(c.recs, i, i + 1); drawR(); }, i === c.recs.length - 1));
        lh.appendChild(mv('X', function () { c.recs.splice(i, 1); drawR(); }, false));
        box.appendChild(lh); box.appendChild(inp(r.h, function (v) { r.h = v; }, 'text', 'Heading'));
        box.appendChild(ta(r.t, 3, '', function (v) { r.t = v; })); rl.appendChild(box);
      });
    }
    drawR();
    var addR = el('button', 'sec', 'Add item'); addR.type = 'button'; addR.style.marginTop = '10px';
    addR.addEventListener('click', function () { c.recs.push({ id: uid(), h: '', t: '' }); drawR(); save(); preview(); });
    k3.appendChild(addR);
    k3.appendChild(field('Closing request (bold)', ta(c.closingReq, 2, '', function (v) { c.closingReq = v; })));
    main.appendChild(k3);

    // closing & signature
    var k4 = el('section', 'card l-card'); k4.appendChild(el('h2', '', 'Closing & signature'));
    var uc = el('label', 'l-chk'); var ucb = el('input'); ucb.type = 'checkbox'; ucb.checked = c.useClosing;
    ucb.addEventListener('change', onChange(function () { c.useClosing = ucb.checked; }));
    uc.appendChild(ucb); uc.appendChild(document.createTextNode('Closing line')); k4.appendChild(uc);
    k4.appendChild(inp(c.closing, function (v) { c.closing = v; }));
    var g4 = el('div', 'l-row');
    g4.appendChild(field('Company', inp(c.company, function (v) { c.company = v; }), true));
    g4.appendChild(field('Role label', inp(c.engLabel, function (v) { c.engLabel = v; })));
    g4.appendChild(field('Engineer', inp(c.engName, function (v) { c.engName = v; })));
    k4.appendChild(g4);
    function chk(label, key) { var l = el('label', 'l-chk'); var b = el('input'); b.type = 'checkbox'; b.checked = c[key]; b.addEventListener('change', onChange(function () { c[key] = b.checked; })); l.appendChild(b); l.appendChild(document.createTextNode(label)); return l; }
    k4.appendChild(chk('Show signature image', 'showSig')); k4.appendChild(chk('Show stamp', 'showStamp'));
    var sgHint = el('p', 'hint', storedSig() ? 'Signature comes from the one saved in Remarks.' : 'No signature saved yet. Add it once in Remarks and it appears here.');
    k4.appendChild(sgHint); main.appendChild(k4);

    // letterhead
    var k5 = el('details', 'card l-card'); k5.appendChild(el('summary', '', 'Letterhead & stamp'));
    var g5 = el('div', 'l-row');
    g5.appendChild(field('Company name (Arabic)', inp(db.head.ar, function (v) { db.head.ar = v; }), true));
    g5.appendChild(field('Company name (English)', inp(db.head.en, function (v) { db.head.en = v; }), true));
    g5.appendChild(field('Footer lines', ta(db.head.footer, 4, '', function (v) { db.head.footer = v; })), true);
    k5.appendChild(g5);
    function imgRow(label, key) {
      k5.appendChild(el('label', '', label));
      var r = el('div', 'l-imgs'); var im = el('img'); im.alt = label; im.hidden = !db.head[key]; if (db.head[key]) im.src = db.head[key];
      var f = imgFile(key === 'logo' ? 360 : 300, function (u) { db.head[key] = u; im.src = u; im.hidden = false; save(); preview(); });
      var clr = el('button', 'sec', 'Clear'); clr.type = 'button'; clr.addEventListener('click', function () { db.head[key] = ''; im.hidden = true; save(); preview(); });
      r.appendChild(f); r.appendChild(im); r.appendChild(clr); k5.appendChild(r);
    }
    imgRow('Logo', 'logo'); imgRow('Stamp', 'stamp');
    k5.appendChild(el('p', 'hint', 'Stored on this device only. Nothing is filled in for you: add your own letterhead text.'));
    main.appendChild(k5);

    // phrases
    var k6 = el('details', 'card l-card'); k6.appendChild(el('summary', '', 'Phrases'));
    k6.appendChild(el('p', 'hint', 'Quick inserts for the tool bar (for example liability-aware wording). Add only wording you approve.'));
    var pl = el('div'); k6.appendChild(pl);
    function drawP() {
      pl.innerHTML = '';
      db.phrases.forEach(function (p, i) {
        var d = el('div', 'l-draft'); var s = el('span', '', p); s.dir = 'auto';
        var x = el('button', 'sec', 'X'); x.type = 'button'; x.addEventListener('click', function () { db.phrases.splice(i, 1); save(); drawP(); drawTools(); });
        d.appendChild(s); d.appendChild(x); pl.appendChild(d);
      });
    }
    drawP();
    var pr = el('div', 'row'); pr.style.marginTop = '8px';
    var pi = el('input'); pi.dir = 'auto'; pi.placeholder = 'New phrase'; pi.className = 'grow'; pi.style.width = 'auto';
    var pa = el('button', 'sec', 'Add'); pa.type = 'button';
    pa.addEventListener('click', function () { var v = pi.value.trim(); if (!v) return; db.phrases.push(v); pi.value = ''; save(); drawP(); drawTools(); });
    pr.appendChild(pi); pr.appendChild(pa); k6.appendChild(pr); main.appendChild(k6);

    // drafts
    var k7 = el('details', 'card l-card'); k7.appendChild(el('summary', '', 'Drafts'));
    var dl = el('div'); k7.appendChild(dl);
    function drawD() {
      dl.innerHTML = '';
      if (!db.drafts.length) dl.appendChild(el('p', 'hint', 'No saved drafts.'));
      db.drafts.forEach(function (d, i) {
        var r = el('div', 'l-draft'); var s = el('span', '', d.name + ' · ' + fmt(d.saved)); s.dir = 'auto';
        var lo = el('button', 'sec', 'Load'); lo.type = 'button';
        lo.addEventListener('click', function () { db.cur = Object.assign(blank(), JSON.parse(JSON.stringify(d.data))); save(); build(); });
        var de = el('button', 'sec', 'X'); de.type = 'button'; var a2 = false;
        de.addEventListener('click', function () { if (!a2) { a2 = true; de.textContent = 'Sure?'; setTimeout(function () { a2 = false; de.textContent = 'X'; }, 3000); return; } db.drafts.splice(i, 1); save(); drawD(); });
        r.appendChild(s); r.appendChild(lo); r.appendChild(de); dl.appendChild(r);
      });
    }
    drawD();
    var dr = el('div', 'row'); dr.style.marginTop = '8px';
    var dn = el('input'); dn.dir = 'auto'; dn.placeholder = 'Draft name'; dn.className = 'grow'; dn.style.width = 'auto';
    var ds = el('button', 'sec', 'Save draft'); ds.type = 'button';
    ds.addEventListener('click', function () {
      var name = dn.value.trim() || c.subject.trim().slice(0, 40) || c.title.trim().slice(0, 40) || 'Draft';
      db.drafts.unshift({ id: uid(), name: name, saved: today(), data: JSON.parse(JSON.stringify(db.cur)) }); dn.value = ''; save(); drawD();
    });
    dr.appendChild(dn); dr.appendChild(ds); k7.appendChild(dr);
    k7.appendChild(el('p', 'hint', 'Drafts stay on this device. Clearing browser data removes them.'));
    main.appendChild(k7);

    // sticky tool bar
    var tools = el('div', 'l-tools'); main.appendChild(tools);
    function drawTools() {
      tools.innerHTML = '';
      var b = el('button', '', 'Bold'); b.type = 'button';
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () { wrapBold(); });
      tools.appendChild(b);
      var ph = el('div', 'ph');
      db.phrases.forEach(function (p) {
        var x = el('button', 'sec', p); x.type = 'button'; x.dir = 'auto';
        x.addEventListener('mousedown', function (e) { e.preventDefault(); });
        x.addEventListener('click', function () { insertAt(p); });
        ph.appendChild(x);
      });
      tools.appendChild(ph);
    }
    drawTools();
    function setVal(t, v, pos) { t.value = v; t.dispatchEvent(new Event('input', { bubbles: true })); try { t.focus(); t.setSelectionRange(pos, pos); } catch (e) {} }
    function wrapBold() {
      if (!lastTA || !document.body.contains(lastTA)) { flash('Tap a text box first.'); return; }
      var t = lastTA, s = t.selectionStart, e = t.selectionEnd, v = t.value;
      if (s === e) { flash('Select the words to bold first.'); return; }
      var sel = v.slice(s, e);
      if (/^\*\*[\s\S]*\*\*$/.test(sel)) { setVal(t, v.slice(0, s) + sel.slice(2, -2) + v.slice(e), e - 4); return; }
      setVal(t, v.slice(0, s) + '**' + sel + '**' + v.slice(e), e + 4);
    }
    function insertAt(p) {
      if (!lastTA || !document.body.contains(lastTA)) { flash('Tap a text box first.'); return; }
      var t = lastTA, s = t.selectionStart, e = t.selectionEnd, v = t.value;
      var pre = v.slice(0, s), sp = pre && !/\s$/.test(pre) ? ' ' : '';
      var ins = sp + p + ' ';
      setVal(t, pre + ins + v.slice(e), s + ins.length);
    }

    // preview card
    var k8 = el('section', 'card final lp-card');
    var hd = el('div', 'row'); hd.style.justifyContent = 'space-between'; hd.style.marginBottom = '10px';
    var h2 = el('h2', '', 'Preview'); h2.style.margin = '0'; hd.appendChild(h2);
    var acts = el('span', 'row');
    var cp = el('button', '', 'Copy'); cp.type = 'button';
    var ct = el('button', 'sec', 'Copy text'); ct.type = 'button';
    var pb = el('button', 'sec', 'PDF / Print'); pb.type = 'button';
    acts.appendChild(cp); acts.appendChild(ct); acts.appendChild(pb); hd.appendChild(acts); k8.appendChild(hd);
    var wrap = el('div', 'lp-wrap'); pv = wrap; k8.appendChild(wrap);
    warn = el('p', 'l-warn'); k8.appendChild(warn);
    var msg = el('p', 'hint'); msg.id = 'lMsg'; k8.appendChild(msg);
    main.appendChild(k8);
    cp.addEventListener('click', copyRich); ct.addEventListener('click', copyText);
    pb.addEventListener('click', function () {
      document.body.classList.add('print-letter');
      var done = function () { document.body.classList.remove('print-letter'); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done); window.print(); setTimeout(done, 1500);
    });
    preview();
  }

  function applyTemplate(f) {
    var c = db.cur;
    ['title', 'subject', 'intro', 'recIntro', 'closingReq'].forEach(function (k) { if (typeof f[k] === 'string') c[k] = f[k]; });
    if (Array.isArray(f.findings)) c.findings = f.findings.map(function (t) { return { id: uid(), t: String(t) }; });
    if (Array.isArray(f.recs)) c.recs = f.recs.map(function (r) { return { id: uid(), h: String(r.head || ''), t: String(r.text || '') }; });
    if (!c.findings.length) c.findings = [{ id: uid(), t: '' }];
    if (!c.recs.length) c.recs = [{ id: uid(), h: '', t: '' }];
  }

  var msgT;
  function flash(t) { var m = $('lMsg'); if (!m) return; m.textContent = t; clearTimeout(msgT); msgT = setTimeout(function () { m.textContent = ''; }, 4000); }

  /* ---------- preview ---------- */
  function line(label, v) { return v ? '<div><b>' + label + '</b> ' + rich(v) + '</div>' : ''; }
  function paperHTML(bodyOnly) {
    var c = db.cur, h = db.head, sig = storedSig();
    var head = '<thead><tr><td><div class="lhd"><div class="nm"><b>' + esc(h.ar) + '</b><span>' + esc(h.en) + '</span></div>' + (h.logo ? '<img src="' + h.logo + '" alt="">' : '') + '</div></td></tr></thead>';
    var b = '';
    if (c.title) b += '<div class="ttl">' + rich(c.title) + '</div>';
    var hdr = '';
    if (c.date) hdr += '<div>التاريخ: ' + esc(fmt(c.date)) + '</div>';
    if (c.project || c.location) hdr += '<div>' + (c.project ? 'اسم المشروع: ' + esc(c.project) : '') + (c.project && c.location ? ' &nbsp;&nbsp; ' : '') + (c.location ? 'الموقع: ' + esc(c.location) : '') + '</div>';
    hdr += line('المطور:', c.developer) + line('الاستشاري:', c.consultant) + line('المقاول:', c.contractor);
    if (hdr) b += '<div class="hdr">' + hdr + '</div>';
    if (c.subject) b += '<div class="subj">الموضوع : ' + rich(c.subject) + '</div>';
    if (c.intro.trim()) b += '<div class="fi">' + rich(c.intro) + '</div>';
    var n = 0;
    c.findings.forEach(function (f) { if (f.t.trim()) { n++; b += '<div class="fi"><span class="n">' + n + '.</span> ' + rich(f.t) + '</div>'; } });
    var recs = c.recs.filter(function (r) { return r.h.trim() || r.t.trim(); });
    if (recs.length || c.recIntro.trim()) {
      b += '<div class="rt">التوصيات :</div>';
      if (c.recIntro.trim()) b += '<div class="rb">' + rich(c.recIntro) + '</div>';
      recs.forEach(function (r, i) {
        if (r.h.trim()) b += '<div class="rh">' + (i + 1) + '- ' + rich(r.h) + '</div>';
        if (r.t.trim()) b += '<div class="rb">' + rich(r.t) + '</div>';
      });
    }
    if (c.closingReq.trim()) b += '<div class="cl">' + rich(c.closingReq) + '</div>';
    if (c.useClosing && c.closing.trim()) b += '<div class="rg">' + rich(c.closing) + '</div>';
    var sg = '';
    if (c.company.trim()) sg += '<div class="co">' + rich(c.company) + '</div>';
    if (c.engName.trim()) sg += '<div>' + esc(c.engLabel) + ' / ' + esc(c.engName) + '</div>';
    var imgs = '';
    if (c.showSig && sig) imgs += '<img src="' + sig + '" alt="">';
    if (c.showStamp && h.stamp) imgs += '<img src="' + h.stamp + '" alt="">';
    if (sg || imgs) b += '<div class="sg">' + sg + (imgs ? '<div class="sgi">' + imgs + '</div>' : '') + '</div>';
    if (bodyOnly) return b;
    var foot = h.footer.trim() ? '<tfoot><tr><td><div class="lft">' + esc(h.footer) + '</div></td></tr></tfoot>' : '';
    return '<table class="lp">' + head + '<tbody><tr><td><div class="lbd">' + (b || '<div style="color:#888">Fill in the form to see the letter here.</div>') + '</div></td></tr></tbody>' + foot + '</table>';
  }
  function allText() {
    var c = db.cur; return [c.title, c.subject, c.intro, c.recIntro, c.closingReq, c.closing, c.company, c.engName].concat(c.findings.map(function (f) { return f.t; }), c.recs.map(function (r) { return r.h + ' ' + r.t; })).join('\n');
  }
  function preview() {
    if (!pv) return;
    pv.innerHTML = paperHTML();
    var m = allText().match(/\[[^\]\n]{1,80}\]/g);
    warn.textContent = m && m.length ? m.length + ' unfilled spot' + (m.length > 1 ? 's' : '') + ' in [brackets]. Fill or delete before sending.' : '';
  }

  /* ---------- copy ---------- */
  var RLM = '\u200F';
  function buildText() {
    var c = db.cur, h = db.head, L = [];
    function add(s) { L.push(s ? RLM + plain(s) : ''); }
    if (c.title) { add(c.title); add(''); }
    if (c.date) add('التاريخ: ' + fmt(c.date));
    if (c.project || c.location) add((c.project ? 'اسم المشروع: ' + c.project : '') + (c.project && c.location ? '   ' : '') + (c.location ? 'الموقع: ' + c.location : ''));
    if (c.developer) add('المطور: ' + c.developer);
    if (c.consultant) add('الاستشاري: ' + c.consultant);
    if (c.contractor) add('المقاول: ' + c.contractor);
    if (c.subject) { add(''); add('الموضوع : ' + c.subject); }
    add('');
    if (c.intro.trim()) { add(c.intro); add(''); }
    var n = 0;
    c.findings.forEach(function (f) { if (f.t.trim()) { n++; add(n + '. ' + f.t); add(''); } });
    var recs = c.recs.filter(function (r) { return r.h.trim() || r.t.trim(); });
    if (recs.length || c.recIntro.trim()) {
      add('التوصيات :');
      if (c.recIntro.trim()) add(c.recIntro);
      add('');
      recs.forEach(function (r, i) { if (r.h.trim()) add((i + 1) + '- ' + r.h); if (r.t.trim()) add(r.t); add(''); });
    }
    if (c.closingReq.trim()) { add(c.closingReq); add(''); }
    if (c.useClosing && c.closing.trim()) { add(c.closing); add(''); }
    if (c.company.trim()) add(c.company);
    if (c.engName.trim()) add(c.engLabel + ' / ' + c.engName);
    return L.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function copyText() {
    var t = buildText();
    function ok() { flash('Copied as plain text.'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, fb); else fb();
    function fb() { var a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); ok(); } catch (e) {} document.body.removeChild(a); }
  }
  function copyRich() {
    var html = '<div dir="rtl" style="text-align:right;font-family:Arial,sans-serif">' + paperHTML(true) + '</div>';
    html = html.replace(/<div class="ttl">/g, '<div style="text-align:center;font-weight:bold">').replace(/<div class="(?:rh|rt|cl)">/g, '<div style="font-weight:bold">').replace(/<div class="[a-z ]+">/g, '<div>').replace(/<span class="n">/g, '<span>').replace(/<img [^>]*>/g, '');
    var t = buildText();
    if (navigator.clipboard && window.ClipboardItem) {
      var item = new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([t], { type: 'text/plain' }) });
      navigator.clipboard.write([item]).then(function () { flash('Copied with bold. Paste into Word or Docs.'); }, copyText);
    } else copyText();
  }

  window.__ramzLetters = { show: showL, db: function () { return db; }, applyTemplate: applyTemplate, rebuild: build };
})();
