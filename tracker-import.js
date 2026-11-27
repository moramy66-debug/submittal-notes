/* Ramz - Tracker CSV import with column mapping. On-device only. Adds a button inside Backup & settings. */
(function () {
  var KEY = 'ramzTracker.v1';
  var FIELDS = [['no', 'Request no.'], ['rev', 'Rev'], ['cont', 'Contractor'], ['proj', 'Project'], ['item', 'Item'], ['received', 'Received'], ['code', 'Code'], ['due', 'Reply due'], ['status', 'Status'], ['notes', 'Notes']];
  var GUESS = {
    no: /request|req\b|ref|submittal|no\.?$|number|رقم|مسلسل/i, rev: /rev|revision|مراجعة/i, cont: /contractor|مقاول/i,
    proj: /project|مشروع/i, item: /item|description|title|subject|بند|وصف|موضوع|عنوان/i, received: /receiv|submit.*date|date.*submit|استلام|ورود/i,
    code: /code|status.*code|result|كود|اعتماد/i, due: /due|reply|deadline|رد|استحقاق/i, status: /^status|حالة/i, notes: /note|remark|comment|ملاحظ/i
  };
  var tracker = null, t0 = null;
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function pad(n) { return String(n).padStart(2, '0'); }

  function parseCSV(text) {
    text = text.replace(/^\ufeff/, '');
    var first = text.split(/\r?\n/)[0] || '';
    var cands = [',', ';', '\t'], d = ',', best = -1;
    cands.forEach(function (c) { var n = first.split(c).length; if (n > best) { best = n; d = c; } });
    var rows = [], row = [], cur = '', q = false, i, ch;
    for (i = 0; i < text.length; i++) {
      ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === d) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  }
  function normDate(v) {
    v = String(v || '').trim(); if (!v) return '';
    var m;
    v = v.replace(/[\u0660-\u0669]/g, function (c) { return c.charCodeAt(0) - 0x660; });
    if ((m = v.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
    if ((m = v.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/))) { var y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + pad(m[2]) + '-' + pad(m[1]); }
    if (/^\d{5}$/.test(v)) { var d = new Date(Date.UTC(1899, 11, 30) + (+v) * 86400000); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
    return '';
  }
  function normCode(v) { var m = String(v || '').toUpperCase().match(/(?:^|[^A-Z])([ABCD])(?:[^A-Z]|$)/); return m ? m[1] : ''; }
  function normStatus(v, def, code) {
    v = String(v || '').trim().toLowerCase();
    if (!v) return def;
    if (/clos|done|complete|approv|مغلق|منته|معتمد/.test(v)) return 'closed';
    if (/contractor|مقاول/.test(v)) return 'wait_cont';
    if (/open|pending|wait|review|مفتوح|معلق|مراجعة/.test(v)) return 'wait_him';
    return def;
  }

  function open(host) {
    var data = null, map = {};
    var panel = el('div', 'card'); panel.style.marginTop = '10px';
    panel.appendChild(el('h2', '', 'Import CSV'));
    panel.appendChild(el('p', 'hint', 'Export your old log from Excel as CSV, then pick the file. Dates read as day/month/year. Rows with the same request no. and rev update the existing item.'));
    var file = el('input'); file.type = 'file'; file.accept = '.csv,text/csv,text/plain'; panel.appendChild(file);
    var body = el('div'); panel.appendChild(body);
    var msg = el('div', 'tr-msg'); panel.appendChild(msg);
    file.addEventListener('change', function () {
      var f = file.files && file.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        data = parseCSV(String(rd.result));
        if (data.length < 2) { msg.textContent = 'No rows found.'; msg.className = 'tr-msg err'; body.innerHTML = ''; return; }
        msg.textContent = ''; msg.className = 'tr-msg';
        var hdr = data[0];
        map = {};
        FIELDS.forEach(function (fl) {
          var used = Object.keys(map).map(function (k) { return map[k]; });
          for (var i = 0; i < hdr.length; i++) { if (used.indexOf(i) < 0 && GUESS[fl[0]].test(String(hdr[i]).trim())) { map[fl[0]] = i; break; } }
        });
        draw();
      };
      rd.readAsText(f);
    });
    var defStatus = 'wait_him';
    function convert(r) {
      var o = {};
      FIELDS.forEach(function (fl) { var i = map[fl[0]]; o[fl[0]] = i == null || i < 0 ? '' : String(r[i] == null ? '' : r[i]).trim(); });
      var code = normCode(o.code);
      var st = normStatus(o.status, code && map.status == null ? 'closed' : defStatus);
      return { no: o.no, rev: o.rev, cont: o.cont, proj: o.proj, item: o.item, received: normDate(o.received), code: code, due: normDate(o.due), status: st, notes: o.notes };
    }
    function draw() {
      body.innerHTML = '';
      var g = el('div', 'grid2'); g.style.marginTop = '8px';
      FIELDS.forEach(function (fl) {
        var w = el('div'); w.appendChild(el('label', '', fl[1]));
        var s = el('select'); var o0 = el('option', '', '- skip -'); o0.value = '-1'; s.appendChild(o0);
        data[0].forEach(function (h, i) { var o = el('option', '', String(h).trim() || ('Column ' + (i + 1))); o.value = String(i); s.appendChild(o); });
        s.value = map[fl[0]] == null ? '-1' : String(map[fl[0]]);
        s.addEventListener('change', function () { map[fl[0]] = +s.value; draw(); });
        w.appendChild(s); g.appendChild(w);
      });
      body.appendChild(g);
      var w2 = el('div'); w2.appendChild(el('label', '', 'Default status when the column is empty or unmapped'));
      var ds = el('select'); [['wait_him', 'Waiting on me'], ['wait_cont', 'Waiting on contractor'], ['closed', 'Closed']].forEach(function (x) { var o = el('option', '', x[1]); o.value = x[0]; ds.appendChild(o); });
      ds.value = defStatus; ds.addEventListener('change', function () { defStatus = ds.value; draw(); }); w2.appendChild(ds); body.appendChild(w2);
      body.appendChild(el('p', 'hint', 'A row with a code A-D and no status column is imported as Closed.'));
      var rows = data.slice(1).map(convert).filter(function (x) { return x.no || x.item; });
      var pv = el('div', 'hint'); pv.style.marginTop = '8px';
      pv.textContent = rows.length + ' rows ready. Preview:';
      body.appendChild(pv);
      rows.slice(0, 3).forEach(function (x) {
        var c = el('div', 'tr-msg'); c.style.color = 'var(--tx)'; c.style.overflowWrap = 'anywhere';
        c.textContent = [x.no + (x.rev ? ' rev ' + x.rev : ''), x.item, x.received && 'rec ' + x.received, x.due && 'due ' + x.due, x.code && 'code ' + x.code, x.status].filter(Boolean).join(' | ');
        body.appendChild(c);
      });
      var row = el('div', 'row'); row.style.marginTop = '10px';
      var go = el('button', '', 'Import ' + rows.length + ' rows'); go.type = 'button'; if (!rows.length) go.disabled = true;
      var cx = el('button', 'sec', 'Cancel'); cx.type = 'button';
      row.appendChild(go); row.appendChild(cx); body.appendChild(row);
      cx.addEventListener('click', function () { panel.remove(); });
      go.addEventListener('click', function () {
        var db = tracker.db(), added = 0, upd = 0, now = Date.now();
        rows.forEach(function (x) {
          var ex = null;
          if (x.no) db.items.forEach(function (it) { if (!ex && it.no.toLowerCase() === x.no.toLowerCase() && String(it.rev || '') === x.rev) ex = it; });
          if (ex) { Object.keys(x).forEach(function (k) { if (x[k] !== '') ex[k] = x[k]; }); ex.updated = now; upd++; }
          else { x.id = 't' + now.toString(36) + Math.random().toString(36).slice(2, 7) + added; x.created = now; x.updated = now; db.items.push(x); added++; }
        });
        try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { msg.textContent = 'Storage full or blocked'; msg.className = 'tr-msg err'; return; }
        tracker.reload();
        var m = document.getElementById('trMsg'); if (m) { m.textContent = 'Imported: ' + added + ' new, ' + upd + ' updated.'; m.className = 'tr-msg'; }
      });
    }
    host.appendChild(panel);
  }

  function inject() {
    var main = document.getElementById('trackerMain'); if (!main) return;
    var d = main.querySelector('details.tr-data');
    if (!d || d.querySelector('.ti-btn')) return;
    var row = d.querySelector('.row'); if (!row) return;
    var b = el('button', 'sec ti-btn', 'Import CSV'); b.type = 'button';
    row.appendChild(b);
    b.addEventListener('click', function () { if (!d.querySelector('.ti-panel')) { var h = el('div', 'ti-panel'); d.appendChild(h); open(h); } });
  }
  function start() {
    tracker = window.__ramzTracker; if (!tracker) return;
    var main = document.getElementById('trackerMain'); if (!main) return;
    new MutationObserver(inject).observe(main, { childList: true });
    inject();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
