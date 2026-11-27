/* Ramz — Submittal Tracker. On-device only (localStorage). */
(function () {
  'use strict';
  var KEY = 'ramzTracker.v1';
  var ST = { wait_him: 'Waiting on me', wait_cont: 'Waiting on contractor', closed: 'Closed' };
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return iso(new Date()); }
  function dayNum(s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
  function addDays(s, n) { var p = s.split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2] + n); return iso(d); }
  function fmt(s) { if (!s) return ''; var p = s.split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s; }
  function uid() { return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  var db;
  function load() {
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) { db = null; }
    if (!db || !Array.isArray(db.items)) db = { items: [] };
    db.settings = Object.assign({ soon: 3, review: 7 }, db.settings || {});
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { flash('Storage full or blocked', true); } }
  load();

  var view = { tab: 'rem', filter: 'open', q: '', code: '', form: null };

  /* ---------- state helpers ---------- */
  function dueState(it) {
    if (it.status === 'closed') return { k: 'closed' };
    if (!it.due) return { k: 'nodue' };
    var d = dayNum(it.due) - dayNum(today());
    if (d < 0) return { k: 'overdue', d: d };
    if (d <= db.settings.soon) return { k: 'soon', d: d };
    return { k: 'ok', d: d };
  }
  function dueText(it) {
    var s = dueState(it);
    if (s.k === 'closed') return 'Closed';
    if (s.k === 'nodue') return 'No due date';
    if (s.k === 'overdue') return 'Overdue ' + (-s.d) + 'd · ' + fmt(it.due);
    if (s.d === 0) return 'Due today · ' + fmt(it.due);
    return 'Due in ' + s.d + 'd · ' + fmt(it.due);
  }
  function counts() {
    var c = { open: 0, overdue: 0, soon: 0, closed: 0, all: db.items.length };
    db.items.forEach(function (it) {
      var s = dueState(it).k;
      if (s === 'closed') c.closed++; else c.open++;
      if (s === 'overdue') c.overdue++;
      if (s === 'soon') c.soon++;
    });
    return c;
  }

  /* ---------- shell ---------- */
  var remMain = document.querySelector('main');
  var trMain = el('main'); trMain.id = 'trackerMain'; trMain.hidden = true; trMain.dir = 'ltr';
  remMain.after(trMain);
  var tabs = el('div', 'tabs'); tabs.id = 'tabs'; tabs.dir = 'ltr';
  var bRem = el('button', 'on', 'Remarks'); bRem.type = 'button';
  var bTr = el('button', '', 'Tracker'); bTr.type = 'button';
  tabs.appendChild(bRem); tabs.appendChild(bTr);
  document.querySelector('.topbar').after(tabs);
  bRem.addEventListener('click', function () { setTab('rem'); });
  bTr.addEventListener('click', function () { setTab('tr'); });
  function setTab(t) {
    view.tab = t;
    remMain.hidden = t !== 'rem'; trMain.hidden = t !== 'tr';
    bRem.className = t === 'rem' ? 'on' : ''; bTr.className = t === 'tr' ? 'on' : '';
    if (t === 'tr') render();
    window.scrollTo(0, 0);
  }
  function tabBadge() {
    var c = counts();
    bTr.textContent = 'Tracker';
    var n = el('span', 'n' + (c.overdue ? ' bad' : ''), String(c.overdue || c.open));
    bTr.appendChild(n);
  }

  /* ---------- save from remarks ---------- */
  var finalRow = document.querySelector('.card.final .row > span');
  if (finalRow) {
    var sv = el('button', 'sec', 'Save to tracker'); sv.type = 'button';
    finalRow.appendChild(sv);
    sv.addEventListener('click', function () {
      var on = document.querySelector('#codes button.on');
      var code = on ? on.textContent.trim() : '';
      var v = function (id) { return ($(id) && $(id).value || '').trim(); };
      var data = { no: v('fNo'), rev: v('fRev'), item: v('fItem'), proj: v('fProj'), cont: v('fCont'), code: code };
      var ex = findExisting(data.no, data.rev);
      var f = ex ? Object.assign({}, ex) : { id: null, received: today(), notes: '' };
      ['no', 'rev', 'item', 'proj', 'cont'].forEach(function (k) { if (data[k]) f[k] = data[k]; else if (f[k] == null) f[k] = ''; });
      f.code = code;
      f.status = (code === 'A' || code === 'B') ? 'closed' : 'wait_cont';
      if (f.status === 'closed') f.due = ''; else if (f.due == null) f.due = '';
      view.form = { f: f, fromRemarks: true, existing: !!ex, dueAuto: !f.due };
      setTab('tr');
    });
  }
  function findExisting(no, rev) {
    if (!no) return null;
    for (var i = 0; i < db.items.length; i++) {
      var it = db.items[i];
      if (it.no.toLowerCase() === no.toLowerCase() && String(it.rev || '') === String(rev || '')) return it;
    }
    return null;
  }

  /* ---------- render ---------- */
  var msgT;
  function flash(t, err) {
    var m = $('trMsg'); if (!m) return;
    m.textContent = t; m.className = 'tr-msg' + (err ? ' err' : '');
    clearTimeout(msgT); msgT = setTimeout(function () { if ($('trMsg')) $('trMsg').textContent = ''; }, 5000);
  }
  function render() {
    tabBadge();
    if (view.tab !== 'tr') return;
    trMain.innerHTML = '';
    if (view.form) renderForm(); else renderList();
  }

  function renderList() {
    var c = counts();
    var card = el('section', 'card');
    var h = el('div', 'row'); h.style.justifyContent = 'space-between'; h.style.marginBottom = '10px';
    h.appendChild(Object.assign(el('h2', '', 'Submittals'), { style: 'margin:0' }));
    var add = el('button', '', 'Add'); add.type = 'button';
    add.addEventListener('click', function () {
      view.form = { f: { id: null, no: '', rev: '', cont: '', proj: '', item: '', received: today(), code: '', due: '', status: 'wait_him', notes: '' }, dueAuto: true };
      render();
    });
    h.appendChild(add); card.appendChild(h);

    var bar = el('div', 'tr-bar');
    var q = el('input'); q.type = 'search'; q.placeholder = 'Search'; q.value = view.q; q.setAttribute('aria-label', 'Search');
    var sel = el('select'); sel.setAttribute('aria-label', 'Code');
    [['', 'Any code'], ['A', 'Code A'], ['B', 'Code B'], ['C', 'Code C'], ['D', 'Code D'], ['-', 'No code']].forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; sel.appendChild(op); });
    sel.value = view.code;
    bar.appendChild(q); bar.appendChild(sel); card.appendChild(bar);

    var chips = el('div', 'tr-chips');
    [['open', 'Open', c.open, false], ['overdue', 'Overdue', c.overdue, true], ['soon', 'Due soon', c.soon, true], ['closed', 'Closed', c.closed, false], ['all', 'All', c.all, false]].forEach(function (x) {
      var b = el('button', (view.filter === x[0] ? 'on ' : '') + (x[3] && x[2] ? 'bad' : ''));
      b.type = 'button'; b.appendChild(document.createTextNode(x[1]));
      b.appendChild(el('span', 'c', String(x[2])));
      b.addEventListener('click', function () { view.filter = x[0]; render(); });
      chips.appendChild(b);
    });
    card.appendChild(chips);
    var listBox = el('div'); card.appendChild(listBox);
    var msg = el('div', 'tr-msg'); msg.id = 'trMsg'; card.appendChild(msg);
    trMain.appendChild(card);

    function fill() {
      listBox.innerHTML = '';
      var items = filtered();
      if (!items.length) {
        listBox.appendChild(el('div', 'tr-empty', db.items.length ? 'Nothing matches.' : 'No submittals yet. Tap Add, or save one from Remarks.'));
        return;
      }
      items.forEach(function (it) { listBox.appendChild(itemCard(it)); });
    }
    q.addEventListener('input', function () { view.q = q.value; fill(); });
    sel.addEventListener('change', function () { view.code = sel.value; fill(); });
    fill();
    renderData();
  }

  function filtered() {
    var q = view.q.trim().toLowerCase();
    var out = db.items.filter(function (it) {
      var s = dueState(it).k;
      if (view.filter === 'open' && s === 'closed') return false;
      if (view.filter === 'closed' && s !== 'closed') return false;
      if (view.filter === 'overdue' && s !== 'overdue') return false;
      if (view.filter === 'soon' && s !== 'soon') return false;
      if (view.code === '-' ? it.code : (view.code && it.code !== view.code)) return false;
      if (q) {
        var hay = [it.no, it.rev, it.item, it.proj, it.cont, it.notes].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    out.sort(function (a, b) {
      var ca = a.status === 'closed', cb = b.status === 'closed';
      if (ca !== cb) return ca ? 1 : -1;
      if (ca && cb) return (b.updated || 0) - (a.updated || 0);
      if (!a.due && !b.due) return (b.updated || 0) - (a.updated || 0);
      if (!a.due) return 1; if (!b.due) return -1;
      return a.due < b.due ? -1 : a.due > b.due ? 1 : 0;
    });
    return out;
  }

  function itemCard(it) {
    var s = dueState(it);
    var box = el('div', 'tr-item ' + (s.k === 'overdue' || s.k === 'soon' || s.k === 'closed' ? s.k : ''));
    var top = el('div', 'tr-top');
    top.appendChild(el('div', 'tr-no', (it.no || '(no number)') + (it.rev ? '  Rev ' + it.rev : '')));
    top.appendChild(el('span', 'tr-code ' + (it.code || ''), it.code || '–'));
    box.appendChild(top);
    if (it.item) { var i = el('div', 'it', it.item); i.dir = 'auto'; box.appendChild(i); }
    var pc = [it.proj, it.cont].filter(Boolean).join(' · ');
    if (pc) { var p = el('div', 'pc', pc); p.dir = 'auto'; box.appendChild(p); }
    var meta = el('div', 'tr-meta');
    meta.appendChild(el('span', 'tr-badge ' + it.status, ST[it.status] || it.status));
    meta.appendChild(el('span', 'tr-due ' + s.k, dueText(it)));
    box.appendChild(meta);
    var rc = el('div', 'tr-note', 'Received ' + fmt(it.received)); box.appendChild(rc);
    if (it.notes) { var n = el('div', 'tr-note', it.notes); n.dir = 'auto'; box.appendChild(n); }
    var act = el('div', 'tr-act');
    var ed = el('button', 'sec', 'Edit'); ed.type = 'button';
    ed.addEventListener('click', function () { view.form = { f: Object.assign({}, it), existing: true, dueAuto: false }; render(); window.scrollTo(0, 0); });
    act.appendChild(ed);
    if (it.status !== 'closed') {
      var cl = el('button', 'sec', 'Close'); cl.type = 'button';
      cl.addEventListener('click', function () { it.status = 'closed'; it.updated = Date.now(); persist(); render(); });
      act.appendChild(cl);
    } else {
      var ro = el('button', 'sec', 'Reopen'); ro.type = 'button';
      ro.addEventListener('click', function () { it.status = 'wait_him'; it.updated = Date.now(); persist(); render(); });
      act.appendChild(ro);
    }
    box.appendChild(act);
    return box;
  }

  /* ---------- form ---------- */
  function renderForm() {
    var F = view.form, f = F.f;
    var card = el('section', 'card tr-form');
    card.appendChild(el('h2', '', f.id ? 'Edit submittal' : (F.existing ? 'Update submittal' : 'New submittal')));
    if (F.fromRemarks) card.appendChild(el('p', 'hint', F.existing ? 'This request is already in the tracker. Saving updates it with the code from Remarks.' : 'Filled from Remarks. Check the dates, then save.'));
    var grid = el('div', 'grid2');
    function field(label, key, opts) {
      opts = opts || {};
      var w = el('div', opts.span ? 'span2' : '');
      var l = el('label', '', label); w.appendChild(l);
      var inp = el(opts.area ? 'textarea' : 'input'); if (opts.area) inp.rows = 2; else inp.type = opts.type || 'text';
      if (opts.ltr) inp.dir = 'ltr'; else if (!opts.type) inp.dir = 'auto';
      inp.value = f[key] || '';
      inp.addEventListener('input', function () { f[key] = inp.value; if (key === 'due') F.dueAuto = false; if (key === 'received') autoDue(); });
      w.appendChild(inp); grid.appendChild(w); return inp;
    }
    field('Request no.', 'no', { ltr: true });
    field('Rev', 'rev', { ltr: true });
    field('Item', 'item', { span: true });
    field('Project', 'proj');
    field('Contractor', 'cont');
    field('Received', 'received', { type: 'date' });
    var dueInp = field('Reply due', 'due', { type: 'date' });
    card.appendChild(grid);

    card.appendChild(el('label', '', 'Code'));
    var codes = el('div', 'codes');
    ['A', 'B', 'C', 'D'].forEach(function (c) {
      var b = el('button', f.code === c ? 'on' : '', c); b.type = 'button';
      b.addEventListener('click', function () { f.code = f.code === c ? '' : c; Array.prototype.forEach.call(codes.children, function (x) { x.className = x.textContent === f.code ? 'on' : ''; }); });
      codes.appendChild(b);
    });
    card.appendChild(codes);

    card.appendChild(el('label', '', 'Status'));
    var st = el('select');
    Object.keys(ST).forEach(function (k) { var o = el('option', '', ST[k]); o.value = k; st.appendChild(o); });
    st.value = f.status;
    st.addEventListener('change', function () { f.status = st.value; autoDue(); });
    card.appendChild(st);

    var nl = el('label', '', 'Notes'); card.appendChild(nl);
    var nt = el('textarea'); nt.rows = 2; nt.dir = 'auto'; nt.value = f.notes || '';
    nt.addEventListener('input', function () { f.notes = nt.value; });
    card.appendChild(nt);

    function autoDue() {
      if (!F.dueAuto) return;
      if (f.status === 'wait_him' && f.received) { f.due = addDays(f.received, db.settings.review); } else { f.due = ''; }
      dueInp.value = f.due;
    }

    if (F.dueAuto && !f.due) autoDue();
    var row = el('div', 'row'); row.style.marginTop = '14px';
    var save = el('button', '', 'Save'); save.type = 'button';
    var cancel = el('button', 'sec', 'Cancel'); cancel.type = 'button';
    row.appendChild(save); row.appendChild(cancel);
    if (f.id) {
      var del = el('button', 'sec', 'Delete'); del.type = 'button'; var armed = false;
      del.addEventListener('click', function () {
        if (!armed) { armed = true; del.textContent = 'Tap again to delete'; del.className = 'tr-del'; setTimeout(function () { armed = false; del.textContent = 'Delete'; del.className = 'sec'; }, 3500); return; }
        db.items = db.items.filter(function (x) { return x.id !== f.id; }); persist(); view.form = null; render();
      });
      row.appendChild(del);
    }
    card.appendChild(row);
    var err = el('div', 'tr-msg err'); card.appendChild(err);
    cancel.addEventListener('click', function () { view.form = null; render(); });
    save.addEventListener('click', function () {
      if (!f.no.trim() && !f.item.trim()) { err.textContent = 'Add a request no. or an item.'; return; }
      if (f.status === 'wait_him' && !f.due) { err.textContent = 'Set a reply due date.'; return; }
      var now = Date.now(), ex = f.id && db.items.filter(function (x) { return x.id === f.id; })[0];
      if (!ex) ex = findExisting(f.no, f.rev);
      f.no = f.no.trim(); f.rev = String(f.rev || '').trim();
      if (ex) { Object.assign(ex, f, { id: ex.id, updated: now }); }
      else { f.id = uid(); f.created = now; f.updated = now; db.items.push(f); }
      persist(); view.form = null; view.filter = view.filter === 'closed' && f.status !== 'closed' ? 'open' : view.filter; render();
      flash('Saved.');
    });
    trMain.appendChild(card);
  }

  /* ---------- backup / export ---------- */
  function download(name, mime, text) {
    var blob = new Blob([text], { type: mime }), url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
  }
  function csvCell(v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function toCSV() {
    var cols = [['no', 'Request No'], ['rev', 'Rev'], ['cont', 'Contractor'], ['proj', 'Project'], ['item', 'Item'], ['received', 'Received'], ['code', 'Code'], ['due', 'Reply Due'], ['status', 'Status'], ['notes', 'Notes']];
    var rows = [cols.map(function (c) { return c[1]; }).join(',')];
    db.items.forEach(function (it) {
      rows.push(cols.map(function (c) { return csvCell(c[0] === 'status' ? ST[it.status] || it.status : it[c[0]]); }).join(','));
    });
    return '\ufeff' + rows.join('\r\n');
  }
  function renderData() {
    var d = el('details', 'card tr-data'); d.style.marginTop = '0';
    d.appendChild(el('summary', '', 'Backup & settings'));
    var row = el('div', 'row'); row.style.marginTop = '8px';
    var bj = el('button', 'sec', 'Export JSON'), bc = el('button', 'sec', 'Export CSV'), bi = el('button', 'sec', 'Import JSON');
    [bj, bc, bi].forEach(function (b) { b.type = 'button'; row.appendChild(b); });
    var file = el('input'); file.type = 'file'; file.accept = 'application/json,.json'; file.hidden = true; row.appendChild(file);
    d.appendChild(row);
    bj.addEventListener('click', function () {
      download('submittal-tracker-' + today() + '.json', 'application/json', JSON.stringify({ app: 'ramz-tracker', version: 1, exported: new Date().toISOString(), settings: db.settings, items: db.items }, null, 1));
      flash('Backup downloaded.');
    });
    bc.addEventListener('click', function () { download('submittal-tracker-' + today() + '.csv', 'text/csv;charset=utf-8', toCSV()); flash('CSV downloaded.'); });
    bi.addEventListener('click', function () { file.click(); });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var j = JSON.parse(rd.result);
          if (!j || j.app !== 'ramz-tracker' || !Array.isArray(j.items)) throw new Error('bad');
          var added = 0, upd = 0;
          j.items.forEach(function (n) {
            if (!n || typeof n !== 'object' || !n.id) return;
            var clean = { id: String(n.id), no: String(n.no || ''), rev: String(n.rev || ''), cont: String(n.cont || ''), proj: String(n.proj || ''), item: String(n.item || ''), received: String(n.received || ''), code: 'ABCD'.indexOf(n.code) >= 0 && n.code ? n.code : '', due: String(n.due || ''), status: ST[n.status] ? n.status : 'wait_him', notes: String(n.notes || ''), created: +n.created || Date.now(), updated: +n.updated || 0 };
            var ex = db.items.filter(function (x) { return x.id === clean.id; })[0];
            if (!ex) { db.items.push(clean); added++; }
            else if (clean.updated > (ex.updated || 0)) { Object.assign(ex, clean); upd++; }
          });
          persist(); render(); flash('Imported: ' + added + ' new, ' + upd + ' updated.');
        } catch (e) { flash('Not a valid tracker backup.', true); }
      };
      rd.readAsText(f); file.value = '';
    });
    var g = el('div', 'grid2'); g.style.marginTop = '8px';
    function num(label, key, min, max) {
      var w = el('div'); w.appendChild(el('label', '', label));
      var i = el('input'); i.type = 'number'; i.min = min; i.max = max; i.value = db.settings[key]; i.dir = 'ltr';
      i.addEventListener('change', function () { var v = Math.max(min, Math.min(max, parseInt(i.value, 10) || min)); db.settings[key] = v; i.value = v; persist(); tabBadge(); });
      w.appendChild(i); g.appendChild(w);
    }
    num('Due soon (days)', 'soon', 0, 30); num('Default review (days)', 'review', 1, 60);
    d.appendChild(g);
    d.appendChild(el('p', 'hint', 'Data stays on this device only. Export a JSON backup now and then, and before clearing browser data.'));
    trMain.appendChild(d);
  }

  tabBadge();
  window.__ramzTracker = { render: render, setTab: setTab, db: function () { return db; }, reload: function () { load(); render(); } };
})();
