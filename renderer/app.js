/* Zarai Shop Manager - screens. */
(function () {
  'use strict';
  const C = window.Core;

  // ---------- storage bridge (desktop app) with browser fallback for testing ----------
  let memStore = null; // used when browser storage is unavailable
  const api = window.api || {
    async load() { try { return localStorage.getItem('zarai-data'); } catch (e) { return memStore; } },
    async save(json) { try { localStorage.setItem('zarai-data', json); } catch (e) { memStore = json; } return { ok: true }; },
    async exportFile(json, name) { download(name, json, 'application/json'); return { ok: true, path: name }; },
    async saveCsv(name, text) { download(name, text, 'text/csv'); return { ok: true, path: name }; },
    async importFile() {
      return new Promise(res => {
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = '.json,.zarai';
        inp.onchange = () => {
          const f = inp.files[0]; if (!f) return res({ ok: false });
          const r = new FileReader(); r.onload = () => res({ ok: true, text: r.result, path: f.name }); r.readAsText(f);
        };
        inp.click();
      });
    },
    async info() { return { version: 'browser', dataPath: 'Browser storage', platform: 'browser' }; },
    async openBackups() { return { ok: false }; },
    async backupFolder() { return { folder: '', browser: true }; },
    async saveBinary(name, bytes) { download(name, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); return { ok: true, path: name }; },
    async openFile() {
      return new Promise(res => {
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = '.xlsx,.json';
        inp.onchange = () => {
          const f = inp.files[0]; if (!f) return res({ ok: false });
          const r = new FileReader(); r.onload = () => res({ ok: true, bytes: r.result, path: f.name }); r.readAsArrayBuffer(f);
        };
        inp.click();
      });
    },
    async backupNow() { return { ok: true }; },
    saveSync(json) { try { localStorage.setItem('zarai-data', json); } catch (e) { memStore = json; } return { ok: true }; }
  };
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click();
  }

  // ---------- state ----------
  const S = { data: null, shop: null, view: 'dashboard', params: {}, ownerUnlocked: false, info: {} };
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      api.save(JSON.stringify(S.data)).then(r => { if (r && r.ok === false) toast('Could not save: ' + (r.error || ''), true); });
    }, 250);
  }
  window.addEventListener('beforeunload', () => {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; try { api.saveSync(JSON.stringify(S.data)); } catch (e) { /* ignore */ } }
  });
  function commit(msg) { save(); render(); if (msg) toast(msg); }
  const D = () => S.data;
  const own = () => S.data.settings.shopId;
  const viewingOwn = () => S.shop === own();

  // ---------- helpers ----------
  const esc = v => String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const M = C.money, Q = C.qtyFmt;
  const opts = (list, sel, blank) => (blank !== undefined ? `<option value="">${esc(blank)}</option>` : '') +
    list.map(o => { const v = typeof o === 'object' ? o.value : o; const l = typeof o === 'object' ? o.label : o; return `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  const fmtDate = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}-${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m - 1]}-${y}`; };
  const prodName = id => C.productLabel(C.byId(D().products, id));
  const custName = id => { if (!id) return 'Walk-in customer'; const c = C.byId(D().customers, id); return c ? c.name : '(deleted client)'; };
  const supName = id => { if (!id) return 'Cash purchase'; const s = C.byId(D().suppliers, id); return s ? s.name : '(deleted supplier)'; };
  const sortedLive = (arr, key) => C.live(arr).slice().sort((a, b) => String(a[key] || '').localeCompare(String(b[key] || '')));
  const byDateDesc = arr => arr.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const shopCol = () => S.shop === 'all';
  const shopTag = r => shopCol() ? `<span class="badge grey">${esc(C.shopName(D(), r.shopId))}</span>` : '';
  const I = (n, s) => Viz.icon(n, s);
  function stat(label, value, sub, cls) { return `<div class="card stat ${cls || ''}"><div class="label">${esc(label)}</div><div class="value">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`; }
  // Premium KPI tile: icon, value, delta vs previous period, optional sparkline
  function kpi({ label, value, icon, tone, delta, deltaLabel, spark, sub }) {
    let d = '';
    if (delta !== undefined && delta !== null && isFinite(delta)) {
      const upGood = delta >= 0;
      d = `<span class="delta ${upGood ? 'good' : 'bad'}">${I(upGood ? 'up' : 'down', 13)}${Math.abs(Math.round(delta))}%</span><span class="delta-l">${esc(deltaLabel || '')}</span>`;
    }
    return `<div class="kpi tone-${tone || 'green'}"><div class="kpi-top"><span class="kpi-ic">${I(icon || 'chart', 18)}</span><span class="kpi-label">${esc(label)}</span></div>
      <div class="kpi-value">${value}</div><div class="kpi-foot">${d}${sub ? `<span class="delta-l">${sub}</span>` : ''}</div>${spark || ''}</div>`;
  }
  const pct = (a, b) => (b > 0 ? (a - b) / b * 100 : null);
  const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const avatar = (n, big) => `<span class="avatar ${big ? 'big' : ''}" style="--h:${[...String(n)].reduce((a, c) => a + c.charCodeAt(0), 0) % 360}">${esc(initials(n))}</span>`;
  const typePill = t => `<span class="pill type-${esc(String(t || 'Other').toLowerCase())}">${esc(t || 'Other')}</span>`;
  const STATUS = { paid: ['Paid', 'good', 'check'], partial: ['Partly paid', 'warn', 'clock'], unpaid: ['Udhaar', 'bad', 'alert'] };
  const statusPill = s => { const [l, c, ic] = STATUS[C.saleStatus(s)]; return `<span class="pill st-${c}">${I(ic, 12)}${l}</span>`; };
  function panel(title, body, right, cls) {
    return `<div class="panel ${cls || ''}"><div class="panel-head"><h3>${title}</h3>${right ? `<div class="toolbar">${right}</div>` : ''}</div>${body}</div>`;
  }
  const empty = (text, ic) => `<div class="empty">${I(ic || 'box', 28)}<div>${text}</div></div>`;
  async function sha(text) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('zarai:' + text));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function toast(msg, isErr) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.className = 'toast' + (isErr ? ' error' : '');
    clearTimeout(t._h); t._h = setTimeout(() => { t.className = 'toast hidden'; }, 3200);
  }

  // ---------- modal ----------
  function openModal({ title, body, submit, onSubmit, onOpen, wide, xl, cancel, extraFoot }) {
    const m = document.getElementById('modal');
    m.innerHTML = `<div class="modal ${wide ? 'wide' : ''} ${xl ? 'xl' : ''}"><form id="mform" autocomplete="off">
      <div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="ghost small" data-close>${Viz.icon('x', 16)}</button></div>
      <div class="modal-body">${body}</div>
      <div class="modal-foot"><span class="err" id="merr"></span>${extraFoot || ''}
        <button type="button" data-close>${esc(cancel || (onSubmit ? 'Cancel' : 'Close'))}</button>
        ${onSubmit ? `<button type="submit" class="primary">${esc(submit || 'Save')}</button>` : ''}</div>
    </form></div>`;
    m.classList.remove('hidden');
    const form = m.querySelector('#mform');
    m.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
    let dirty = false;
    form.addEventListener('input', () => { dirty = true; });
    form.addEventListener('change', () => { dirty = true; });
    // Click outside (or Escape) closes; if something was typed, ask first.
    m._tryClose = () => {
      if (!dirty || !onSubmit) return closeModal();
      const foot = form.querySelector('.modal-foot');
      if (foot.querySelector('.discard')) return;
      const bar = document.createElement('div'); bar.className = 'discard';
      bar.innerHTML = `<span>${Viz.icon('alert', 16)} Discard your changes?</span><button type="button" class="ghost small" data-k>Keep editing</button><button type="button" class="small danger-solid" data-d>Discard</button>`;
      foot.prepend(bar);
      bar.querySelector('[data-k]').onclick = () => bar.remove();
      bar.querySelector('[data-d]').onclick = closeModal;
    };
    m.onmousedown = e => { m._down = e.target === m; };
    m.onclick = e => { if (e.target === m && m._down) m._tryClose(); };
    form.onsubmit = async e => {
      e.preventDefault();
      if (!onSubmit) return closeModal();
      const fd = Object.fromEntries(new FormData(form).entries());
      try {
        const err = await onSubmit(fd, form);
        if (err) { form.querySelector('#merr').textContent = err; return; }
        closeModal();
      } catch (ex) { form.querySelector('#merr').textContent = ex.message; }
    };
    form.addEventListener('input', () => { const e = form.querySelector('#merr'); if (e) e.textContent = ''; });
    markRequired(form);
    if (onOpen) onOpen(form);
    const first = form.querySelector('input:not([type=hidden]):not([readonly]), select, textarea');
    if (first) first.focus();
    return form;
  }
  function closeModal() { const m = document.getElementById('modal'); m.classList.add('hidden'); m.innerHTML = ''; }
  function confirmBox(title, text, okLabel, onOk) {
    openModal({ title, body: `<p>${text}</p>`, submit: okLabel || 'Yes', onSubmit: () => { onOk(); } });
  }

  // ---------- layout ----------
  const TITLES = {
    dashboard: 'Dashboard', sales: 'Sales', purchases: 'Purchases', stock: 'Stock & Products', customers: 'Clients',
    customer: 'Client account', suppliers: 'Suppliers', supplier: 'Supplier account', expenses: 'Shop Expenses', cardcash: 'Kisan Card Cash',
    reports: 'Reports', owner: "Owner's Section", settings: 'Data & Settings'
  };
  const NAV = [
    ['dashboard', 'home', 'Dashboard'], ['sales', 'receipt', 'Sales'], ['purchases', 'cart', 'Purchases'],
    ['stock', 'box', 'Stock & Products'], ['customers', 'users', 'Clients'], ['suppliers', 'truck', 'Suppliers'],
    ['expenses', 'wallet', 'Shop Expenses'], ['cardcash', 'card', 'Kisan Card Cash'], ['reports', 'chart', 'Reports'], ['-'],
    ['owner', 'lock', "Owner's Section"], ['settings', 'sliders', 'Data & Settings']
  ];
  function nav(view, params) { S.view = view; S.params = params || {}; render(); document.getElementById('view').scrollTop = 0; }

  function render() {
    const d = D();
    hideTip();
    document.getElementById('logo').innerHTML = I('leaf', 20);
    document.getElementById('brandShop').textContent = d.settings.shopName;
    document.getElementById('title').textContent = TITLES[S.view] || '';
    const now = new Date();
    document.getElementById('subtitle').textContent = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const navKey = S.view === 'customer' ? 'customers' : S.view === 'supplier' ? 'suppliers' : S.view;
    const udhaarCount = C.live(d.customers).filter(c => C.customerBalance(d, c.id, 'all') > 0.009).length;
    document.getElementById('nav').innerHTML = NAV.map(n => n[0] === '-' ? '<div class="nav-sep"></div>' :
      `<a data-view="${n[0]}" class="${n[0] === navKey ? 'active' : ''}">${I(n[1], 18)}<span>${n[2]}</span>${n[0] === 'customers' && udhaarCount ? `<b class="nav-badge">${udhaarCount}</b>` : ''}</a>`).join('');
    document.getElementById('footInfo').innerHTML = `<div class="foot-card"><div>${I('check', 14)} Saved on this computer</div><div class="hint">Version ${esc(S.info.version || '')}</div></div>`;

    const top = document.getElementById('topRight');
    let html = '';
    if (d.shops.length > 1 && S.view !== 'owner' && S.view !== 'settings') {
      const list = [{ value: own(), label: d.settings.shopName + ' (this laptop)' }]
        .concat(d.shops.filter(s => s.id !== own()).map(s => ({ value: s.id, label: s.name })))
        .concat([{ value: 'all', label: 'All shops combined' }]);
      html += `<select id="shopSel" class="shop-sel">${opts(list, S.shop)}</select>`;
    }
    const nAl = activeAlerts().length, lb = d.settings.lastBackupAt;
    html += `<div class="bell-wrap"><button class="icon-btn ${S.bellOpen ? 'on' : ''}" data-act="toggleBell" title="Notifications">${I('bell', 18)}${nAl ? `<b class="bell-badge">${nAl > 9 ? '9+' : nAl}</b>` : ''}</button>${S.bellOpen ? bellPanel() : ''}</div>`;
    html += `<button data-act="backupNow" title="${lb ? 'Last backup ' + new Date(lb).toLocaleString('en-GB') : 'No backup yet'}">${I('cloud', 16)} Backup</button>`;
    if (S.view !== 'owner' && S.view !== 'settings') html += `<button class="primary" data-act="newSale" title="Shortcut: N">${I('plus', 16)} New sale</button>`;
    top.innerHTML = html;
    const ss = top.querySelector('#shopSel'); if (ss) ss.onchange = e => { S.shop = e.target.value; render(); };
    document.getElementById('banner').innerHTML = !viewingOwn() && S.view !== 'owner' && S.view !== 'settings'
      ? `<div class="banner">${I('eye', 16)} Viewing <b>${esc(S.shop === 'all' ? 'all shops combined' : C.shopName(d, S.shop))}</b>. New records are saved to <b>${esc(d.settings.shopName)}</b>.</div>` : '';

    const v = document.getElementById('view');
    const fn = VIEWS[S.view] || VIEWS.dashboard;
    v.innerHTML = `<div class="page">${fn()}</div>`;
    v.querySelectorAll('.panel > table').forEach(t => { const w = document.createElement('div'); w.className = 'table-wrap'; t.parentNode.insertBefore(w, t); w.appendChild(t); });
    markRequired(v);
    if (AFTER[S.view]) AFTER[S.view](v);
  }

  // ---------- chart tooltip ----------
  function hideTip() { const t = document.getElementById('vizTip'); if (t) t.className = 'viz-tip hidden'; document.querySelectorAll('.viz .guide').forEach(g => g.style.opacity = 0); document.querySelectorAll('.viz .gdot').forEach(g => g.setAttribute('opacity', 0)); }
  document.addEventListener('mouseover', e => {
    const el = e.target.closest('[data-tip]');
    const t = document.getElementById('vizTip');
    if (!el) { if (!t.classList.contains('hidden')) hideTip(); return; }
    const [head, ...rest] = el.dataset.tip.split('\n');
    t.innerHTML = `<b>${esc(head)}</b>${rest.map(r => `<div>${esc(r)}</div>`).join('')}`;
    t.className = 'viz-tip';
    const svg = el.closest('svg');
    if (svg && el.dataset.gx) {
      const g = svg.querySelector('.guide'), dot = svg.querySelector('.gdot');
      g.setAttribute('x1', el.dataset.gx); g.setAttribute('x2', el.dataset.gx); g.style.opacity = 1;
      dot.setAttribute('cx', el.dataset.gx); dot.setAttribute('cy', el.dataset.gy); dot.setAttribute('opacity', 1);
    }
  });
  document.addEventListener('mousemove', e => {
    const t = document.getElementById('vizTip');
    if (t.classList.contains('hidden')) return;
    const w = t.offsetWidth, h = t.offsetHeight;
    let x = e.clientX + 14, y = e.clientY - h - 12;
    if (x + w > window.innerWidth - 8) x = e.clientX - w - 14;
    if (y < 8) y = e.clientY + 16;
    t.style.left = x + 'px'; t.style.top = y + 'px';
  });


  // Searchable dropdown on top of a normal <select>: type any part of the name, code, ingredient or company.
  // The <select> stays the source of truth, so the rest of the form logic is unchanged.
  function searchSelect(sel, extra) {
    if (!sel || sel.disabled || sel.dataset.combo) return;
    sel.dataset.combo = '1';
    const wrap = document.createElement('div'); wrap.className = 'combo';
    sel.parentNode.insertBefore(wrap, sel); wrap.appendChild(sel); sel.classList.add('combo-sel');
    const inp = document.createElement('input'); inp.type = 'text'; inp.className = 'combo-in'; inp.autocomplete = 'off';
    inp.placeholder = (sel.options[0] && !sel.options[0].value ? sel.options[0].text.replace('…', '') : 'Choose') + ' — type to search';
    wrap.insertBefore(inp, sel);
    const items = [...sel.options].filter(o => o.value).map(o => ({ v: o.value, l: o.text, s: (o.text + ' ' + (extra ? extra(o.value) : '')).toLowerCase() }));
    const short = l => l.split(/\s+·\s+/)[0];
    const cur = () => { const it = items.find(i => i.v === sel.value); return it ? short(it.l) : ''; };
    inp.value = cur();
    let list = null, shown = [], act = 0;
    const close = () => { if (list) { list.remove(); list = null; } };
    const place = () => {
      if (!list) return;
      const r = inp.getBoundingClientRect(), h = Math.min(320, window.innerHeight - 20);
      const below = window.innerHeight - r.bottom - 8;
      list.style.left = Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 380) - 8)) + 'px';
      list.style.width = Math.max(r.width, 380) + 'px';
      list.style.maxHeight = Math.max(160, Math.min(h, below > 200 ? below : r.top - 8)) + 'px';
      if (below > 200 || below > r.top) { list.style.top = (r.bottom + 4) + 'px'; list.style.bottom = ''; }
      else { list.style.bottom = (window.innerHeight - r.top + 4) + 'px'; list.style.top = ''; }
    };
    const paint = () => {
      list.innerHTML = shown.length ? shown.slice(0, 80).map((it, i) => {
        const [main, ...rest] = it.l.split(/\s+·\s+/);
        return `<div class="combo-opt ${i === act ? 'on' : ''} ${it.v === sel.value ? 'sel' : ''}" data-i="${i}"><b>${esc(main)}</b>${rest.length ? `<span>${esc(rest.join(' · '))}</span>` : ''}</div>`;
      }).join('') + (shown.length > 80 ? `<div class="combo-more">${shown.length - 80} more — keep typing to narrow down</div>` : '')
        : `<div class="combo-more">No product matches “${esc(inp.value)}”</div>`;
      const on = list.querySelector('.combo-opt.on'); if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const open = q => {
      const words = (q || '').toLowerCase().split(/\s+/).filter(Boolean);
      shown = items.filter(it => words.every(w => it.s.includes(w)));
      act = Math.max(0, shown.findIndex(it => it.v === sel.value));
      if (!list) {
        list = document.createElement('div'); list.className = 'combo-list';
        list.addEventListener('mousedown', e => { e.preventDefault(); const o = e.target.closest('.combo-opt'); if (o) pick(shown[+o.dataset.i]); });
        document.body.appendChild(list);
      }
      place(); paint();
    };
    const pick = it => {
      if (!it) return;
      close(); inp.value = short(it.l);
      if (sel.value !== it.v) { sel.value = it.v; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    };
    inp.addEventListener('focus', () => { inp.select(); open(''); });
    inp.addEventListener('click', () => { if (!list) open(''); });
    inp.addEventListener('input', () => open(inp.value));
    inp.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!list) return open(''); act = Math.max(0, Math.min(Math.min(shown.length, 80) - 1, act + (e.key === 'ArrowDown' ? 1 : -1))); paint(); }
      else if (e.key === 'Enter') { if (list) { e.preventDefault(); pick(shown[act]); } }
      else if (e.key === 'Escape') { if (list) { e.preventDefault(); e.stopPropagation(); close(); inp.value = cur(); } }
      else if (e.key === 'Tab' && list && inp.value && shown.length && inp.value !== cur()) pick(shown[act]);
    });
    inp.addEventListener('blur', () => setTimeout(() => { close(); inp.value = cur(); }, 120));
    const onScroll = e => { if (list && !list.contains(e.target)) place(); };
    window.addEventListener('scroll', onScroll, true); window.addEventListener('resize', onScroll);
    sel.addEventListener('change', () => { inp.value = cur(); });
    new MutationObserver(() => { if (!document.body.contains(wrap)) { close(); window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onScroll); } })
      .observe(document.body, { childList: true, subtree: true });
  }
  const productSearchText = id => { const p = C.byId(D().products, id); return p ? [p.code, p.packSize, p.composition, p.company, p.category].filter(Boolean).join(' ') : ''; };

  // ======================================================================
  // DASHBOARD
  // ======================================================================
  function viewDashboard() {
    const d = D(), shop = S.shop, tdy = C.today();
    const db = C.dashboard(d, shop);
    rangeBar('d');
    const from = S.params.from, to = S.params.to, pn = periodName();
    const r = C.report(d, shop, from, to);
    const span = Math.round((new Date(to) - new Date(from)) / 864e5) + 1;
    const mLabel = k => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+k.slice(5, 7) - 1];
    const nMonths = Math.max(1, (+to.slice(0, 4) - +from.slice(0, 4)) * 12 + (+to.slice(5, 7) - +from.slice(5, 7)) + 1);
    const months = C.monthlySeries(d, shop, Math.max(nMonths, 2), to);
    const daily = C.dailySeries(d, shop, Math.min(Math.max(span, 7), 62), to);
    const cats = C.categorySales(d, shop, from, to);
    const greeting = (h => h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening')(new Date().getHours());
    const who = d.settings.ownerName ? ', ' + d.settings.ownerName : '';
    const margin = r.revenue ? Math.round(r.grossProfit / r.revenue * 100) : 0;

    const kpis = `<div class="kpis five">
      ${kpi({ label: 'Sales — ' + pn, value: M(r.revenue), icon: 'trend', tone: 'blue', sub: r.salesCount + ' bills · today ' + M(db.today.revenue), spark: Viz.spark(daily.slice(-14).map(x => x.revenue), Viz.SERIES[0]) })}
      ${kpi({ label: 'Net profit before stock loss', value: M(r.netBeforeStock), icon: 'coins', tone: r.netBeforeStock >= 0 ? 'green' : 'red', sub: 'Gross ' + M(r.grossProfit) + ' (' + margin + '%)' + (r.cardCommission ? ' + card ' + C.moneyShort(r.cardCommission) : '') + ' − expenses ' + C.moneyShort(r.expenseTotal) })}
      ${kpi({ label: 'Net profit after stock loss', value: M(r.netProfit), icon: 'coins', tone: r.netProfit >= 0 ? 'green' : 'red', sub: r.stockLoss ? 'Stock lost (expired, damaged…) ' + M(r.stockLoss) : 'No stock lost in this period' })}
      ${kpi({ label: 'Udhaar to collect', value: M(db.udhaarTotal), icon: 'users', tone: 'amber', sub: db.udhaarCount + ' client' + (db.udhaarCount === 1 ? '' : 's') })}
      ${kpi({ label: 'Stock value (at cost)', value: M(db.stockValue), icon: 'box', tone: 'blue', sub: 'Right now' })}
    </div>`;

    const trend = span > 62
      ? panel('Sales by month — ' + pn, `<div class="chart">${Viz.area(months.map(m => ({ value: m.revenue, label: mLabel(m.month) + ' ' + m.month.slice(2, 4), tip: mLabel(m.month) + ' ' + m.month.slice(0, 4) + '\n' + M(m.revenue) })), { fmt: C.moneyShort, label: 'Monthly sales' })}</div>`, `<span class="hint">Total ${M(r.revenue)}</span>`, 'span2')
      : panel('Daily sales — ' + pn, `<div class="chart">${Viz.area(daily.map(x => ({ value: x.revenue, label: x.date.slice(8) + ' ' + mLabel(x.date), tip: fmtDate(x.date) + '\n' + M(x.revenue) + ' · ' + x.count + ' sale' + (x.count === 1 ? '' : 's') })), { fmt: C.moneyShort, label: 'Daily sales' })}</div>`, `<span class="hint">Total ${M(r.revenue)}</span>`, 'span2');

    const credit = C.round2(r.revenue - C.sum(C.live(d.sales).filter(s => C.inShop(s, shop) && C.inRange(s, from, to)), s => s.paid));
    const mix = panel('How sales were paid — ' + pn, `<div class="panel-body">
        <div class="hero-num">${M(r.revenue)}<span>total sales</span></div>
        ${Viz.split([{ label: 'Paid at sale', value: C.round2(r.revenue - credit), color: Viz.SERIES[0] }, { label: 'Given on udhaar', value: credit, color: Viz.SERIES[1] }], { fmt: M })}
        <div class="mini-stats"><div><span>Udhaar collected</span><b>${M(r.collected)}</b></div><div><span>Cash in</span><b>${M(r.cashIn)}</b></div></div>
      </div>`);

    const shown = months.slice(-12);
    const monthly = panel('Sales vs expenses by month' + (months.length > 12 ? ' (last 12)' : ''), `<div class="chart">${Viz.bars(shown.map(m => mLabel(m.month)), [
      { name: 'Sales', values: shown.map(m => m.revenue) }, { name: 'Shop expenses', values: shown.map(m => m.expenses) }], { fmt: C.moneyShort, tipFmt: M, label: 'Monthly sales and expenses', width: 560 })}
      <div class="chart-foot">${shown.slice(-6).map(m => `<div><span>${mLabel(m.month)} profit</span><b class="${m.netProfit >= 0 ? 'ok' : 'neg'}">${C.moneyShort(m.netProfit)}</b></div>`).join('')}</div></div>`);

    const catPanel = panel('Sales by category — ' + pn, cats.length ? `<div class="panel-body">${Viz.hbars(cats.map(c => ({ label: c.category, value: c.revenue })), { fmt: C.moneyShort })}</div>` : empty('No sales in this period', 'tag'));

    const warn = d.settings.expiryWarnDays;
    const alerts = [];
    db.expired.forEach(s => s.batches.filter(b => C.batchStatus(b, warn) === 'expired').forEach(b => alerts.push({ cls: 'bad', ic: 'alert', t: s.product.name, sub: `Batch ${b.batchNo || '-'} expired ${fmtDate(b.expiry)} · ${Q(b.qty)} left`, id: s.product.id })));
    db.expiring.forEach(s => s.batches.filter(b => C.batchStatus(b, warn) === 'expiring').forEach(b => alerts.push({ cls: 'warn', ic: 'clock', t: s.product.name, sub: `Batch ${b.batchNo || '-'} expires ${fmtDate(b.expiry)} · ${Q(b.qty)} left`, id: s.product.id })));
    db.low.forEach(s => alerts.push({ cls: 'info', ic: 'box', t: s.product.name, sub: `Low stock: ${Q(s.sellable)} ${s.product.unit || ''} left (reorder at ${Q(s.product.reorderLevel)})`, id: s.product.id }));
    const alertPanel = panel(`Needs attention ${alerts.length ? `<span class="count">${alerts.length}</span>` : ''}`, alerts.length ? `<div class="list">${alerts.slice(0, 8).map(a => `<div class="li click" data-act="openProduct" data-id="${a.id}"><span class="li-ic ${a.cls}">${I(a.ic, 16)}</span><div><b>${esc(a.t)}</b><div class="hint">${esc(a.sub)}</div></div></div>`).join('')}</div>` : empty('All good — no expiry or stock alerts', 'check'));

    const ud = panel('Top udhaar', db.topUdhaar.length ? `<div class="list">${db.topUdhaar.slice(0, 6).map(x => `<div class="li click" data-act="clientModal" data-id="${x.c.id}">${avatar(x.c.name)}<div><b>${esc(x.c.name)}</b><div class="hint">${esc([x.c.type, x.c.village].filter(Boolean).join(' · '))}</div></div><b class="neg">${M(x.bal)}</b></div>`).join('')}</div>` : empty('No udhaar outstanding', 'check'), `<button class="ghost small" data-act="go" data-view="customers">View all</button>`);

    return `<div class="hello"><div><h2>${greeting}${esc(who)}</h2><p>Here's how ${esc(shop === 'all' ? 'your shops are' : C.shopName(d, shop) + ' is')} doing.</p></div>
        <div class="toolbar"><button data-act="newPurchase">${I('cart', 16)} New purchase</button><button data-act="receivePayment">${I('coins', 16)} Receive payment</button><button data-act="newExpense">${I('wallet', 16)} Add expense</button></div></div>
      <div class="panel period-bar"><div class="toolbar">${rangeBar('d')}</div></div>
      ${kpis}<div class="grid-3">${trend}${mix}</div><div class="grid-2">${monthly}${catPanel}</div><div class="grid-2">${alertPanel}${ud}</div>`;
  }

  // ======================================================================
  // SALES
  // ======================================================================
  const ALL = () => C.firstActivityDate(D(), S.shop);
  function presets() {
    const t = C.today();
    return [['All time', ALL(), t], ['Today', t, t], ['This month', C.monthStart(), t], ['Last 30 days', C.addDays(t, -30), t], ['This year', t.slice(0, 4) + '-01-01', t]];
  }
  function rangeBar(prefix) {
    const p = S.params;
    if (!p.from) p.from = ALL();
    if (!p.to) p.to = C.today();
    const hit = presets().findIndex(([, f, t]) => p.from === f && p.to === t);
    const pre = presets().map(([l, f, t], i) => `<button type="button" class="seg-btn ${i === hit ? 'on' : ''}" data-act="preset" data-from="${f}" data-to="${t}">${l}</button>`).join('');
    return `<label style="margin:0">From</label><input type="date" id="${prefix}From" value="${p.from}">
      <label style="margin:0">To</label><input type="date" id="${prefix}To" value="${p.to}"><span class="presets">${pre}</span>`;
  }
  function periodName() {
    const p = S.params, hit = presets().find(([, f, t]) => p.from === f && p.to === t);
    return hit ? hit[0].toLowerCase() : fmtDate(p.from) + ' – ' + fmtDate(p.to);
  }
  function bindRange(v, prefix) {
    const f = v.querySelector('#' + prefix + 'From'), t = v.querySelector('#' + prefix + 'To');
    if (f) f.onchange = () => { S.params.from = f.value; render(); };
    if (t) t.onchange = () => { S.params.to = t.value; render(); };
  }

  function viewSales() {
    const p = S.params, q = (p.q || '').toLowerCase(), tab = p.tab || 'all';
    const from = p.from || ALL(), to = p.to || C.today();
    const inPeriod = C.live(D().sales).filter(s => C.inShop(s, S.shop) && C.inRange(s, from, to));
    const list = byDateDesc(inPeriod)
      .filter(s => tab === 'all' || (tab === 'paid' ? C.saleStatus(s) === 'paid' : C.saleStatus(s) !== 'paid'))
      .filter(s => !p.method || (C.num(s.paid) > 0 && (s.payMethod || 'Cash') === p.method))
      .filter(s => !q || custName(s.customerId).toLowerCase().includes(q) || String(s.invoiceNo).toLowerCase().includes(q));
    const total = C.sum(inPeriod, s => s.total), paid = C.sum(inPeriod, s => s.paid), due = C.round2(total - paid);
    const nUdh = inPeriod.filter(s => C.saleStatus(s) !== 'paid').length;
    const rows = list.map(s => {
      const dueS = C.round2(s.total - s.paid), c = C.byId(D().customers, s.customerId);
      return `<tr class="click" data-act="viewSale" data-id="${s.id}"><td class="muted">${fmtDate(s.date)}</td><td><b>${esc(s.invoiceNo)}</b> ${shopTag(s)}</td>
        <td><div class="who">${s.customerId ? avatar(custName(s.customerId)) : `<span class="avatar walk">${I('users', 14)}</span>`}<div><div>${esc(custName(s.customerId))}</div>${c ? `<div class="hint">${esc(c.type || '')}</div>` : ''}</div></div></td>
        <td class="num">${M(s.total)}</td><td class="num">${M(s.paid)}${C.num(s.paid) > 0 ? `<div class="hint">${esc(s.payMethod || 'Cash')}</div>` : ''}</td><td class="num ${dueS > 0 ? 'neg' : 'muted'}">${dueS > 0 ? M(dueS) : '—'}</td><td>${statusPill(s)}</td>
        <td class="num actions"><button class="ghost small" data-act="viewSale" data-id="${s.id}" title="View / print">${I('eye', 15)}</button>
        ${dueS > 0 && s.customerId ? `<button class="ghost small" data-act="collect" data-id="${s.id}" title="Collect payment">${I('coins', 15)}</button>` : ''}
        ${s.shopId === own() ? `<button class="ghost small danger" data-act="voidSale" data-id="${s.id}" title="Cancel sale">${I('trash', 15)}</button>` : ''}</td></tr>`;
    }).join('');
    const tabs = [['all', 'All sales', inPeriod.length], ['paid', 'Paid', inPeriod.length - nUdh], ['udhaar', 'Udhaar', nUdh]]
      .map(([k, l, n]) => `<button class="seg ${tab === k ? 'on' : ''}" data-act="salesTab" data-tab="${k}">${l}<span>${n}</span></button>`).join('');
    return `<div class="kpis">
        ${kpi({ label: 'Sales', value: M(total), icon: 'receipt', tone: 'blue', sub: inPeriod.length + ' bills' })}
        ${kpi({ label: 'Received', value: M(paid), icon: 'coins', tone: 'green', sub: total ? Math.round(paid / total * 100) + '% of sales' : '' })}
        ${kpi({ label: 'Given on udhaar', value: M(due), icon: 'clock', tone: 'amber', sub: nUdh + ' bills not fully paid' })}
      </div>
      <div class="panel"><div class="panel-head"><div class="segs">${tabs}</div><div class="toolbar"><select id="smeth" title="Paid by">${opts(C.PAY_METHODS, p.method || '', 'All payment methods')}</select>${rangeBar('s')}
        <div class="search">${I('search', 16)}<input id="sq" placeholder="Client or bill no." value="${esc(p.q || '')}"></div></div></div>
      ${rows ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Bill</th><th>Client</th><th class="num">Total</th><th class="num">Paid</th><th class="num">Udhaar</th><th>Status</th><th></th></tr></thead>
      <tbody>${rows}</tbody><tfoot><tr><td colspan="3">${list.length} sale(s)</td><td class="num">${M(C.sum(list, s => s.total))}</td><td class="num">${M(C.sum(list, s => s.paid))}</td><td class="num">${M(C.sum(list, s => s.total - s.paid))}</td><td colspan="2"></td></tr></tfoot></table></div>`
      : empty('No sales here for this period.', 'receipt')}</div>`;
  }
  function afterSales(v) {
    bindRange(v, 's');
    v.querySelector('#smeth').onchange = e => { S.params.method = e.target.value; render(); };
    const sq = v.querySelector('#sq');
    sq.oninput = () => { S.params.q = sq.value; clearTimeout(sq._t); sq._t = setTimeout(() => { render(); const n = document.getElementById('sq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
  }

  // New sale / edit sale. Customer is chosen explicitly: Walk-in, Existing client or New client.
  function newSale(prefCustomer, editId) {
    const d = D();
    const editing = editId ? C.byId(d.sales, editId) : null;
    const products = sortedLive(d.products, 'name');
    if (!products.length) return toast('Add products first (Stock & Products).', true);
    const stock = {};
    C.stockSummary(d, own()).forEach(s => { stock[s.product.id] = s.sellable; });
    if (editing) (editing.items || []).forEach(it => { stock[it.productId] = C.round2((stock[it.productId] || 0) + C.num(it.qty)); });
    const prodOpts = products.slice().sort((a, b) => ((stock[b.id] || 0) > 0) - ((stock[a.id] || 0) > 0) || C.productLabel(a).localeCompare(C.productLabel(b))).map(p => ({ value: p.id, label: `${C.productLabel(p)}  ·  ${(stock[p.id] || 0) > 0 ? Q(stock[p.id]) + ' ' + (p.unit || '') + ' in stock' : 'out of stock'}` }));
    const clients = sortedLive(d.customers, 'name');
    const startClient = editing ? editing.customerId : prefCustomer;
    const body = `<div class="sale">
      <div class="sale-main">
        <div class="sale-meta"><div class="field"><label>Date</label><input type="date" name="date" value="${editing ? editing.date : C.today()}" required></div>
          <div class="field"><label>Bill no.</label><input name="invoiceNo" class="auto" readonly tabindex="-1" value="${esc(editing ? editing.invoiceNo : C.nextNo(d, 'sales', own()))}" title="Numbered automatically"></div></div>
        <div class="field"><label>Customer</label>
          <div class="segs mode" id="mode"><button type="button" class="seg" data-m="walk">${I('users', 15)} Walk-in</button><button type="button" class="seg" data-m="existing">${I('search', 15)} Existing client</button><button type="button" class="seg" data-m="new">${I('userPlus', 15)} New client</button></div>
          <div id="clientArea"></div></div>
        <div class="items-head"><h4>Items</h4><button type="button" class="ghost small" id="addLine">${I('plus', 14)} Add item</button></div>
        <div class="table-wrap lines-wrap"><table class="lines"><thead><tr><th style="width:48%">Product</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Amount</th><th></th></tr></thead><tbody id="lines"></tbody></table></div>
        <div class="field" style="margin-top:12px"><label>Notes</label><input name="notes" placeholder="Optional" value="${esc(editing ? editing.notes : '')}"></div>
      </div>
      <aside class="sale-side">
        <div class="sum-row"><span>Subtotal</span><b id="sub">Rs 0</b></div>
        <div class="sum-row"><span>Discount</span><input type="number" step="any" min="0" name="discount" value="${editing ? C.num(editing.discount) : 0}"></div>
        <div class="sum-total"><span>Total</span><b id="tot">Rs 0</b></div>
        <div class="field"><label>Amount received now</label><input type="number" step="any" min="0" name="paid" value="${editing ? C.num(editing.paid) : 0}" class="paid-input" required></div>
        <div class="quick"><button type="button" class="ghost small" id="payFull">Full amount</button><button type="button" class="ghost small" id="payNone">Nothing (udhaar)</button></div>
        <div id="payBox"><div class="field"><label>Paid by</label><div class="methods" id="methods">${C.PAY_METHODS.map(m => `<button type="button" class="mth ${(editing ? editing.payMethod || 'Cash' : 'Cash') === m ? 'on' : ''}" data-m="${m}">${esc(m)}</button>`).join('')}</div>
          <input type="hidden" name="payMethod" value="${esc(editing ? editing.payMethod || 'Cash' : 'Cash')}"></div>
          <div class="field" id="refField"><label id="refLabel">Reference / transaction no.</label><input name="payRef" placeholder="Optional" value="${esc(editing ? editing.payRef || '' : '')}"></div></div>
        <div id="status" class="sale-status"></div>
        <div id="after" class="hint"></div>
      </aside></div>`;
    openModal({
      title: editing ? 'Edit sale ' + (editing.invoiceNo || '') : 'New sale', xl: true, body,
      submit: editing ? 'Save changes' : 'Save sale',
      extraFoot: editing ? '' : `<button type="button" id="savePrint">${I('printer', 16)} Save & print</button>`,
      onOpen(form) {
        const tb = form.querySelector('#lines'), area = form.querySelector('#clientArea');
        let paidTouched = !!editing;
        const st = { mode: startClient ? 'existing' : 'walk', client: startClient || '', q: '', name: '', type: 'Farmer', phone: '', village: '' };
        form._st = st;

        const drawClient = () => {
          form.querySelectorAll('#mode .seg').forEach(b => b.classList.toggle('on', b.dataset.m === st.mode));
          if (st.mode === 'walk') {
            area.innerHTML = `<div class="client-card walk">${I('users', 18)}<div><b>Walk-in customer</b><div class="hint">No account is created. Must pay the full amount.</div></div></div>`;
          } else if (st.mode === 'existing' && st.client) {
            const c = C.byId(d.customers, st.client), bal = C.customerBalance(d, c.id, 'all') - (editing && editing.customerId === c.id ? C.num(editing.total) - C.num(editing.paid) : 0);
            area.innerHTML = `<div class="client-card">${avatar(c.name)}<div><b>${esc(c.name)}</b> ${typePill(c.type)}<div class="hint">${esc([c.village, c.phone].filter(Boolean).join(' · ') || 'Existing client')}</div></div>
              <div class="cc-bal"><span>Current udhaar</span><b class="${bal > 0.009 ? 'neg' : 'ok'}">${M(bal)}</b></div><button type="button" class="ghost small" id="chg">Change</button></div>`;
            area.querySelector('#chg').onclick = () => { st.client = ''; drawClient(); area.querySelector('#cl').focus(); };
          } else if (st.mode === 'existing') {
            area.innerHTML = `<div class="search big">${I('search', 18)}<input id="cl" autocomplete="off" placeholder="Type a client's name, village or phone…" value="${esc(st.q)}"></div><div id="res" class="results"></div>`;
            const cl = area.querySelector('#cl'), res = area.querySelector('#res');
            const drawRes = () => {
              const q = st.q.trim().toLowerCase();
              if (!clients.length) { res.innerHTML = `<div class="hint">No clients yet. Use <b>New client</b>.</div>`; return; }
              if (!q && !st.open) { res.innerHTML = ''; return; }
              const m = clients.filter(c => !q || (c.name + ' ' + (c.village || '') + ' ' + (c.phone || '')).toLowerCase().includes(q));
              res.innerHTML = m.map(c => { const b = C.customerBalance(d, c.id, 'all'); return `<div class="sug" data-id="${c.id}">${avatar(c.name)}<div><b>${esc(c.name)}</b><div class="hint">${esc([c.type, c.village, c.phone].filter(Boolean).join(' · '))}</div></div>${b > 0.009 ? `<span class="neg">${M(b)}</span>` : ''}</div>`; }).join('')
                + (q ? `<button type="button" class="ghost small add-new" id="asNew">${I('userPlus', 14)} Add “${esc(st.q.trim())}” as a new client</button>` : '');
              if (!m.length && q) res.innerHTML = `<div class="hint" style="padding:8px 10px">No client matches “${esc(st.q.trim())}”.</div>` + res.innerHTML;
              res.querySelectorAll('.sug').forEach(el => el.onmousedown = e => { e.preventDefault(); st.client = el.dataset.id; st.q = ''; st.open = false; drawClient(); });
              const an = res.querySelector('#asNew'); if (an) an.onmousedown = e => { e.preventDefault(); st.mode = 'new'; st.name = st.q.trim(); st.open = false; drawClient(); };
            };
            cl.oninput = () => { st.q = cl.value; st.open = true; drawRes(); };
            cl.onfocus = () => { st.open = true; drawRes(); };
            cl.onblur = () => setTimeout(() => { if (!area.contains(document.activeElement)) { st.open = false; if (area.querySelector('#res')) drawRes(); } }, 120);
            drawRes();
          } else {
            const dup = clients.find(c => c.name.toLowerCase() === st.name.trim().toLowerCase());
            area.innerHTML = `<div class="client-card new"><div class="new-grid">
                <div class="field"><label>Client name</label><input id="ncName" required placeholder="Full name" value="${esc(st.name)}"></div>
                <div class="field"><label>Client type</label><select id="ncType" required>${opts(C.CLIENT_TYPES, st.type)}</select></div>
                <div class="field"><label>Phone</label><input id="ncPhone" placeholder="Optional" value="${esc(st.phone)}"></div>
                <div class="field"><label>Village / area</label><input id="ncVillage" placeholder="Optional" value="${esc(st.village)}"></div></div>
                <div id="dup">${dup ? dupNote(dup) : '<div class="hint">This client will be saved to Clients with the sale.</div>'}</div></div>`;
            markRequired(area);
            const bindDup = () => { const b = area.querySelector('#useEx'); if (b) b.onclick = () => { st.mode = 'existing'; st.client = b.dataset.id; drawClient(); }; };
            area.querySelector('#ncName').oninput = e => {
              st.name = e.target.value;
              const dp = clients.find(c => c.name.toLowerCase() === st.name.trim().toLowerCase());
              area.querySelector('#dup').innerHTML = dp ? dupNote(dp) : '<div class="hint">This client will be saved to Clients with the sale.</div>';
              bindDup(); recalc();
            };
            area.querySelector('#ncType').onchange = e => { st.type = e.target.value; };
            area.querySelector('#ncPhone').oninput = e => { st.phone = e.target.value; };
            area.querySelector('#ncVillage').oninput = e => { st.village = e.target.value; };
            bindDup();
          }
          recalc();
        };
        const dupNote = c => `<div class="dup">${I('alert', 15)} <span><b>${esc(c.name)}</b> is already a client.</span><button type="button" class="ghost small" id="useEx" data-id="${c.id}">Use existing client</button></div>`;
        form.querySelectorAll('#mode .seg').forEach(b => b.onclick = () => {
          st.mode = b.dataset.m; drawClient();
          const f = area.querySelector('#cl, #ncName'); if (f) f.focus();
        });

        const addLine = pre => {
          const tr = document.createElement('tr');
          tr.innerHTML = `<td><select data-f="p">${opts(prodOpts, pre ? pre.productId : '', 'Choose product…')}</select><div class="line-warn" data-f="w"></div></td>
            <td><input data-f="q" type="number" step="any" min="0" class="num-in" value="${pre ? pre.qty : ''}"></td>
            <td><input data-f="r" type="number" step="any" min="0" class="num-in" value="${pre ? pre.price : ''}"></td>
            <td class="num" data-f="a">—</td><td><button type="button" class="ghost small" data-rm title="Remove">${I('x', 14)}</button></td>`;
          tb.appendChild(tr);
          const sel = tr.querySelector('[data-f=p]');
          const setReq = () => { const on = !!sel.value; tr.querySelector('[data-f=q]').required = on; tr.querySelector('[data-f=r]').required = on; };
          searchSelect(sel, productSearchText);
          sel.onchange = e => {
            const pr = C.byId(d.products, e.target.value); if (pr) tr.querySelector('[data-f=r]').value = pr.salePrice || '';
            setReq(); if (tr === tb.lastElementChild && sel.value) addLine();
            recalc(); tr.querySelector('[data-f=q]').focus();
          };
          tr.querySelector('[data-rm]').onclick = () => { tr.remove(); if (!tb.children.length) addLine(); recalc(); };
          tr.querySelectorAll('input').forEach(i => i.oninput = recalc);
          setReq();
        };
        const named = () => st.mode === 'existing' ? !!st.client : st.mode === 'new' ? !!st.name.trim() : false;
        const recalc = () => {
          let sub = 0; const usedQty = {};
          tb.querySelectorAll('tr').forEach(tr => {
            const pid = tr.querySelector('[data-f=p]').value, q = C.num(tr.querySelector('[data-f=q]').value);
            const a = q * C.num(tr.querySelector('[data-f=r]').value);
            tr.querySelector('[data-f=a]').textContent = a ? M(a) : '—'; sub += a;
            usedQty[pid] = (usedQty[pid] || 0) + q;
            tr.querySelector('[data-f=w]').textContent = pid && usedQty[pid] > (stock[pid] || 0) + 1e-9 ? 'Only ' + Q(stock[pid] || 0) + ' in stock' : '';
          });
          const tot = Math.max(0, C.round2(sub - C.num(form.discount.value)));
          if (!paidTouched) form.paid.value = tot;
          const paid = C.num(form.paid.value), due = Math.max(0, C.round2(tot - paid));
          form.querySelector('#sub').textContent = M(sub);
          form.querySelector('#tot').textContent = M(tot);
          const box = form.querySelector('#status');
          const who = st.mode === 'walk' ? 'Walk-in' : 'client';
          if (!tot) box.innerHTML = '';
          else if (paid > tot + 0.001) box.innerHTML = `<div class="st bad">${I('alert', 18)}<div><b>Received is more than the total</b><span>Check the amount.</span></div></div>`;
          else if (due <= 0.009) box.innerHTML = `<div class="st good">${I('check', 18)}<div><b>Fully paid</b><span>Nothing goes to udhaar.</span></div></div>`;
          else if (st.mode === 'walk') box.innerHTML = `<div class="st bad">${I('alert', 18)}<div><b>${M(due)} not paid</b><span>A walk-in must pay in full. Choose <b>Existing client</b> or <b>New client</b> to put ${M(due)} on udhaar.</span></div></div>`;
          else if (!named()) box.innerHTML = `<div class="st warn">${I('alert', 18)}<div><b>${M(due)} goes to udhaar</b><span>Choose the ${who} first.</span></div></div>`;
          else if (paid > 0.009) box.innerHTML = `<div class="st warn">${I('clock', 18)}<div><b>Partly paid — ${M(due)} goes to udhaar</b><span>${M(paid)} received now.</span></div></div>`;
          else box.innerHTML = `<div class="st bad">${I('clock', 18)}<div><b>Not paid — full ${M(due)} goes to udhaar</b><span>Nothing received now.</span></div></div>`;
          const after = form.querySelector('#after');
          if (named() && due > 0.009) {
            let base = st.mode === 'existing' ? C.customerBalance(d, st.client, 'all') : 0;
            if (editing && editing.customerId && editing.customerId === st.client) base -= C.num(editing.total) - C.num(editing.paid);
            after.innerHTML = `Client's udhaar after this sale: <b class="neg">${M(base + due)}</b>`;
          } else after.innerHTML = '';
          form._total = tot;
        };
        form._recalc = recalc;
        const syncPay = () => {
          const m = form.payMethod.value, paidNow = C.num(form.paid.value) > 0.009;
          form.querySelector('#payBox').classList.toggle('idle', !paidNow);
          form.querySelector('#refField').style.display = m === 'Cash' ? 'none' : '';
          form.querySelector('#refLabel').textContent = m === 'Kisan Card' ? 'Kisan Card transaction / slip no.' : m === 'Cheque' ? 'Cheque no.' : 'Reference / transaction no.';
          form.querySelectorAll('#methods .mth').forEach(b => b.classList.toggle('on', b.dataset.m === m));
        };
        form.querySelectorAll('#methods .mth').forEach(b => b.onclick = () => { form.payMethod.value = b.dataset.m; syncPay(); });
        form.addEventListener('input', syncPay); form.addEventListener('click', () => setTimeout(syncPay, 0));
        setTimeout(syncPay, 0);
        form.querySelector('#addLine').onclick = () => { addLine(); tb.lastElementChild.querySelector('select').focus(); };
        form.querySelector('#payFull').onclick = () => { paidTouched = true; form.paid.value = form._total || 0; recalc(); };
        form.querySelector('#payNone').onclick = () => { paidTouched = true; form.paid.value = 0; recalc(); };
        form.discount.oninput = recalc;
        form.paid.oninput = () => { paidTouched = true; recalc(); };
        const sp = form.querySelector('#savePrint'); if (sp) sp.onclick = () => { form._print = true; form.requestSubmit(); };
        if (editing) {
          const g = {};
          (editing.items || []).forEach(it => { const k = it.productId + '|' + it.unitPrice; if (!g[k]) g[k] = { productId: it.productId, qty: 0, price: it.unitPrice }; g[k].qty = C.round2(g[k].qty + C.num(it.qty)); });
          Object.values(g).forEach(addLine);
        }
        addLine();
        form._lines = () => Array.from(tb.querySelectorAll('tr')).map(tr => ({
          productId: tr.querySelector('[data-f=p]').value, qty: C.num(tr.querySelector('[data-f=q]').value), price: C.num(tr.querySelector('[data-f=r]').value)
        })).filter(l => l.productId);
        drawClient();
        setTimeout(() => (st.mode === 'existing' && !st.client ? area.querySelector('#cl') : tb.querySelector('select')).focus(), 30);
      },
      onSubmit(fd, form) {
        const st = form._st, lines = form._lines();
        if (!lines.length) return 'Add at least one item.';
        if (st.mode === 'existing' && !st.client) return 'Choose the client, or switch to Walk-in or New client.';
        if (st.mode === 'new' && !st.name.trim()) return "Enter the new client's name.";
        const pool = editing ? Object.assign({}, d, { sales: d.sales.filter(x => x.id !== editing.id) }) : d;
        const items = [];
        for (const l of lines) {
          if (l.qty <= 0) return 'Enter a quantity for ' + prodName(l.productId) + '.';
          const a = C.allocate(pool, own(), l.productId, l.qty, fd.date, items);
          if (!a.ok) return prodName(l.productId) + ': ' + a.error;
          a.parts.forEach(pt => items.push({ productId: l.productId, batchId: pt.batchId, qty: pt.qty, unitPrice: l.price, unitCost: pt.unitCost }));
        }
        const subtotal = C.sum(items, i => i.qty * i.unitPrice);
        const discount = C.num(fd.discount);
        const total = C.round2(subtotal - discount);
        const paid = C.num(fd.paid);
        if (total < 0) return 'Discount is more than the bill.';
        if (paid > total + 0.001) return 'Amount received is more than the total.';
        if (st.mode === 'walk' && paid + 0.001 < total) return 'A walk-in must pay in full. Choose Existing client or New client to give udhaar.';
        let customerId = '';
        if (st.mode === 'existing') customerId = st.client;
        if (st.mode === 'new') {
          const ex = C.live(d.customers).find(c => c.name.toLowerCase() === st.name.trim().toLowerCase());
          if (ex) customerId = ex.id;
          else { const c = C.stamp({ id: C.uid(), name: st.name.trim(), type: st.type, phone: st.phone, village: st.village, notes: '', openingBalance: 0 }); d.customers.push(c); customerId = c.id; }
        }
        const fields = { date: fd.date, invoiceNo: editing ? editing.invoiceNo : C.nextNo(d, 'sales', own()), customerId, items, discount, total, paid,
          payMethod: paid > 0.009 ? (fd.payMethod || 'Cash') : '', payRef: paid > 0.009 && fd.payMethod !== 'Cash' ? (fd.payRef || '').trim() : '', notes: fd.notes };
        let rec;
        if (editing) { rec = Object.assign(editing, fields); C.stamp(rec); }
        else { rec = C.stamp(Object.assign({ id: C.uid(), shopId: own() }, fields)); d.sales.push(rec); }
        commit((editing ? 'Sale updated — ' : 'Sale saved — ') + (C.saleStatus(rec) === 'paid' ? 'fully paid' : M(total - paid) + ' on udhaar'));
        if (form._print) setTimeout(() => printHTML(receiptHTML(rec)), 80);
      }
    });
  }

  function receiptHTML(s) {
    const d = D();
    const grouped = {};
    (s.items || []).forEach(it => {
      const k = it.productId + '|' + it.unitPrice;
      if (!grouped[k]) grouped[k] = { productId: it.productId, qty: 0, price: it.unitPrice };
      grouped[k].qty += C.num(it.qty);
    });
    const rows = Object.values(grouped).map(g => `<tr><td>${esc(prodName(g.productId))}</td><td class="num">${Q(g.qty)}</td><td class="num">${Q(g.price)}</td><td class="num">${Q(g.qty * g.price)}</td></tr>`).join('');
    const bal = s.customerId ? C.customerBalance(d, s.customerId, 'all') : null;
    return `<div class="receipt"><h3>${esc(C.shopName(d, s.shopId))}</h3>
      <div style="text-align:center">Sale receipt</div><div class="line"></div>
      <div>Bill: ${esc(s.invoiceNo)}<br>Date: ${fmtDate(s.date)}<br>Client: ${esc(custName(s.customerId))}</div><div class="line"></div>
      <table><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="line"></div>
      <table>${C.num(s.discount) ? `<tr><td>Discount</td><td class="num">${M(s.discount)}</td></tr>` : ''}
        <tr><td><b>Total</b></td><td class="num"><b>${M(s.total)}</b></td></tr>
        <tr><td>Paid${C.num(s.paid) > 0 ? ' (' + esc(s.payMethod || 'Cash') + ')' : ''}</td><td class="num">${M(s.paid)}</td></tr>${s.payRef ? `<tr><td>Ref.</td><td class="num">${esc(s.payRef)}</td></tr>` : ''}
        <tr><td>On credit</td><td class="num">${M(s.total - s.paid)}</td></tr>
        ${bal !== null ? `<tr><td>Total udhaar now</td><td class="num">${M(bal)}</td></tr>` : ''}</table>
      <div class="line"></div><div style="text-align:center">Thank you</div></div>`;
  }
  function viewSale(id) {
    const s = C.byId(D().sales, id); if (!s) return;
    const batchInfo = (s.items || []).map(it => {
      const b = C.batches(D(), 'all').find(x => x.id === it.batchId) || {};
      return `<tr><td>${esc(prodName(it.productId))}</td><td>${esc(b.batchNo || '')}</td><td>${fmtDate(b.expiry)}</td><td class="num">${Q(it.qty)}</td><td class="num">${M(it.unitPrice)}</td></tr>`;
    }).join('');
    openModal({
      title: 'Sale ' + (s.invoiceNo || '') + ' · ' + fmtDate(s.date), wide: true,
      body: `<div class="two-col"><div>${receiptHTML(s)}</div><div><h4 style="margin-top:0">Batches used</h4>
        <div class="table-wrap"><table><thead><tr><th>Product</th><th>Batch</th><th>Expiry</th><th class="num">Qty</th><th class="num">Rate</th></tr></thead><tbody>${batchInfo}</tbody></table></div>
        <div style="margin-top:14px">${statusPill(s)}</div>${s.notes ? `<p class="hint">Notes: ${esc(s.notes)}</p>` : ''}</div></div>`,
      extraFoot: `${s.shopId === own() ? `<button type="button" class="danger" id="voidB">${I('trash', 15)} Cancel sale</button><button type="button" id="editB">${I('edit', 15)} Edit</button>` : ''}
        ${C.saleStatus(s) !== 'paid' && s.customerId ? `<button type="button" id="colB">${I('coins', 15)} Collect payment</button>` : ''}<button type="button" class="primary" id="printBtn">${I('printer', 15)} Print</button>`,
      onOpen(form) {
        form.querySelector('#printBtn').onclick = () => printHTML(receiptHTML(s));
        const e = form.querySelector('#editB'); if (e) e.onclick = () => newSale(null, s.id);
        const v = form.querySelector('#voidB'); if (v) v.onclick = () => ACT.voidSale({ dataset: { id: s.id } });
        const c = form.querySelector('#colB'); if (c) c.onclick = () => paymentForm('customer', s.customerId, C.round2(s.total - s.paid));
      }
    });
  }
  function printHTML(html) { const pa = document.getElementById('printArea'); pa.innerHTML = html; window.print(); }

  // ======================================================================
  // PURCHASES
  // ======================================================================
  function viewPurchases() {
    const p = S.params;
    const list = byDateDesc(C.live(D().purchases).filter(x => C.inShop(x, S.shop) && C.inRange(x, p.from || ALL(), p.to || C.today())));
    const rows = list.map(x => {
      const due = C.round2(x.total - x.paid);
      return `<tr class="click" data-act="viewPurchase" data-id="${x.id}"><td><b>${esc(x.no || '')}</b> ${shopTag(x)}</td><td class="muted">${fmtDate(x.date)}</td><td>${x.kind === 'opening' ? '<span class="pill">Opening stock</span>' : esc(supName(x.supplierId))}${x.invoiceNo ? `<div class="hint">Invoice ${esc(x.invoiceNo)}</div>` : ''}</td><td>${(x.items || []).length} item(s)</td>
      <td class="num">${M(x.total)}</td><td class="num">${M(x.paid)}</td><td class="num ${due > 0 ? 'pos' : ''}">${due > 0 ? M(due) : '-'}</td>
      <td class="num actions"><button class="ghost small" data-act="viewPurchase" data-id="${x.id}" title="View">${I('eye', 15)}</button>
      ${x.shopId === own() ? `<button class="ghost small danger" data-act="voidPurchase" data-id="${x.id}" title="Cancel purchase">${I('trash', 15)}</button>` : ''}</td></tr>`;
    }).join('');
    const owed = C.sum(C.live(D().suppliers), x => Math.max(0, C.supplierBalance(D(), x.id, S.shop)));
    return `<div class="kpis">${kpi({ label: 'Purchases', value: M(C.sum(list, x => x.total)), icon: 'cart', tone: 'blue', sub: list.length + ' invoices in this period' })}
      ${kpi({ label: 'Paid to suppliers', value: M(C.sum(list, x => x.paid)), icon: 'coins', tone: 'green', sub: 'At purchase time' })}
      ${kpi({ label: 'Owed to suppliers now', value: M(owed), icon: 'truck', tone: owed > 0 ? 'amber' : 'green', sub: 'All suppliers' })}</div>
      <div class="panel"><div class="panel-head"><div class="toolbar">${rangeBar('p')}</div><button class="primary" data-act="newPurchase">${I('plus', 16)} New purchase</button></div>
      ${rows ? `<table><thead><tr><th>No.</th><th>Date</th><th>Supplier</th><th>Items</th><th class="num">Total</th><th class="num">Paid</th><th class="num">Still owed</th><th></th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="4">${list.length} purchase(s)</td><td class="num">${M(C.sum(list, x => x.total))}</td><td class="num">${M(C.sum(list, x => x.paid))}</td><td class="num">${M(C.sum(list, x => x.total - x.paid))}</td><td></td></tr></tfoot></table>`
      : '<div class="empty">No purchases in this period. Stock comes in through purchases.</div>'}</div>`;
  }
  function newPurchase(editId, preProduct) {
    const d = D();
    const editing = editId ? C.byId(d.purchases, editId) : null;
    const products = sortedLive(d.products, 'name');
    if (!products.length) return toast('Add products first (Stock & Products).', true);
    const used = {};
    if (editing) C.batches(d, 'all').filter(b => b.purchaseId === editing.id).forEach(b => { if (b.sold > 0 || b.adjusted !== 0) used[b.id] = b; });
    const locked = Object.keys(used).length > 0;
    const prodOpts = products.slice().sort((a, b) => C.productLabel(a).localeCompare(C.productLabel(b))).map(p => ({ value: p.id, label: C.productLabel(p) + (p.company ? '  ·  ' + p.company : '') }));
    const supOpts = [{ value: '', label: 'Cash purchase (no supplier account)' }].concat(sortedLive(d.suppliers, 'name').map(s => ({ value: s.id, label: s.name })));
    const defSup = editing ? editing.supplierId : ((sortedLive(d.suppliers, 'name')[0] || {}).id || '');
    openModal({
      title: editing ? 'Edit ' + (editing.kind === 'opening' ? 'opening stock ' : 'purchase ') + (editing.no || '') : 'Add stock — new purchase', wide: true, submit: editing ? 'Save changes' : 'Save purchase',
      body: `${locked ? `<div class="note">${I('alert', 16)} Some items from this purchase are already sold or written off. Products and quantities can't be changed now, because those sales and write-offs were taken from this stock. You can still change the cost, date, supplier, invoice no., amount paid and notes. To fix a wrong quantity, use <b>Write off → Stock count correction</b> or <b>Add stock</b>.</div>` : ''}
        <div class="grid4">
        <div class="field"><label>Purchase no.</label><input class="auto" readonly tabindex="-1" value="${esc(editing ? editing.no : C.nextNo(d, 'purchases', own()))}" title="Numbered automatically"></div>
        <div class="field"><label>Date</label><input type="date" name="date" value="${editing ? editing.date : C.today()}" required></div>
        <div class="field"><label>Supplier</label><select name="supplierId" ${editing && editing.kind === 'opening' ? 'disabled' : ''}>${opts(editing && editing.kind === 'opening' ? [{ value: '', label: 'Opening stock' }] : supOpts, defSup)}</select></div>
        <div class="field"><label>Supplier's invoice no.</label><input name="invoiceNo" value="${esc(editing ? editing.invoiceNo : '')}" placeholder="Optional"></div></div>
        <div class="table-wrap lines-wrap"><table class="lines"><thead><tr><th style="width:32%">Product</th><th>Batch no.</th><th>Expiry date</th><th class="num">Qty</th><th class="num">Cost per unit</th><th class="num">Amount</th><th></th></tr></thead><tbody id="lines"></tbody></table></div>
        ${locked ? '' : `<button type="button" class="ghost small" id="addLine" style="margin-top:6px">${I('plus', 14)} Add item</button>`}
        <div class="totals"><div class="row grand"><span>Total</span><span id="tot">Rs 0</span></div>
          <div class="row"><span>Paid now</span><input type="number" step="any" min="0" name="paid" value="${editing ? C.num(editing.paid) : 0}" required></div>
          <div class="row"><span>Still owed to supplier</span><b id="due" class="neg">Rs 0</b></div></div>
        <div class="field"><label>Notes</label><input name="notes" placeholder="Optional" value="${esc(editing ? editing.notes : '')}"></div>`,
      onOpen(form) {
        const tb = form.querySelector('#lines');
        let paidTouched = !!editing;
        const addLine = pre => {
          const tr = document.createElement('tr');
          const lock = pre && used[pre.id];
          if (pre) tr.dataset.id = pre.id;
          tr.innerHTML = `<td><select data-f="p" ${lock || locked ? 'disabled' : ''}>${opts(prodOpts, pre ? pre.productId : '', 'Choose product…')}</select></td>
            <td><input data-f="b" style="width:100px" value="${esc(pre ? pre.batchNo : '')}"></td><td><input data-f="e" type="date" value="${pre ? pre.expiry || '' : ''}"></td>
            <td><input data-f="q" type="number" step="any" min="0" class="num-in" style="width:80px" value="${pre ? pre.qty : ''}" ${lock || locked ? 'disabled' : ''}></td>
            <td><input data-f="c" type="number" step="any" min="0" class="num-in" value="${pre ? pre.unitCost : ''}"></td>
            <td class="num" data-f="a">—</td><td>${locked ? '' : `<button type="button" class="ghost small" data-rm title="Remove">${Viz.icon('x', 14)}</button>`}</td>`;
          tb.appendChild(tr);
          const sel = tr.querySelector('[data-f=p]');
          const setReq = () => { const on = !!sel.value; tr.querySelector('[data-f=q]').required = on; tr.querySelector('[data-f=c]').required = on; };
          searchSelect(sel, productSearchText);
          sel.onchange = () => { setReq(); if (!locked && tr === tb.lastElementChild && sel.value) addLine(); recalc(); tr.querySelector('[data-f=b]').focus(); };
          const rm = tr.querySelector('[data-rm]'); if (rm) rm.onclick = () => { tr.remove(); if (!tb.children.length) addLine(); recalc(); };
          tr.querySelectorAll('input').forEach(i => i.oninput = recalc);
          setReq();
        };
        const recalc = () => {
          let tot = 0;
          tb.querySelectorAll('tr').forEach(tr => { const a = C.num(tr.querySelector('[data-f=q]').value) * C.num(tr.querySelector('[data-f=c]').value); tr.querySelector('[data-f=a]').textContent = a ? M(a) : '—'; tot += a; });
          tot = C.round2(tot);
          if (!form.supplierId.value || !paidTouched) form.paid.value = form.supplierId.value ? (paidTouched ? form.paid.value : 0) : tot;
          form.querySelector('#tot').textContent = M(tot);
          form.querySelector('#due').textContent = M(Math.max(0, tot - C.num(form.paid.value)));
        };
        const al = form.querySelector('#addLine'); if (al) al.onclick = () => { addLine(); tb.lastElementChild.querySelector('select').focus(); };
        form.paid.oninput = () => { paidTouched = true; recalc(); }; form.supplierId.onchange = recalc;
        if (editing) (editing.items || []).forEach(addLine);
        if (!editing && preProduct) addLine({ productId: preProduct, batchNo: '', expiry: '', qty: '', unitCost: '' });
        if (!locked) addLine();
        if (!editing && preProduct) setTimeout(() => tb.querySelector('[data-f=b]').focus(), 40);
        form._lines = () => Array.from(tb.querySelectorAll('tr')).map(tr => ({
          id: tr.dataset.id || '', productId: tr.querySelector('[data-f=p]').value, batchNo: tr.querySelector('[data-f=b]').value.trim(), expiry: tr.querySelector('[data-f=e]').value,
          qty: C.num(tr.querySelector('[data-f=q]').value), unitCost: C.num(tr.querySelector('[data-f=c]').value)
        })).filter(l => l.productId);
        recalc();
      },
      onSubmit(fd, form) {
        const lines = form._lines();
        if (!lines.length) return 'Add at least one item.';
        for (const l of lines) {
          if (l.qty <= 0) return 'Enter a quantity for ' + prodName(l.productId) + '.';
          if (l.expiry && l.expiry < fd.date) return prodName(l.productId) + ': expiry date is before the purchase date.';
        }
        const items = lines.map(l => Object.assign({}, l, { id: l.id || C.uid() }));
        const total = C.sum(items, i => i.qty * i.unitCost);
        const paid = C.num(fd.paid);
        if (paid > total + 0.001) return 'Paid amount is more than the total.';
        if (!fd.supplierId && paid + 0.001 < total) return 'Choose a supplier if part of this purchase is unpaid.';
        const fields = { date: fd.date, supplierId: editing && editing.kind === 'opening' ? '' : fd.supplierId || '', invoiceNo: fd.invoiceNo, items, total, paid, notes: fd.notes };
        if (!editing) fields.no = C.nextNo(d, 'purchases', own());
        if (editing) { Object.assign(editing, fields); C.stamp(editing); commit('Purchase updated'); }
        else { d.purchases.push(C.stamp(Object.assign({ id: C.uid(), shopId: own() }, fields))); commit('Purchase saved. Stock updated.'); }
      }
    });
  }
  function viewPurchase(id) {
    const x = C.byId(D().purchases, id); if (!x) return;
    const bs = C.batches(D(), 'all');
    const rows = (x.items || []).map(it => { const b = bs.find(z => z.id === it.id) || {}; return `<tr><td>${esc(prodName(it.productId))}</td><td>${esc(it.batchNo)}</td><td>${fmtDate(it.expiry)}</td><td class="num">${Q(it.qty)}</td><td class="num">${M(it.unitCost)}</td><td class="num">${M(it.qty * it.unitCost)}</td><td class="num">${Q(b.qty)}</td></tr>`; }).join('');
    openModal({
      title: (x.kind === 'opening' ? 'Opening stock ' : 'Purchase ') + (x.no || '') + ' · ' + fmtDate(x.date), wide: true,
      body: `<p><b>${x.kind === 'opening' ? 'Opening stock' : esc(supName(x.supplierId))}</b>${x.invoiceNo ? ' · Supplier invoice ' + esc(x.invoiceNo) : ''} · ${fmtDate(x.date)} · ${esc(C.shopName(D(), x.shopId))}</p>
      <table><thead><tr><th>Product</th><th>Batch</th><th>Expiry</th><th class="num">Qty</th><th class="num">Cost</th><th class="num">Amount</th><th class="num">Left now</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="5">Total · Paid ${M(x.paid)}</td><td class="num">${M(x.total)}</td><td></td></tr></tfoot></table>${x.notes ? `<p class="hint">Notes: ${esc(x.notes)}</p>` : ''}`,
      extraFoot: x.shopId === own() ? `<button type="button" class="danger" id="voidB">${I('trash', 15)} Cancel purchase</button><button type="button" class="primary" id="editB">${I('edit', 15)} Edit</button>` : '',
      onOpen(form) {
        const e = form.querySelector('#editB'); if (e) e.onclick = () => newPurchase(x.id);
        const v = form.querySelector('#voidB'); if (v) v.onclick = () => ACT.voidPurchase({ dataset: { id: x.id } });
      }
    });
  }

  // ======================================================================
  // STOCK & PRODUCTS
  // ======================================================================
  function viewStock() {
    const d = D(), p = S.params, q = (p.q || '').toLowerCase();
    const stOk = s => !p.st || (p.st === 'in' ? s.qty > 0.0001 : p.st === 'out' ? s.qty <= 0.0001 : p.st === 'low' ? s.low : p.st === 'exp' ? (s.expired || s.expiring) : true);
    const list = C.stockSummary(d, S.shop)
      .filter(s => (!p.cat || s.product.category === p.cat) && (!p.co || (s.product.company || '') === p.co) && stOk(s)
        && (!q || [s.product.name, s.product.code, s.product.packSize, s.product.composition, s.product.company].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => C.productLabel(a.product).localeCompare(C.productLabel(b.product)));
    const companies = [...new Set(C.live(d.products).map(x => x.company).filter(Boolean))].sort();
    const rows = list.map(s => {
      const badges = [s.expired ? `<span class="pill st-bad">${I('alert', 12)}Expired stock</span>` : '', s.expiring ? `<span class="pill st-warn">${I('clock', 12)}Expiring</span>` : '', s.low ? `<span class="pill" style="background:var(--info-bg);color:var(--info)">${I('box', 12)}Low</span>` : '', !s.qty ? '<span class="pill">Out of stock</span>' : ''].join(' ');
      return `<tr class="click" data-act="openProduct" data-id="${s.product.id}"><td><b>${esc(C.productLabel(s.product))}</b>${s.product.composition || s.product.company ? `<div class="sub">${esc([s.product.composition, s.product.company].filter(Boolean).join(' · '))}</div>` : ''}</td><td>${esc(s.product.category)}</td>
        <td class="num">${Q(s.qty)} ${esc(s.product.unit || '')}</td><td class="num">${Q(s.sellable)}</td><td class="num">${M(s.product.salePrice)}</td>
        <td class="num">${M(s.value)}</td><td>${fmtDate(s.nextExpiry)}</td><td>${badges}</td></tr>`;
    }).join('');
    const allSt = C.stockSummary(d, S.shop);
    const kp = `<div class="kpis">${kpi({ label: 'Stock value (at cost)', value: M(C.sum(allSt, x => x.value)), icon: 'box', tone: 'blue', sub: allSt.filter(x => x.qty > 0).length + ' products in stock' })}
      ${kpi({ label: 'Low stock', value: String(allSt.filter(x => x.low).length), icon: 'alert', tone: allSt.some(x => x.low) ? 'amber' : 'green', sub: 'At or below reorder level' })}
      ${kpi({ label: 'Expiring soon', value: String(allSt.filter(x => x.expiring).length), icon: 'clock', tone: allSt.some(x => x.expiring) ? 'amber' : 'green', sub: 'Within ' + d.settings.expiryWarnDays + ' days' })}
      ${kpi({ label: 'Expired stock', value: String(allSt.filter(x => x.expired).length), icon: 'alert', tone: allSt.some(x => x.expired) ? 'red' : 'green', sub: 'Write it off or return it' })}</div>`;
    const woAll = C.writeOffHistory(d, S.shop);
    const stTabs = `<div class="segs" style="margin-bottom:14px"><button class="seg ${p.tab !== 'wo' ? 'on' : ''}" data-act="stockTab" data-tab="">Stock<span>${allSt.length}</span></button><button class="seg ${p.tab === 'wo' ? 'on' : ''}" data-act="stockTab" data-tab="wo">Write-off history<span>${woAll.length}</span></button></div>`;
    if (p.tab === 'wo') {
      return kp + stTabs + `<div class="kpis">${kpi({ label: 'Stock value written off', value: M(C.sum(woAll, x => x.value)), icon: 'box', tone: 'blue', sub: woAll.length + ' write-offs, all time' })}
        ${kpi({ label: 'Money lost', value: M(C.sum(woAll, x => x.loss)), icon: 'alert', tone: 'red', sub: 'Taken off net profit (after stock loss)' })}
        ${kpi({ label: 'Got back / not lost', value: M(C.sum(woAll, x => x.recovered)), icon: 'coins', tone: 'green', sub: 'Returned to company, count corrections' })}</div>
        <div class="panel"><div class="panel-head"><h3>Write-off history</h3><span class="hint">Undo a write-off with the bin button — the stock goes back.</span></div>${writeOffTable()}</div>`;
    }
    return kp + stTabs + `<div class="panel"><div class="panel-head"><div class="toolbar">
        <div class="search">${I('search', 16)}<input id="stq" placeholder="Search name, code, ingredient" value="${esc(p.q || '')}"></div>
        <select id="stc">${opts(C.PRODUCT_CATEGORIES, p.cat || '', 'All categories')}</select>
        ${companies.length > 1 ? `<select id="stco">${opts(companies, p.co || '', 'All companies')}</select>` : ''}
        <select id="stst">${opts([{ value: 'in', label: 'In stock' }, { value: 'out', label: 'Out of stock' }, { value: 'low', label: 'Low stock' }, { value: 'exp', label: 'Expired / expiring' }], p.st || '', 'All products')}</select></div>
        <div class="toolbar"><button class="ghost" data-act="exportStock">${I('download', 16)} Excel</button><button data-act="newPurchase">${I('box', 16)} Add stock</button><button class="primary" data-act="newProduct">${I('plus', 16)} Add product</button></div></div>
      ${rows ? `<table><thead><tr><th>Product</th><th>Category</th><th class="num">In stock</th><th class="num">Sellable</th><th class="num">Sale price</th><th class="num">Value (cost)</th><th>Next expiry</th><th></th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="5">${list.length} product(s)</td><td class="num">${M(C.sum(list, s => s.value))}</td><td colspan="2"></td></tr></tfoot></table>`
      : empty('No products yet. Click <b>Add product</b> — you can enter the stock you already have at the same time.', 'box')}</div>
      <p class="hint">Stock goes up with <b>Add stock</b> (buying from a supplier) or as opening stock when you add a product, and goes down with each sale. “Sellable” leaves out expired batches. Click a product to see its batches, add stock, edit it or write off damaged stock.</p>`;
  }
  function afterStock(v) {
    const q = v.querySelector('#stq'), c = v.querySelector('#stc');
    if (!q) return;
    q.oninput = () => { S.params.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { render(); const n = document.getElementById('stq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    c.onchange = () => { S.params.cat = c.value; render(); };
    const co = v.querySelector('#stco'); if (co) co.onchange = () => { S.params.co = co.value; render(); };
    const st = v.querySelector('#stst'); if (st) st.onchange = () => { S.params.st = st.value; render(); };
  }
  function productForm(p) {
    p = p || {};
    openModal({
      title: p.id ? 'Edit product' : 'Add product', submit: 'Save',
      body: `<div class="field"><label>Product name</label><input name="name" value="${esc(p.name)}" required></div>
        <div class="grid2"><div class="field"><label>Category</label><select name="category" required>${opts(C.PRODUCT_CATEGORIES, p.category || 'Insecticide')}</select></div>
        <div class="field"><label>Unit</label><select name="unit" required>${opts(C.UNITS, p.unit || 'Bottle')}</select></div>
        <div class="field"><label>Sale price (Rs per unit)</label><input type="number" step="any" min="0" name="salePrice" value="${esc(p.salePrice || '')}" required></div>
        <div class="field"><label>Reorder when stock falls to</label><input type="number" step="any" min="0" name="reorderLevel" value="${esc(p.reorderLevel || '')}"></div></div>
        <div class="grid2"><div class="field"><label>Pack size</label><input name="packSize" value="${esc(p.packSize)}" placeholder="e.g. 500 ML, 1 KG, 50 KG bag"></div>
        <div class="field"><label>Company</label><input name="company" value="${esc(p.company)}" list="coList" placeholder="e.g. Ali Akbar Group"><datalist id="coList">${[...new Set(C.live(D().products).map(x => x.company).filter(Boolean))].sort().map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
        <div class="field"><label>Active ingredient / crop</label><input name="composition" value="${esc(p.composition)}" placeholder="e.g. Emamectin Benzoate 1.9% EC"></div>
        <div class="field"><label>Product code</label><input name="code" value="${esc(p.code)}" placeholder="Optional, e.g. P001"></div></div>
        <div class="field"><label>Notes</label><input name="notes" value="${esc(p.notes)}"></div>
        ${p.id ? '' : `<div class="opening"><h4 class="sec">${I('box', 14)} Stock you already have (optional)</h4>
          <div class="grid4"><div class="field"><label>Quantity</label><input type="number" step="any" min="0" name="oQty" placeholder="0"></div>
          <div class="field"><label>Cost per unit (Rs)</label><input type="number" step="any" min="0" name="oCost"></div>
          <div class="field"><label>Batch no.</label><input name="oBatch" placeholder="Optional"></div>
          <div class="field"><label>Expiry date</label><input type="date" name="oExpiry"></div></div>
          <div class="hint">New stock you buy later is added with <b>Add stock</b>.</div></div>`}`,
      onOpen(form) {
        const q = form.oQty, c = form.oCost;
        if (q) q.oninput = () => { c.required = C.num(q.value) > 0; markRequired(form); if (!c.required) { const l = c.closest('.field').querySelector('label'); l.classList.remove('req'); } };
      },
      onSubmit(fd) {
        const name = fd.name.trim();
        if (!name) return 'Enter a name.';
        const pk = (fd.packSize || '').trim().toLowerCase();
        if (C.live(D().products).some(x => x.id !== p.id && x.name.toLowerCase() === name.toLowerCase() && (x.packSize || '').trim().toLowerCase() === pk)) return 'A product with this name and pack size already exists.';
        const rec = p.id ? C.byId(D().products, p.id) : { id: C.uid() };
        Object.assign(rec, { name, category: fd.category, unit: fd.unit, salePrice: C.num(fd.salePrice), reorderLevel: C.num(fd.reorderLevel), notes: fd.notes,
          packSize: (fd.packSize || '').trim(), company: (fd.company || '').trim(), composition: (fd.composition || '').trim(), code: (fd.code || '').trim() });
        C.stamp(rec);
        if (!p.id) D().products.push(rec);
        const oq = C.num(fd.oQty);
        if (!p.id && oq > 0) {
          if (C.num(fd.oCost) <= 0) return 'Enter the cost per unit for the stock you already have.';
          const item = { id: C.uid(), productId: rec.id, batchNo: (fd.oBatch || '').trim(), expiry: fd.oExpiry || '', qty: oq, unitCost: C.num(fd.oCost) };
          const total = C.round2(oq * item.unitCost);
          D().purchases.push(C.stamp({ id: C.uid(), shopId: own(), no: C.nextNo(D(), 'purchases', own()), kind: 'opening', date: C.today(), supplierId: '', invoiceNo: '', items: [item], total, paid: total, notes: 'Opening stock' }));
        }
        commit(oq > 0 && !p.id ? 'Product saved with ' + Q(oq) + ' in stock' : 'Product saved');
      }
    });
  }
  function openProduct(id) {
    const d = D(), p = C.byId(d.products, id); if (!p) return;
    const warn = d.settings.expiryWarnDays;
    const bs = C.batches(d, S.shop).filter(b => b.productId === id && b.qty > 0).sort((a, b) => (a.expiry || '9').localeCompare(b.expiry || '9'));
    const rows = bs.map(b => {
      const st = C.batchStatus(b, warn);
      return `<tr><td>${esc(b.batchNo || '-')}</td>${shopCol() ? `<td>${esc(C.shopName(d, b.shopId))}</td>` : ''}<td>${fmtDate(b.date)}</td><td>${fmtDate(b.expiry)} ${st === 'expired' ? '<span class="badge red">Expired</span>' : st === 'expiring' ? '<span class="badge amber">Soon</span>' : ''}</td>
        <td class="num">${Q(b.qty)}</td><td class="num">${M(b.unitCost)}</td>
        <td class="num">${b.shopId === own() ? `<button type="button" class="small danger" data-act="writeOff" data-id="${b.id}">Write off</button>` : ''}</td></tr>`;
    }).join('');
    const used = C.live(d.purchases).some(x => (x.items || []).some(i => i.productId === id));
    openModal({
      title: C.productLabel(p), wide: true,
      body: `<p class="hint">${esc([p.code, p.category, p.unit, p.company].filter(Boolean).join(' · '))} · Sale price ${M(p.salePrice)} · Reorder at ${Q(p.reorderLevel)}</p>
        ${p.composition ? `<p class="hint">Active ingredient / crop: <b>${esc(p.composition)}</b></p>` : ''}${p.notes ? `<p class="hint">${esc(p.notes)}</p>` : ''}
        <h4>Batches in stock</h4>${rows ? `<table><thead><tr><th>Batch</th>${shopCol() ? '<th>Shop</th>' : ''}<th>Received</th><th>Expiry</th><th class="num">Qty left</th><th class="num">Cost</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : empty('No stock of this product yet. Click <b>Add stock</b>.', 'box')}
        <h4 style="margin-top:18px">Write-off history</h4>${writeOffTable(id)}`,
      extraFoot: `${!used ? `<button type="button" class="danger" id="delP">${I('trash', 15)} Delete</button>` : ''}<button type="button" id="editP">${I('edit', 15)} Edit product</button><button type="button" class="primary" id="addS">${I('plus', 15)} Add stock</button>`,
      onOpen(form) {
        form.querySelector('#editP').onclick = () => productForm(p);
        form.querySelector('#addS').onclick = () => newPurchase(null, p.id);
        const del = form.querySelector('#delP');
        if (del) del.onclick = () => confirmBox('Delete product', `Delete <b>${esc(p.name)}</b>?`, 'Delete', () => { p.deleted = true; C.stamp(p); commit('Product deleted'); });
      }
    });
  }
  const WO_REASONS = ['Expired', 'Returned to company', 'Damaged / leaked', 'Stock count correction', 'Other'];
  function writeOff(batchId) {
    const b = C.batches(D(), own()).find(x => x.id === batchId); if (!b) return;
    openModal({
      title: 'Write off stock — ' + prodName(b.productId), submit: 'Write off',
      body: `<p class="hint" style="margin-top:0">Batch ${esc(b.batchNo || '-')} · ${Q(b.qty)} left · cost ${M(b.unitCost)} each · expiry ${fmtDate(b.expiry)}</p>
        <div class="grid3"><div class="field"><label>Reason</label><select name="reason" id="woR" required>${opts(WO_REASONS, b.expiry && b.expiry < C.today() ? 'Expired' : '')}</select></div>
        <div class="field"><label>Quantity to remove from stock</label><input type="number" step="any" min="0" name="qty" id="woQ" value="${b.qty}" required></div>
        <div class="field"><label>Date</label><input type="date" name="date" value="${C.today()}" required></div></div>
        <div class="grid2" id="woMoney"><div class="field"><label>Stock value removed (at cost)</label><input class="auto" readonly tabindex="-1" id="woV"></div>
        <div class="field"><label>Money lost (Rs)</label><input type="number" step="any" min="0" name="loss" id="woL"><div class="hint" id="woH"></div></div></div>
        <div class="kc-sum" id="woSum"><div><span>Taken off net profit (after stock loss)</span><b id="woLoss" class="neg">Rs 0</b></div><div><span>Got back / not lost</span><b id="woBack" class="ok">Rs 0</b></div></div>
        <div class="field" style="margin-top:12px"><label>Notes</label><input name="notes" placeholder="e.g. company credit note no., who took it back"></div>`,
      onOpen(form) {
        const r = form.querySelector('#woR'), q = form.querySelector('#woQ'), l = form.querySelector('#woL');
        let touched = false;
        const value = () => C.round2(C.num(q.value) * b.unitCost);
        const defLoss = () => r.value === 'Returned to company' ? 0 : r.value === 'Stock count correction' ? 0 : value();
        const show = () => {
          const corr = r.value === 'Stock count correction';
          form.querySelector('#woMoney').style.display = corr ? 'none' : '';
          form.querySelector('#woSum').style.display = corr ? 'none' : '';
          form.querySelector('#woV').value = M(value());
          if (!touched) l.value = defLoss();
          l.required = !corr;
          form.querySelector('#woH').textContent = r.value === 'Returned to company' ? 'Value minus what the company paid or credited back.'
            : r.value === 'Expired' ? 'If the company gives something back for expired stock, enter only the part you lose.' : 'Usually the full cost.';
          const loss = corr ? 0 : Math.min(C.num(l.value), value());
          form.querySelector('#woLoss').textContent = M(loss);
          form.querySelector('#woBack').textContent = M(Math.max(0, value() - loss));
        };
        r.onchange = () => { touched = false; show(); };
        q.oninput = () => { touched = false; show(); };
        l.oninput = () => { touched = true; show(); };
        show();
      },
      onSubmit(fd) {
        const q = C.num(fd.qty), value = C.round2(q * b.unitCost);
        if (q <= 0 || q > b.qty + 1e-9) return 'Enter a quantity between 0 and ' + Q(b.qty) + '.';
        const loss = fd.reason === 'Stock count correction' ? 0 : C.num(fd.loss);
        if (loss < 0 || loss > value + 0.001) return 'Money lost can be from 0 up to the stock value (' + M(value) + ').';
        D().adjustments.push(C.stamp({ id: C.uid(), shopId: own(), no: C.nextNo(D(), 'adjustments', own()), date: fd.date, batchId, productId: b.productId,
          qty: -q, unitCost: b.unitCost, reason: fd.reason, lossAmount: C.round2(loss), notes: (fd.notes || '').trim() }));
        commit(loss > 0 ? 'Written off — loss ' + M(loss) : 'Stock removed — no loss');
      }
    });
  }
  // One history table, used on the Stock page and inside each product
  function writeOffTable(productId) {
    const h = C.writeOffHistory(D(), S.shop, productId);
    if (!h.length) return empty(productId ? 'Nothing written off for this product.' : 'No stock written off yet.', 'box');
    const rows = h.map(x => `<tr><td class="nowrap"><b>${esc(x.a.no || '')}</b></td><td class="muted nowrap">${fmtDate(x.a.date)}</td>${productId ? '' : `<td>${esc(prodName(x.productId))}</td>`}
      <td>${esc(x.batchNo || '-')}</td><td><span class="pill ${x.a.reason === 'Expired' ? 'st-bad' : x.a.reason === 'Returned to company' ? 'st-warn' : ''}">${esc(x.a.reason || '')}</span>${x.a.notes ? `<div class="hint">${esc(x.a.notes)}</div>` : ''}</td>
      <td class="num">${Q(x.qty)}</td><td class="num">${M(x.value)}</td><td class="num neg">${x.loss ? M(x.loss) : '—'}</td><td class="num ok">${x.recovered ? M(x.recovered) : '—'}</td>
      <td class="num">${x.a.shopId === own() ? `<button type="button" class="ghost small danger" data-act="undoWriteOff" data-id="${x.a.id}" title="Undo — put the stock back">${I('trash', 14)}</button>` : ''}</td></tr>`).join('');
    return `<div class="table-wrap"><table><thead><tr><th>No.</th><th>Date</th>${productId ? '' : '<th>Product</th>'}<th>Batch</th><th>Reason</th><th class="num">Qty</th><th class="num">Stock value</th><th class="num">Money lost</th><th class="num">Got back</th><th></th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="${productId ? 4 : 5}">${h.length} write-off(s)</td><td class="num">${M(C.sum(h, x => x.value))}</td><td class="num neg">${M(C.sum(h, x => x.loss))}</td><td class="num ok">${M(C.sum(h, x => x.recovered))}</td><td></td></tr></tfoot></table></div>`;
  }

  // ======================================================================
  // FARMERS (customers) & SUPPLIERS
  // ======================================================================
  function viewCustomers() {
    const d = D(), q = (S.params.q || '').toLowerCase(), tab = S.params.tab || 'all';
    const all = sortedLive(d.customers, 'name').map(c => ({ c, bal: C.customerBalance(d, c.id, S.shop), last: C.customerLastPayment(d, c.id) }));
    const list = all.filter(x => (tab === 'all' || (tab === 'udhaar' ? x.bal > 0.009 : x.c.type === tab)) && (!q || (x.c.name + ' ' + (x.c.village || '') + ' ' + (x.c.phone || '')).toLowerCase().includes(q)));
    const withU = all.filter(x => x.bal > 0.009);
    const rows = list.map(x => `<tr class="click" data-act="clientModal" data-id="${x.c.id}"><td><div class="who">${avatar(x.c.name)}<div><b>${esc(x.c.name)}</b><div class="hint">${esc(x.c.phone || '')}</div></div></div></td>
      <td>${typePill(x.c.type)}</td><td class="muted">${esc(x.c.village || '')}</td>
      <td class="muted">${fmtDate(x.last) || '—'}</td><td class="num ${x.bal > 0.009 ? 'neg' : 'muted'}">${x.bal > 0.009 ? M(x.bal) : x.bal < -0.009 ? 'Advance ' + M(-x.bal) : 'Settled'}</td></tr>`).join('');
    const tabs = [['all', 'All', all.length], ['udhaar', 'With udhaar', withU.length]].concat(C.CLIENT_TYPES.map(t => [t, t + 's', all.filter(x => x.c.type === t).length]))
      .filter(([k, , n]) => k === 'all' || k === 'udhaar' || n > 0)
      .map(([k, l, n]) => `<button class="seg ${tab === k ? 'on' : ''}" data-act="clientTab" data-tab="${k}">${l}<span>${n}</span></button>`).join('');
    return `<div class="kpis">
        ${kpi({ label: 'Clients', value: String(all.length), icon: 'users', tone: 'blue', sub: C.CLIENT_TYPES.map(t => `${all.filter(x => x.c.type === t).length} ${t.toLowerCase()}s`).filter(s => !s.startsWith('0 ')).join(' · ') })}
        ${kpi({ label: 'Udhaar to collect', value: M(C.sum(withU, x => x.bal)), icon: 'clock', tone: 'amber', sub: withU.length + ' clients owe money' })}
        ${kpi({ label: 'Collected this month', value: M(C.report(d, S.shop, C.monthStart(), C.today()).collected), icon: 'coins', tone: 'green' })}
      </div>
      <div class="panel"><div class="panel-head"><div class="segs">${tabs}</div><div class="toolbar">
        <div class="search">${I('search', 16)}<input id="cq" placeholder="Name, village or phone" value="${esc(S.params.q || '')}"></div>
        <button class="ghost" data-act="exportUdhaar">${I('download', 16)} Excel</button><button data-act="receivePayment">${I('coins', 16)} Receive payment</button><button class="primary" data-act="newCustomer">${I('userPlus', 16)} Add client</button></div></div>
      ${rows ? `<div class="table-wrap"><table><thead><tr><th>Client</th><th>Type</th><th>Village / area</th><th>Last payment</th><th class="num">Udhaar balance</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="4">${list.length} client(s)</td><td class="num">${M(C.sum(list, x => Math.max(0, x.bal)))}</td></tr></tfoot></table></div>` : empty('No clients here yet. Clients are added automatically when you type a new name in a sale.', 'users')}</div>`;
  }
  function afterCustomers(v) {
    const q = v.querySelector('#cq');
    q.oninput = () => { S.params.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { render(); const n = document.getElementById('cq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
  }
  function partyForm(kind, rec) {
    rec = rec || {};
    const isC = kind === 'customers';
    openModal({
      title: (rec.id ? 'Edit ' : 'Add ') + (isC ? 'client' : 'supplier'), submit: 'Save',
      body: `<div class="field"><label>Name</label><input name="name" value="${esc(rec.name)}" required></div>
        <div class="grid2">${isC ? `<div class="field"><label>Client type</label><select name="type" required>${opts(C.CLIENT_TYPES, rec.type || 'Farmer')}</select></div>` : ''}
        <div class="field"><label>Phone</label><input name="phone" value="${esc(rec.phone)}"></div>
        ${isC ? `<div class="field"><label>Village / area</label><input name="village" value="${esc(rec.village)}"></div>` : ''}</div>
        <div class="field"><label>${isC ? 'Old udhaar this client already owes (opening balance)' : 'Amount you already owe this supplier (opening balance)'}</label>
          <input type="number" step="any" name="openingBalance" value="${esc(rec.openingBalance || 0)}"><div class="hint">Use once, to carry over balances from your Excel or register.</div></div>
        <div class="field"><label>Notes</label><input name="notes" value="${esc(rec.notes)}"></div>`,
      onSubmit(fd) {
        if (!fd.name.trim()) return 'Enter a name.';
        if (isC && C.live(D().customers).some(x => x.id !== rec.id && x.name.toLowerCase() === fd.name.trim().toLowerCase())) return 'A client with this name already exists.';
        const r = rec.id ? C.byId(D()[kind], rec.id) : { id: C.uid() };
        Object.assign(r, { name: fd.name.trim(), phone: fd.phone, notes: fd.notes, openingBalance: C.num(fd.openingBalance) });
        if (isC) { r.village = fd.village; r.type = fd.type; }
        C.stamp(r);
        if (!rec.id) D()[kind].push(r);
        commit('Saved');
      }
    });
  }
  function ledgerView(kind) {
    const d = D(), id = S.params.id, isC = kind === 'customer';
    const rec = C.byId(isC ? d.customers : d.suppliers, id);
    if (!rec) return empty('Not found.');
    const rows = isC ? C.customerLedger(d, id, S.shop) : C.supplierLedger(d, id, S.shop);
    const bal = rows.length ? rows[rows.length - 1].balance : 0;
    const payColl = isC ? 'customerPayments' : 'supplierPayments';
    const bought = C.sum(rows, r => isC ? r.debit : r.credit), paidT = C.sum(rows, r => isC ? r.credit : r.debit);
    const last = isC ? C.customerLastPayment(d, id) : '';
    const tr = rows.slice().reverse().map(r => {
      const sale = isC && r.ref ? C.byId(d.sales, r.ref) : null;
      const pay = r.ref ? C.byId(d[payColl], r.ref) : null;
      return `<tr ${sale ? `class="click" data-act="viewSale" data-id="${r.ref}"` : pay ? `class="click" data-act="viewPayment" data-coll="${payColl}" data-id="${r.ref}"` : ''}><td class="muted">${fmtDate(r.date) || '—'}</td><td>${esc(r.type)} ${r.shopId && shopCol() ? `<span class="pill">${esc(C.shopName(d, r.shopId))}</span>` : ''} ${sale ? statusPill(sale) : ''}${r.notes ? `<div class="hint">${esc(r.notes)}</div>` : ''}</td>
      <td class="num">${(isC ? r.debit : r.credit) ? M(isC ? r.debit : r.credit) : ''}</td><td class="num ok">${(isC ? r.credit : r.debit) ? M(isC ? r.credit : r.debit) : ''}</td>
      <td class="num"><b>${M(r.balance)}</b></td>
      <td class="num actions">${pay && pay.shopId === own() ? `<button class="ghost small danger" data-act="delPayment" data-coll="${payColl}" data-id="${r.ref}">${I('trash', 15)}</button>` : sale ? `<button class="ghost small" data-act="viewSale" data-id="${r.ref}">${I('eye', 15)}</button>` : ''}</td></tr>`;
    }).join('');
    return `<button class="ghost back" data-act="go" data-view="${isC ? 'customers' : 'suppliers'}">${I('arrowLeft', 16)} ${isC ? 'All clients' : 'All suppliers'}</button>
      <div class="profile">${avatar(rec.name, true)}<div class="profile-main"><h2>${esc(rec.name)} ${isC ? typePill(rec.type) : ''}</h2><div class="hint">${esc([rec.village, rec.phone, rec.notes].filter(Boolean).join(' · ') || 'No contact details')}</div></div>
        <div class="toolbar"><button class="ghost" data-act="${isC ? 'editCustomer' : 'editSupplier'}" data-id="${id}">${I('edit', 16)} Edit</button>
        ${isC ? `<button data-act="newSaleFor" data-id="${id}">${I('plus', 16)} New sale</button>` : ''}
        <button class="primary" data-act="${isC ? 'receivePayment' : 'payPayment'}" data-id="${id}">${I('coins', 16)} ${isC ? 'Receive payment' : 'Make payment'}</button></div></div>
      <div class="kpis">
        ${kpi({ label: isC ? 'Udhaar balance' : 'You owe', value: M(bal), icon: 'clock', tone: bal > 0.009 ? 'red' : 'green', sub: bal > 0.009 ? (isC ? 'To collect' : 'To pay') : 'All settled' })}
        ${kpi({ label: isC ? 'Total bought' : 'Total purchases', value: M(bought), icon: 'receipt', tone: 'blue' })}
        ${kpi({ label: 'Total paid', value: M(paidT), icon: 'coins', tone: 'green', sub: last ? 'Last payment ' + fmtDate(last) : '' })}
      </div>
      ${panel('Account history', tr ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Details</th><th class="num">${isC ? 'Bill amount' : 'Purchase amount'}</th><th class="num">Paid</th><th class="num">Balance</th><th></th></tr></thead><tbody>${tr}</tbody></table></div>` : empty('No entries yet.', 'clock'))}`;
  }
  function paymentForm(kind, presetId, presetAmount, editRec) {
    const d = D(), isC = kind === 'customer';
    const list = sortedLive(isC ? d.customers : d.suppliers, 'name');
    if (!list.length) return toast(isC ? 'Add a client first.' : 'Add a supplier first.', true);
    const label = r => r.name + ' — balance ' + M(isC ? C.customerBalance(d, r.id, 'all') : C.supplierBalance(d, r.id, 'all'));
    openModal({
      title: editRec ? 'Edit payment' : isC ? 'Receive payment from client' : 'Pay supplier', submit: 'Save payment',
      body: `<div class="grid2"><div class="field"><label>${isC ? 'Receipt no.' : 'Payment no.'}</label><input class="auto" readonly tabindex="-1" value="${esc(editRec ? editRec.no : C.nextNo(d, isC ? 'customerPayments' : 'supplierPayments', own()))}"></div><div></div></div>
        <div class="field"><label>${isC ? 'Client' : 'Supplier'}</label><select name="pid" required>${opts(list.map(r => ({ value: r.id, label: label(r) })), presetId || '', 'Choose…')}</select></div>
        <div class="grid3"><div class="field"><label>Amount (Rs)</label><input type="number" step="any" min="0" name="amount" value="${editRec ? editRec.amount : presetAmount || ''}" required></div>
        <div class="field"><label>Date</label><input type="date" name="date" value="${editRec ? editRec.date : C.today()}" required></div>
        <div class="field"><label>Method</label><select name="method" required>${opts(C.PAY_METHODS, editRec ? editRec.method : 'Cash')}</select></div></div>
        <div class="field"><label>Reference / transaction no.</label><input name="ref" placeholder="Optional — e.g. Kisan Card slip, cheque or bank transaction no." value="${esc(editRec ? editRec.ref || '' : '')}"></div>
        <div class="field"><label>Notes</label><input name="notes" value="${esc(editRec ? editRec.notes : '')}"></div>`,
      onSubmit(fd) {
        if (!fd.pid) return 'Choose who the payment is ' + (isC ? 'from.' : 'to.');
        const amt = C.num(fd.amount);
        if (amt <= 0) return 'Enter an amount.';
        if (editRec) {
          Object.assign(editRec, { date: fd.date, amount: amt, method: fd.method, ref: (fd.ref || '').trim(), notes: fd.notes });
          editRec[isC ? 'customerId' : 'supplierId'] = fd.pid;
          C.stamp(editRec); commit('Payment updated'); return;
        }
        const rec = { id: C.uid(), shopId: own(), no: C.nextNo(d, isC ? 'customerPayments' : 'supplierPayments', own()), date: fd.date, amount: amt, method: fd.method, ref: (fd.ref || '').trim(), notes: fd.notes };
        rec[isC ? 'customerId' : 'supplierId'] = fd.pid;
        d[isC ? 'customerPayments' : 'supplierPayments'].push(C.stamp(rec));
        commit('Payment saved');
      }
    });
  }
  function viewSuppliers() {
    const d = D();
    const list = sortedLive(d.suppliers, 'name').map(s => ({ s, bal: C.supplierBalance(d, s.id, S.shop) }));
    const rows = list.map(x => `<tr class="click" data-act="supplierModal" data-id="${x.s.id}"><td><div class="who">${avatar(x.s.name)}<b>${esc(x.s.name)}</b></div></td><td>${esc(x.s.phone || '')}</td><td>${esc(x.s.notes || '')}</td><td class="num ${x.bal > 0 ? 'pos' : 'ok'}">${M(x.bal)}</td></tr>`).join('');
    return `<div class="panel"><div class="panel-head"><h3>Suppliers</h3><div class="toolbar"><button data-act="payPayment">${I('coins', 16)} Make payment</button><button class="primary" data-act="newSupplier">${I('plus', 16)} Add supplier</button></div></div>
      ${rows ? `<table><thead><tr><th>Supplier</th><th>Phone</th><th>Notes</th><th class="num">You owe</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="3">Total</td><td class="num">${M(C.sum(list, x => x.bal))}</td></tr></tfoot></table>` : '<div class="empty">No suppliers yet. Add the company distributor you buy from.</div>'}</div>`;
  }

  // ======================================================================
  // SHOP EXPENSES
  // ======================================================================
  function viewExpenses() {
    const p = S.params;
    const list = byDateDesc(C.live(D().expenses).filter(e => C.inShop(e, S.shop) && C.inRange(e, p.from || ALL(), p.to || C.today())));
    const byCat = {};
    list.forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + C.num(e.amount); });
    const rows = list.map(e => `<tr class="click" data-act="viewExpense" data-id="${e.id}"><td><b>${esc(e.no || '')}</b></td><td class="muted">${fmtDate(e.date)}</td><td>${esc(e.category)} ${shopTag(e)}</td><td>${esc(e.notes || '')}</td><td class="num">${M(e.amount)}</td>
      <td class="num">${e.shopId === own() ? `<button class="ghost small" data-act="editExpense" data-id="${e.id}" title="Edit">${I('edit', 15)}</button><button class="ghost small danger" data-act="delExpense" data-id="${e.id}" title="Delete">${I('trash', 15)}</button>` : ''}</td></tr>`).join('');
    const catItems = Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v }));
    const tot = C.sum(list, e => e.amount);
    return `<div class="kpis">${kpi({ label: 'Shop expenses', value: M(tot), icon: 'wallet', tone: 'amber', sub: list.length + ' entries in this period' })}
      ${kpi({ label: 'Biggest cost', value: catItems[0] ? esc(catItems[0].label) : '—', icon: 'tag', tone: 'blue', sub: catItems[0] ? M(catItems[0].value) + ' · ' + Math.round(catItems[0].value / tot * 100) + '%' : '' })}</div>
      <div class="two-col" style="grid-template-columns:2fr 1fr"><div class="panel"><div class="panel-head"><div class="toolbar">${rangeBar('e')}</div><button class="primary" data-act="newExpense">${I('plus', 16)} Add expense</button></div>
      ${rows ? `<table><thead><tr><th>No.</th><th>Date</th><th>Category</th><th>Notes</th><th class="num">Amount</th><th></th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="4">Total</td><td class="num">${M(C.sum(list, e => e.amount))}</td><td></td></tr></tfoot></table>` : empty('No expenses in this period.', 'wallet')}</div>
      <div class="panel"><div class="panel-head"><h3>By category</h3></div>${catItems.length ? `<div class="panel-body">${Viz.hbars(catItems, { fmt: C.moneyShort, color: Viz.SERIES[1] })}</div>` : empty('No expenses', 'wallet')}</div></div>`;
  }
  function expenseForm(e, coll, cats) {
    coll = coll || 'expenses'; cats = cats || C.EXPENSE_CATEGORIES; e = e || {};
    const personal = coll === 'personalExpenses';
    openModal({
      title: (e.id ? 'Edit ' : 'Add ') + (personal ? 'personal expense' : 'shop expense'), submit: 'Save',
      body: `${personal ? '' : `<div class="grid2"><div class="field"><label>Expense no.</label><input class="auto" readonly tabindex="-1" value="${esc(e.no || C.nextNo(D(), 'expenses', own()))}"></div><div></div></div>`}
        <div class="grid3"><div class="field"><label>Date</label><input type="date" name="date" value="${e.date || C.today()}" required></div>
        <div class="field"><label>Category</label><select name="category" required>${opts(cats, e.category)}</select></div>
        <div class="field"><label>Amount (Rs)</label><input type="number" step="any" min="0" name="amount" value="${esc(e.amount || '')}" required></div></div>
        <div class="field"><label>Notes</label><input name="notes" value="${esc(e.notes)}"></div>`,
      onSubmit(fd) {
        if (C.num(fd.amount) <= 0) return 'Enter an amount.';
        const r = e.id ? C.byId(D()[coll], e.id) : { id: C.uid() };
        Object.assign(r, { date: fd.date, category: fd.category, amount: C.num(fd.amount), notes: fd.notes });
        if (!personal && !e.id) { r.shopId = own(); r.no = C.nextNo(D(), 'expenses', own()); }
        C.stamp(r);
        if (!e.id) D()[coll].push(r);
        commit('Expense saved');
      }
    });
  }

  // ======================================================================
  // KISAN CARD CASH-OUT SERVICE
  // ======================================================================
  const defPct = () => { const v = D().settings.cardCommissionPct; return v === undefined || v === '' ? 2 : C.num(v); };
  function viewCardCash() {
    const p = S.params, d = D();
    const from = p.from || ALL(), to = p.to || C.today();
    const list = byDateDesc(C.live(d.cardCashouts || []).filter(c => C.inShop(c, S.shop) && C.inRange(c, from, to)));
    const r = C.report(d, S.shop, from, to);
    const rows = list.map(c => `<tr class="click" data-act="viewCardCash" data-id="${c.id}"><td><b>${esc(c.no || '')}</b> ${shopTag(c)}</td><td class="muted">${fmtDate(c.date)}</td>
      <td>${esc(c.clientName || 'Walk-in')}${c.ref ? `<div class="hint">${esc(c.ref)}</div>` : ''}</td><td class="num">${M(c.amount)}</td>
      <td class="num">${Q(c.pct)}%</td><td class="num ok"><b>${M(c.commission)}</b></td><td class="num">${M(C.num(c.amount) - C.num(c.commission))}</td></tr>`).join('');
    return `<div class="kpis">
        ${kpi({ label: 'Commission earned', value: M(r.cardCommission), icon: 'coins', tone: 'green', sub: 'Added to net profit' })}
        ${kpi({ label: 'Amount swiped', value: M(r.cardSwiped), icon: 'card', tone: 'blue', sub: r.cardCount + ' transaction' + (r.cardCount === 1 ? '' : 's') })}
        ${kpi({ label: 'Cash given to clients', value: M(r.cardCashGiven), icon: 'wallet', tone: 'amber', sub: 'Paid out of the shop cash' })}
        ${kpi({ label: 'Average commission', value: r.cardSwiped ? (Math.round(r.cardCommission / r.cardSwiped * 1000) / 10) + '%' : '—', icon: 'trend', tone: 'blue', sub: 'Default rate ' + defPct() + '%' })}
      </div>
      <div class="panel"><div class="panel-head"><div class="toolbar">${rangeBar('k')}</div><button class="primary" data-act="newCardCash">${I('plus', 16)} New cash-out</button></div>
      ${rows ? `<table><thead><tr><th>No.</th><th>Date</th><th>Client</th><th class="num">Swiped</th><th class="num">Rate</th><th class="num">Commission</th><th class="num">Cash given</th></tr></thead><tbody>${rows}</tbody>
        <tfoot><tr><td colspan="3">Total</td><td class="num">${M(r.cardSwiped)}</td><td></td><td class="num">${M(r.cardCommission)}</td><td class="num">${M(r.cardCashGiven)}</td></tr></tfoot></table>`
        : empty('No Kisan Card cash-outs in this period. When a client swipes the card for cash, add it here.', 'card')}</div>`;
  }
  function cardCashForm(c) {
    c = c || {};
    const pct0 = c.id ? C.num(c.pct) : defPct();
    openModal({
      title: (c.id ? 'Edit' : 'New') + ' Kisan Card cash-out', submit: 'Save',
      body: `<p class="hint" style="margin-top:0">The client swipes the Kisan Card on the machine; the shop gives cash and keeps a commission.</p>
        <div class="grid2"><div class="field"><label>No.</label><input class="auto" readonly tabindex="-1" value="${esc(c.no || C.nextNo(D(), 'cardCashouts', own()))}"></div>
        <div class="field"><label>Date</label><input type="date" name="date" value="${c.date || C.today()}" required></div></div>
        <div class="grid2"><div class="field"><label>Client name</label><input name="clientName" value="${esc(c.clientName)}" placeholder="Optional"></div>
        <div class="field"><label>Card / slip no.</label><input name="ref" value="${esc(c.ref)}" placeholder="Optional, e.g. last 4 digits or slip no."></div></div>
        <div class="grid3"><div class="field"><label>Amount swiped (Rs)</label><input type="number" step="any" min="0" name="amount" id="kcAmt" value="${esc(c.amount || '')}" required></div>
        <div class="field"><label>Commission %</label><input type="number" step="any" min="0" max="100" name="pct" id="kcPct" value="${pct0}" required></div>
        <div class="field"><label>Commission (Rs)</label><input type="number" step="any" min="0" name="commission" id="kcCom" value="${esc(c.id ? c.commission : '')}" required></div></div>
        <div class="kc-sum"><div><span>Give the client in cash</span><b id="kcCash">Rs 0</b></div><div><span>Shop keeps (profit)</span><b id="kcKeep" class="ok">Rs 0</b></div></div>`,
      onOpen(form) {
        const a = form.querySelector('#kcAmt'), pc = form.querySelector('#kcPct'), cm = form.querySelector('#kcCom');
        const show = () => { const amt = C.num(a.value), com = C.num(cm.value); form.querySelector('#kcCash').textContent = M(Math.max(0, amt - com)); form.querySelector('#kcKeep').textContent = M(com); };
        const fromPct = () => { cm.value = a.value ? C.round2(C.num(a.value) * C.num(pc.value) / 100) : ''; show(); };
        a.oninput = fromPct; pc.oninput = fromPct;
        cm.oninput = () => { if (C.num(a.value) > 0) pc.value = Math.round(C.num(cm.value) / C.num(a.value) * 10000) / 100; show(); };
        show(); if (!c.id) a.focus();
      },
      onSubmit(fd) {
        const amt = C.num(fd.amount), com = C.num(fd.commission);
        if (amt <= 0) return 'Enter the amount swiped.';
        if (com < 0 || com >= amt) return 'Commission must be less than the amount swiped.';
        const r = c.id ? C.byId(D().cardCashouts, c.id) : { id: C.uid(), shopId: own(), no: C.nextNo(D(), 'cardCashouts', own()) };
        Object.assign(r, { date: fd.date, clientName: (fd.clientName || '').trim(), ref: (fd.ref || '').trim(), amount: amt, pct: C.num(fd.pct), commission: C.round2(com) });
        C.stamp(r);
        if (!c.id) D().cardCashouts.push(r);
        commit('Cash-out saved — commission ' + M(com));
      }
    });
  }
  function viewCardCashRec(id) {
    const c = C.byId(D().cardCashouts, id); if (!c) return;
    const mine = c.shopId === own();
    openModal({
      title: 'Kisan Card cash-out',
      body: `<div class="rec-hero"><div class="rec-amt">${M(c.commission)}</div><span class="pill ok">Commission</span></div>
        ${kv([['No.', esc(c.no || '')], ['Date', fmtDate(c.date)], ['Client', esc(c.clientName || 'Walk-in')], ['Card / slip no.', esc(c.ref || '—')], ['Amount swiped', M(c.amount)], ['Commission rate', Q(c.pct) + '%'], ['Cash given', M(C.num(c.amount) - C.num(c.commission))]])}`,
      extraFoot: mine ? `<button type="button" class="danger" id="del">${I('trash', 15)} Delete</button><button type="button" class="primary" id="edit">${I('edit', 15)} Edit</button>` : '',
      onOpen(form) {
        if (!mine) return;
        form.querySelector('#edit').onclick = () => cardCashForm(c);
        form.querySelector('#del').onclick = () => confirmBox('Delete cash-out', `Delete ${esc(c.no || '')} (${M(c.amount)} swiped)?`, 'Delete', () => { c.deleted = true; C.stamp(c); commit('Cash-out deleted'); });
      }
    });
  }

  // ======================================================================
  // REPORTS
  // ======================================================================
  function viewReports() {
    const d = D(), p = S.params;
    const from = p.from || ALL(), to = p.to || C.today();
    const r = C.report(d, S.shop, from, to);
    const months = C.monthlySeries(d, S.shop, 12, C.today());
    const mLabel = k => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+k.slice(5, 7) - 1];
    const cats = C.categorySales(d, S.shop, from, to);
    const expRows = Object.entries(r.expensesByCategory).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v }));
    const top = r.topProducts.slice(0, 8).map(x => ({ label: prodName(x.productId), value: x.revenue, sub: 'profit ' + M(x.revenue - x.cost) + ' · qty ' + Q(x.qty) }));
    const pl = [['Sales', r.revenue, ''], ['Cost of goods sold', -r.cogs, ''], ['Gross profit', r.grossProfit, 'sub'], ['Kisan Card commission', r.cardCommission, ''], ['Shop expenses', -r.expenseTotal, ''],
      ['Net profit before stock loss', r.netBeforeStock, 'sub'], ['Stock lost (write-offs)', -r.stockLoss, ''], ['Net profit after stock loss', r.netProfit, 'total']].filter(x => x[0] !== 'Kisan Card commission' || x[1])
      .map(([l, v, c]) => `<div class="pl-row ${c}"><span>${l}</span><b class="${c === 'total' ? (v >= 0 ? 'ok' : 'neg') : ''}">${M(v)}</b></div>`).join('');
    return `<div class="panel"><div class="panel-head"><div class="toolbar">${rangeBar('r')}</div>
        <button class="ghost" data-act="exportSales">${I('download', 16)} Export sales to Excel</button></div></div>
      <div class="kpis">
        ${kpi({ label: 'Sales', value: M(r.revenue), icon: 'receipt', tone: 'blue', sub: r.salesCount + ' bills' })}
        ${kpi({ label: 'Gross profit', value: M(r.grossProfit), icon: 'trend', tone: 'green', sub: r.revenue ? Math.round(r.grossProfit / r.revenue * 100) + '% margin' : '' })}
        ${kpi({ label: 'Net profit before stock loss', value: M(r.netBeforeStock), icon: 'coins', tone: r.netBeforeStock >= 0 ? 'green' : 'red', sub: r.cardCommission ? 'Incl. Kisan Card commission ' + M(r.cardCommission) : 'Sales profit − expenses' })}
        ${kpi({ label: 'Net profit after stock loss', value: M(r.netProfit), icon: 'coins', tone: r.netProfit >= 0 ? 'green' : 'red', sub: 'Stock lost ' + M(r.stockLoss) })}
        ${kpi({ label: 'Cash in − cash out', value: M(r.netCash), icon: 'wallet', tone: r.netCash >= 0 ? 'blue' : 'red', sub: 'In ' + C.moneyShort(r.cashIn) + ' · Out ' + C.moneyShort(r.cashOut) })}
      </div>
      <div class="grid-3">${panel('Sales and net profit — last 12 months', `<div class="chart">${Viz.bars(months.map(m => mLabel(m.month)), [{ name: 'Sales', values: months.map(m => m.revenue) }, { name: 'Net profit', values: months.map(m => Math.max(0, m.netProfit)), color: Viz.SERIES[2] }], { fmt: C.moneyShort, tipFmt: M })}</div>`, '', 'span2')}
        ${panel('Profit & loss', `<div class="panel-body pl">${pl}<div class="pl-note hint">${r.writeOffs ? `Stock written off ${M(r.writeOffs)} at cost · lost ${M(r.stockLoss)} · got back ${M(r.stockRecovered)}<br>` : ''}Udhaar given ${M(r.creditGiven)} · collected ${M(r.collected)} · purchases ${M(r.purchasesTotal)}</div></div>`)}</div>
      <div class="grid-3">${panel('Best-selling products', top.length ? `<div class="panel-body">${Viz.hbars(top, { fmt: C.moneyShort })}</div>` : empty('No sales in this period.', 'tag'))}
        ${panel('Sales by category', cats.length ? `<div class="panel-body">${Viz.hbars(cats.map(c => ({ label: c.category, value: c.revenue })), { fmt: C.moneyShort, color: Viz.SERIES[2] })}</div>` : empty('No sales in this period.', 'tag'))}
        ${panel('Money received by payment method', Object.keys(r.receivedByMethod).length ? `<div class="panel-body">${Viz.hbars(Object.entries(r.receivedByMethod).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: v })), { fmt: M, color: Viz.SERIES[0] })}<div class="hint" style="margin-top:12px">Sales paid at the counter, udhaar payments received and Kisan Card cash-out swipes. Use this to check Kisan Card and bank amounts against your statements.</div></div>` : empty('No money received in this period.', 'coins'))}
        ${panel('Expenses by category', expRows.length ? `<div class="panel-body">${Viz.hbars(expRows, { fmt: C.moneyShort, color: Viz.SERIES[1] })}</div>` : empty('No expenses in this period.', 'wallet'))}</div>`;
  }

  // ======================================================================
  // OWNER'S SECTION
  // ======================================================================
  function viewOwner() {
    const d = D();
    if (d.settings.pinHash && !S.ownerUnlocked) {
      return `<div class="lock card"><div class="big">${I('lock', 40)}</div><h2>Owner's Section</h2><p class="hint">Investments and personal expenses. Enter your PIN to open.</p>
        <form id="pinForm"><input type="password" id="pin" placeholder="PIN" inputmode="numeric" style="text-align:center;font-size:18px;margin-bottom:10px"><button class="primary" style="width:100%">Open</button></form>
        <p class="err" id="pinErr"></p></div>`;
    }
    const tab = S.params.tab || 'overview';
    const tabs = `<div class="tabs">${[['overview', 'Overview'], ['investments', 'Investments'], ['personal', 'Personal expenses']].map(([k, l]) => `<button class="${tab === k ? 'active' : ''}" data-act="ownerTab" data-tab="${k}">${l}</button>`).join('')}
      <span style="margin-left:auto"></span>${d.settings.pinHash ? '<button data-act="lockOwner">Lock</button>' : '<span class="hint" style="align-self:center">Tip: set a PIN in Data & Settings to lock this section.</span>'}</div>`;
    const inv = C.investmentSummary(d);
    if (tab === 'investments') {
      const rows = inv.rows.map(x => `<tr class="click" data-act="openInvestment" data-id="${x.inv.id}"><td><b>${esc(x.inv.name)}</b><div class="hint">${esc(x.inv.type)}${x.inv.ownershipPct ? ' · ' + x.inv.ownershipPct + '% share' : ''}</div></td>
        <td>${fmtDate(x.inv.startDate)}</td><td class="num">${M(x.invested)}</td><td class="num">${M(x.returns)}</td><td class="num">${M(x.withdrawn)}</td>
        <td class="num ${x.net >= 0 ? 'ok' : 'pos'}">${M(x.net)}</td><td>${fmtDate(x.lastDate)}</td></tr>`).join('');
      return tabs + `<div class="panel"><div class="panel-head"><h3>My investments</h3><div class="toolbar"><button data-act="newInvTxn">${I('plus', 16)} Add entry</button><button class="primary" data-act="newInvestment">${I('plus', 16)} New investment</button></div></div>
        ${rows ? `<table><thead><tr><th>Investment</th><th>Started</th><th class="num">Money put in</th><th class="num">Returns / profit</th><th class="num">Taken out</th><th class="num">Net (back − in)</th><th>Last entry</th></tr></thead><tbody>${rows}</tbody>
        <tfoot><tr><td colspan="2">Total</td><td class="num">${M(inv.invested)}</td><td class="num">${M(inv.returns)}</td><td class="num">${M(inv.withdrawn)}</td><td class="num">${M(inv.net)}</td><td></td></tr></tfoot></table>` : '<div class="empty">Add each business, property or partnership you have money in.</div>'}</div>
        <p class="hint">“Returns” = profit, rent or dividends received. “Taken out” = capital you withdrew. Net shows how much has come back compared with what you put in.</p>`;
    }
    if (tab === 'personal') {
      const p = S.params;
      const list = byDateDesc(C.live(d.personalExpenses).filter(e => C.inRange(e, p.from || ALL(), p.to || C.today())));
      const ps = C.personalSummary(d, p.from || ALL(), p.to || C.today());
      const rows = list.map(e => `<tr class="click" data-act="viewPersonal" data-id="${e.id}"><td class="muted">${fmtDate(e.date)}</td><td>${esc(e.category)}</td><td>${esc(e.notes || '')}</td><td class="num">${M(e.amount)}</td>
        <td class="num"><button class="ghost small" data-act="editPersonal" data-id="${e.id}" title="Edit">${I('edit', 15)}</button><button class="ghost small danger" data-act="delPersonal" data-id="${e.id}" title="Delete">${I('trash', 15)}</button></td></tr>`).join('');
      const cat = Object.entries(ps.byCategory).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${M(v)}</td></tr>`).join('');
      return tabs + `<div class="two-col" style="grid-template-columns:2fr 1fr"><div class="panel"><div class="panel-head"><div class="toolbar">${rangeBar('o')}</div><button class="primary" data-act="newPersonal">${I('plus', 16)} Add expense</button></div>
        ${rows ? `<table><thead><tr><th>Date</th><th>Category</th><th>Notes</th><th class="num">Amount</th><th></th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="3">Total</td><td class="num">${M(ps.total)}</td><td></td></tr></tfoot></table>` : '<div class="empty">No personal expenses in this period.</div>'}</div>
        <div class="panel"><div class="panel-head"><h3>By category</h3></div>${cat ? `<table><tbody>${cat}</tbody></table>` : '<div class="empty">-</div>'}</div></div>`;
    }
    const m = C.report(d, 'all', C.monthStart(), C.today());
    const ps = C.personalSummary(d, C.monthStart(), C.today());
    return tabs + `<div class="kpis">
        ${kpi({ label: 'Total money invested', value: M(inv.invested), icon: 'coins', tone: 'blue', sub: inv.rows.length + ' investment(s)' })}
        ${kpi({ label: 'Returns received', value: M(inv.returns), icon: 'trend', tone: 'green', sub: 'Capital withdrawn ' + M(inv.withdrawn) })}
        ${kpi({ label: 'Shop net profit this month', value: M(m.netProfit), icon: 'receipt', tone: m.netProfit >= 0 ? 'green' : 'red', sub: d.shops.length > 1 ? 'All shops on this laptop' : '' })}
        ${kpi({ label: 'Personal spend this month', value: M(ps.total), icon: 'wallet', tone: 'amber', sub: 'Shop profit − spend: ' + M(m.netProfit - ps.total) })}
      </div>
      <div class="grid-2">${panel('Where your money is', inv.rows.length ? `<div class="panel-body">${Viz.hbars(inv.rows.map(r => ({ label: r.inv.name, value: r.invested, sub: 'returns ' + M(r.returns) })), { fmt: C.moneyShort })}</div>` : empty('No investments yet', 'coins'), `<button class="ghost small" data-act="ownerTab" data-tab="investments">Manage</button>`)}
        ${panel('Returns received by investment', inv.rows.some(r => r.returns > 0) ? `<div class="panel-body">${Viz.hbars(inv.rows.filter(r => r.returns > 0).map(r => ({ label: r.inv.name, value: r.returns })), { fmt: C.moneyShort, color: Viz.SERIES[2] })}</div>` : empty('No returns recorded yet', 'trend'))}</div>
      <p class="hint">This section stays on this laptop. When you export data to another laptop, it is left out unless you tick “Include Owner's Section”.</p>`;
  }
  function afterOwner(v) {
    const f = v.querySelector('#pinForm');
    if (f) {
      v.querySelector('#pin').focus();
      f.onsubmit = async e => {
        e.preventDefault();
        if (await sha(v.querySelector('#pin').value) === D().settings.pinHash) { S.ownerUnlocked = true; render(); }
        else v.querySelector('#pinErr').textContent = 'Wrong PIN.';
      };
    }
    bindRange(v, 'o');
  }
  function investmentForm(inv) {
    inv = inv || {};
    openModal({
      title: inv.id ? 'Edit investment' : 'New investment', submit: 'Save',
      body: `<div class="field"><label>Name</label><input name="name" value="${esc(inv.name)}" placeholder="e.g. Target Zarai shop, Plot in DHA, Rice mill partnership" required></div>
        <div class="grid3"><div class="field"><label>Type</label><select name="type" required>${opts(C.INVESTMENT_TYPES, inv.type)}</select></div>
        <div class="field"><label>Start date</label><input type="date" name="startDate" value="${inv.startDate || C.today()}" required></div>
        <div class="field"><label>My share (%)</label><input type="number" step="any" min="0" max="100" name="ownershipPct" value="${esc(inv.ownershipPct || 100)}"></div></div>
        ${inv.id ? '' : '<div class="field"><label>Amount invested at start (Rs)</label><input type="number" step="any" min="0" name="initial"></div>'}
        <div class="field"><label>Notes</label><input name="notes" value="${esc(inv.notes)}"></div>`,
      onSubmit(fd) {
        if (!fd.name.trim()) return 'Enter a name.';
        const r = inv.id ? C.byId(D().investments, inv.id) : { id: C.uid() };
        Object.assign(r, { name: fd.name.trim(), type: fd.type, startDate: fd.startDate, ownershipPct: C.num(fd.ownershipPct), notes: fd.notes });
        C.stamp(r);
        if (!inv.id) {
          D().investments.push(r);
          if (C.num(fd.initial) > 0) D().investmentTxns.push(C.stamp({ id: C.uid(), investmentId: r.id, date: fd.startDate, kind: 'invest', amount: C.num(fd.initial), notes: 'Initial investment' }));
        }
        commit('Investment saved');
      }
    });
  }
  function invTxnForm(invId) {
    const list = sortedLive(D().investments, 'name');
    if (!list.length) return toast('Add an investment first.', true);
    openModal({
      title: 'Add investment entry', submit: 'Save',
      body: `<div class="field"><label>Investment</label><select name="investmentId" required>${opts(list.map(i => ({ value: i.id, label: i.name })), invId || '')}</select></div>
        <div class="grid3"><div class="field"><label>Type of entry</label><select name="kind" required>${opts([{ value: 'invest', label: 'Put more money in' }, { value: 'return', label: 'Profit / return received' }, { value: 'withdraw', label: 'Took capital out' }])}</select></div>
        <div class="field"><label>Amount (Rs)</label><input type="number" step="any" min="0" name="amount" required></div>
        <div class="field"><label>Date</label><input type="date" name="date" value="${C.today()}" required></div></div>
        <div class="field"><label>Notes</label><input name="notes"></div>`,
      onSubmit(fd) {
        if (C.num(fd.amount) <= 0) return 'Enter an amount.';
        D().investmentTxns.push(C.stamp({ id: C.uid(), investmentId: fd.investmentId, date: fd.date, kind: fd.kind, amount: C.num(fd.amount), notes: fd.notes }));
        commit('Entry saved');
      }
    });
  }
  function openInvestment(id) {
    const d = D(), inv = C.byId(d.investments, id); if (!inv) return;
    const label = { invest: 'Money put in', return: 'Return received', withdraw: 'Capital taken out' };
    const tx = byDateDesc(C.live(d.investmentTxns).filter(t => t.investmentId === id));
    const rows = tx.map(t => `<tr><td>${fmtDate(t.date)}</td><td>${label[t.kind]}</td><td>${esc(t.notes || '')}</td><td class="num">${M(t.amount)}</td><td class="num"><button type="button" class="small danger" data-act="delInvTxn" data-id="${t.id}">Delete</button></td></tr>`).join('');
    openModal({
      title: inv.name, wide: true,
      body: `<p class="hint">${esc(inv.type)} · started ${fmtDate(inv.startDate)} · my share ${esc(inv.ownershipPct)}%${inv.notes ? ' · ' + esc(inv.notes) : ''}</p>
        ${rows ? `<table><thead><tr><th>Date</th><th>Entry</th><th>Notes</th><th class="num">Amount</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : '<div class="empty">No entries.</div>'}`,
      extraFoot: `<button type="button" class="danger" id="delInv">${I('trash', 15)} Delete</button><button type="button" id="editInv">${I('edit', 15)} Edit</button><button type="button" class="primary" id="addTx">${I('plus', 15)} Add entry</button>`,
      onOpen(form) {
        form.querySelector('#editInv').onclick = () => investmentForm(inv);
        form.querySelector('#addTx').onclick = () => invTxnForm(id);
        form.querySelector('#delInv').onclick = () => confirmBox('Delete investment', `Delete <b>${esc(inv.name)}</b> and all its entries?`, 'Delete', () => {
          inv.deleted = true; C.stamp(inv);
          d.investmentTxns.filter(t => t.investmentId === id).forEach(t => { t.deleted = true; C.stamp(t); });
          commit('Investment deleted');
        });
      }
    });
  }

  // ======================================================================
  // DATA & SETTINGS
  // ======================================================================
  function viewSettings() {
    const d = D(), s = d.settings;
    const counts = `${C.live(d.products).length} products · ${C.live(d.customers).length} clients · ${C.live(d.sales).length} sales · ${C.live(d.purchases).length} purchases`;
    const shops = d.shops.map(x => `<tr><td>${esc(x.name)}</td><td>${x.id === s.shopId ? '<span class="pill st-good">This computer</span>' : '<span class="pill">Imported</span>'}</td>
      <td class="num">${C.live(d.sales).filter(r => r.shopId === x.id).length}</td></tr>`).join('');
    const hours = Array.from({ length: 13 }, (_, i) => i + 11).map(h => ({ value: h, label: (h > 12 ? h - 12 : h) + ':00 ' + (h >= 12 ? 'PM' : 'AM') }));
    let perm = 'unsupported'; try { perm = window.Notification ? Notification.permission : 'unsupported'; } catch (e) { /* ignore */ }
    const lb = s.lastBackupAt;
    return `<div class="grid-3">
      <div class="panel span2"><div class="panel-head"><h3>${I('cloud', 16)} Backup</h3>${lb ? `<span class="pill st-good">${I('check', 12)} Last backup ${new Date(lb).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span>` : '<span class="pill st-bad">No backup yet</span>'}</div><div class="panel-body">
        <div class="backup-hero"><div><b>Back up at the end of every day</b><p class="hint">Saves everything in one Excel file: sales, stock, clients, payments, expenses and the Owner's Section. Save it in your <b>Google Drive</b> folder so it is safe in the cloud. The same file restores everything on any computer.</p></div>
          <button class="primary big" data-act="backupNow">${I('cloud', 18)} Backup now</button></div>
        ${S.info.platform !== 'browser' ? `<div class="subcard folder-row" style="margin-top:14px">${I('file', 16)}<div style="flex:1"><b>Backup folder</b><div class="hint">${S.backupFolder ? esc(S.backupFolder) + ' — <b>Backup now</b> saves here straight away.' : 'Not chosen yet. The first <b>Backup now</b> asks where to save; pick your <b>Google Drive</b> folder and it is remembered.'}</div></div>
          <button type="button" class="ghost" data-act="chooseBackupFolder">${S.backupFolder ? 'Change folder' : 'Choose folder'}</button>${S.backupFolder ? `<button type="button" class="ghost" data-act="openBackupFolder">Open</button>` : ''}</div>` : ''}
        <div class="two-col" style="margin-top:16px"><div class="subcard"><h4 class="sec">Restore or add from a file</h4>
          <label class="inline radio"><input type="radio" name="imode" value="replace" checked> <span><b>Restore</b> — replace everything on this computer with the backup (new or repaired computer).</span></label>
          <label class="inline radio"><input type="radio" name="imode" value="merge"> <span><b>Add</b> — keep this computer's data and add another shop's records, to see all shops together.</span></label>
          <button data-act="importData">${I('upload', 16)} Choose backup file (.xlsx)…</button></div>
        <div class="subcard"><h4 class="sec">Copy for another computer</h4><p class="hint">Same Excel file, for sending to another shop by USB, email or WhatsApp.</p>
          <label class="inline radio"><input type="checkbox" id="incPriv"> <span>Include the Owner's Section (investments, personal expenses)</span></label>
          <button data-act="exportData">${I('download', 16)} Save copy (.xlsx)</button></div></div>
        ${d.shops.length > 1 ? `<h4 class="sec" style="margin-top:16px">Shops on this computer</h4><div class="table-wrap"><table><thead><tr><th>Shop</th><th></th><th class="num">Sales</th></tr></thead><tbody>${shops}</tbody></table></div>` : ''}
      </div></div>
      <div class="panel"><div class="panel-head"><h3>${I('bell', 16)} Notifications</h3></div><div class="panel-body"><form id="notifForm">
        <div class="field"><label>Alert me when a client's udhaar is more than (Rs)</label><input type="number" min="0" step="1000" name="udhaarLimit" value="${esc(s.udhaarLimit)}" required></div>
        <div class="field"><label>Remind me to back up every day at (Pakistan time, PKT)</label><select name="backupHour" required>${opts(hours, s.backupHour)}</select>
          <div class="hint">Time in Pakistan now: ${C.pkTime().label} PKT</div></div>
        <div class="field"><label>Warn about expiry this many days before</label><input type="number" min="1" name="expiryWarnDays" value="${esc(s.expiryWarnDays)}" required></div>
        <p class="hint">Low-stock alerts use each product's reorder level.</p>
        <button class="primary">Save</button></form>
        <div class="subcard" style="margin-top:14px"><b>Pop-up alerts</b><p class="hint">${perm === 'granted' ? 'On — alerts also pop up on your screen.' : perm === 'denied' ? 'Blocked in this browser’s settings.' : perm === 'unsupported' ? 'Not available here. The bell at the top still shows every alert.' : 'Show alerts as pop-ups on your screen too.'}</p>
          ${perm === 'default' ? `<button data-act="allowPopups">${I('bell', 15)} Turn on pop-ups</button>` : ''}</div></div></div>
    </div>
    <div class="grid-3">
      <div class="panel"><div class="panel-head"><h3>Shop details</h3></div><div class="panel-body"><form id="setForm">
        <div class="field"><label>Shop name (shown on receipts)</label><input name="shopName" value="${esc(s.shopName)}" required></div>
        <div class="field"><label>Owner name</label><input name="ownerName" value="${esc(s.ownerName)}"></div>
        <div class="field"><label>Kisan Card cash-out commission (%)</label><input type="number" step="any" min="0" max="100" name="cardCommissionPct" value="${esc(defPct())}"><div class="hint">Used as the starting rate on every new cash-out; you can change it per transaction.</div></div>
        <button class="primary">Save details</button></form></div></div>
      <div class="panel"><div class="panel-head"><h3>${I('download', 16)} Excel reports</h3></div><div class="panel-body"><div class="toolbar">
        <button data-act="exportStock">Stock</button><button data-act="exportUdhaar">Clients & udhaar</button><button data-act="exportSales">Sales (all time)</button><button data-act="exportExpenses">Expenses (all time)</button><button data-act="exportPurchases">Purchases (all time)</button></div>
        <p class="hint" style="margin-top:10px">Saved as .xlsx files that open in Excel.</p></div></div>
      <div class="panel"><div class="panel-head"><h3>${I('lock', 16)} Owner's PIN</h3></div><div class="panel-body">
        <p class="hint">Locks the Owner's Section. ${s.pinHash ? 'A PIN is set.' : 'No PIN set yet.'}</p>
        <div class="toolbar"><button data-act="setPin">${s.pinHash ? 'Change PIN' : 'Set PIN'}</button> ${s.pinHash ? '<button class="danger" data-act="removePin">Remove PIN</button>' : ''}</div></div></div>
    </div>
    <div class="panel"><div class="panel-head"><h3>About</h3><div class="toolbar">${S.info.platform !== 'browser' ? '<button class="ghost" data-act="openBackups">Open automatic backups folder</button>' : ''}
      ${C.live(d.sales).length === 0 && C.live(d.products).length === 0 ? '<button data-act="loadDemo">Load demo data</button>' : ''}<button class="danger" data-act="resetAll">Delete all data on this computer…</button></div></div>
      <div class="panel-body"><p class="hint">${counts} · Zarai Shop Manager ${esc(S.info.version || '')} · ${esc(S.info.platform || '')}</p></div></div>`;
  }
  function afterSettings(v) {
    v.querySelector('#setForm').onsubmit = e => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      const s = D().settings;
      s.shopName = fd.shopName.trim() || s.shopName; s.ownerName = fd.ownerName;
      if (fd.cardCommissionPct !== undefined && fd.cardCommissionPct !== '') s.cardCommissionPct = C.num(fd.cardCommissionPct);
      const me = D().shops.find(x => x.id === s.shopId); if (me) me.name = s.shopName;
      commit('Details saved');
    };
    v.querySelector('#notifForm').onsubmit = e => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      const s = D().settings;
      s.udhaarLimit = Math.max(0, C.num(fd.udhaarLimit)); s.backupHour = parseInt(fd.backupHour, 10) || 18;
      s.expiryWarnDays = Math.max(1, parseInt(fd.expiryWarnDays, 10) || 60);
      commit('Notification settings saved');
    };
  }
  function pinForm() {
    const has = !!D().settings.pinHash;
    openModal({
      title: has ? 'Change PIN' : 'Set PIN', submit: 'Save PIN',
      body: `${has ? '<div class="field"><label>Current PIN</label><input type="password" name="old" required></div>' : ''}
        <div class="grid2"><div class="field"><label>New PIN (4+ digits or letters)</label><input type="password" name="pin" required></div>
        <div class="field"><label>Repeat new PIN</label><input type="password" name="pin2" required></div></div>
        <p class="hint">Write it down somewhere safe. If it is lost, the Owner's Section can't be opened from inside the app.</p>`,
      async onSubmit(fd) {
        if (has && await sha(fd.old) !== D().settings.pinHash) return 'Current PIN is wrong.';
        if (fd.pin.length < 4) return 'PIN must be at least 4 characters.';
        if (fd.pin !== fd.pin2) return 'The two PINs do not match.';
        D().settings.pinHash = await sha(fd.pin); S.ownerUnlocked = false;
        commit('PIN saved');
      }
    });
  }
  // ---------- Excel workbooks (backup, transfer, reports) ----------
  const r2 = n => C.round2(C.num(n));
  function sheetFor(kind, d, shop, from, to) {
    const inR = r => C.inShop(r, shop) && C.inRange(r, from, to);
    switch (kind) {
      case 'sales': return { name: 'Sales', money: [5, 6, 7], rows: [['Bill no.', 'Date', 'Client', 'Client type', 'Items', 'Total', 'Paid', 'Udhaar', 'Status', 'Paid by', 'Reference', 'Shop']].concat(
        byDateDesc(C.live(d.sales).filter(inR)).map(s => { const c = C.byId(d.customers, s.customerId); return [s.invoiceNo, s.date, custName(s.customerId), c ? c.type : 'Walk-in', (s.items || []).length, r2(s.total), r2(s.paid), r2(s.total - s.paid), STATUS[C.saleStatus(s)][0], C.num(s.paid) > 0 ? s.payMethod || 'Cash' : '', s.payRef || '', C.shopName(d, s.shopId)]; })) };
      case 'saleItems': { const rows = [['Bill no.', 'Date', 'Client', 'Product', 'Batch', 'Expiry', 'Qty', 'Rate', 'Amount', 'Cost', 'Profit']]; const bm = {}; C.batches(d, 'all').forEach(b => { bm[b.id] = b; });
        byDateDesc(C.live(d.sales).filter(inR)).forEach(s => (s.items || []).forEach(it => { const b = bm[it.batchId] || {}; rows.push([s.invoiceNo, s.date, custName(s.customerId), prodName(it.productId), b.batchNo || '', b.expiry || '', r2(it.qty), r2(it.unitPrice), r2(it.qty * it.unitPrice), r2(it.qty * it.unitCost), r2(it.qty * (it.unitPrice - it.unitCost))]); }));
        return { name: 'Sale items', money: [7, 8, 9, 10], rows }; }
      case 'clients': return { name: 'Clients', money: [4], rows: [['Client', 'Type', 'Phone', 'Village / area', 'Udhaar balance', 'Last payment']].concat(
        sortedLive(d.customers, 'name').map(c => [c.name, c.type, c.phone || '', c.village || '', r2(C.customerBalance(d, c.id, shop)), C.customerLastPayment(d, c.id)])) };
      case 'stock': return { name: 'Stock', money: [9, 10], rows: [['Code', 'Product', 'Pack size', 'Company', 'Category', 'Active ingredient / crop', 'Unit', 'In stock', 'Sellable', 'Sale price', 'Value at cost', 'Next expiry', 'Status']].concat(
        C.stockSummary(d, shop).sort((a, b) => C.productLabel(a.product).localeCompare(C.productLabel(b.product))).map(s => [s.product.code || '', s.product.name, s.product.packSize || '', s.product.company || '', s.product.category, s.product.composition || '', s.product.unit, r2(s.qty), r2(s.sellable), r2(s.product.salePrice), r2(s.value), s.nextExpiry, [s.expired ? 'Expired stock' : '', s.expiring ? 'Expiring' : '', s.low ? 'Low' : '', !s.qty ? 'Out of stock' : ''].filter(Boolean).join(', ')])) };
      case 'batches': return { name: 'Stock batches', money: [5], rows: [['Product', 'Batch', 'Received', 'Expiry', 'Qty left', 'Cost per unit', 'Shop']].concat(
        C.batches(d, shop).filter(b => b.qty > 0).map(b => [prodName(b.productId), b.batchNo, b.date, b.expiry, r2(b.qty), r2(b.unitCost), C.shopName(d, b.shopId)])) };
      case 'purchases': return { name: 'Purchases', money: [4, 5, 6], rows: [['Purchase no.', 'Date', 'Supplier', 'Supplier invoice', 'Total', 'Paid', 'Still owed', 'Type', 'Shop']].concat(
        byDateDesc(C.live(d.purchases).filter(inR)).map(x => [x.no, x.date, x.kind === 'opening' ? 'Opening stock' : supName(x.supplierId), x.invoiceNo || '', r2(x.total), r2(x.paid), r2(x.total - x.paid), x.kind === 'opening' ? 'Opening stock' : 'Purchase', C.shopName(d, x.shopId)])) };
      case 'payments': return { name: 'Payments', money: [5], rows: [['No.', 'Date', 'Type', 'Client / supplier', 'Method', 'Amount', 'Reference', 'Notes']].concat(
        byDateDesc(C.live(d.customerPayments).filter(inR).map(p => ({ p, t: 'Received from client', w: custName(p.customerId) })).concat(C.live(d.supplierPayments).filter(inR).map(p => ({ p, t: 'Paid to supplier', w: supName(p.supplierId) }))).map(x => Object.assign({ date: x.p.date }, x)))
          .map(x => [x.p.no, x.p.date, x.t, x.w, x.p.method || 'Cash', r2(x.p.amount), x.p.ref || '', x.p.notes || ''])) };
      case 'expenses': return { name: 'Shop expenses', money: [3], rows: [['Expense no.', 'Date', 'Category', 'Amount', 'Notes', 'Shop']].concat(
        byDateDesc(C.live(d.expenses).filter(inR)).map(e => [e.no, e.date, e.category, r2(e.amount), e.notes || '', C.shopName(d, e.shopId)])) };
      case 'writeoffs': return { name: 'Write-offs', money: [7, 8, 9, 10], rows: [['No.', 'Date', 'Product', 'Batch', 'Reason', 'Notes', 'Qty', 'Cost each', 'Stock value', 'Money lost', 'Got back', 'Shop']].concat(
        C.writeOffHistory(d, shop).filter(x => inR(x.a)).map(x => [x.a.no || '', x.a.date, prodName(x.productId), x.batchNo, x.a.reason || '', x.a.notes || '', r2(x.qty), r2(x.unitCost), r2(x.value), r2(x.loss), r2(x.recovered), C.shopName(d, x.a.shopId)])) };
      case 'cardcash': return { name: 'Kisan Card cash-outs', money: [4, 6, 7], rows: [['No.', 'Date', 'Client', 'Card / slip no.', 'Amount swiped', 'Commission %', 'Commission', 'Cash given', 'Shop']].concat(
        byDateDesc(C.live(d.cardCashouts || []).filter(inR)).map(c => [c.no, c.date, c.clientName || 'Walk-in', c.ref || '', r2(c.amount), r2(c.pct), r2(c.commission), r2(C.num(c.amount) - C.num(c.commission)), C.shopName(d, c.shopId)])) };
      case 'suppliers': return { name: 'Suppliers', money: [2], rows: [['Supplier', 'Phone', 'You owe']].concat(sortedLive(d.suppliers, 'name').map(s => [s.name, s.phone || '', r2(C.supplierBalance(d, s.id, shop))])) };
      case 'investments': { const iv = C.investmentSummary(d); return { name: 'Investments', money: [3, 4, 5, 6], rows: [['Investment', 'Type', 'My share %', 'Money put in', 'Returns', 'Taken out', 'Net']].concat(iv.rows.map(x => [x.inv.name, x.inv.type, C.num(x.inv.ownershipPct), r2(x.invested), r2(x.returns), r2(x.withdrawn), r2(x.net)])) }; }
      case 'personal': return { name: 'Personal expenses', money: [2], rows: [['Date', 'Category', 'Amount', 'Notes']].concat(byDateDesc(C.live(d.personalExpenses).filter(e => C.inRange(e, from, to))).map(e => [e.date, e.category, r2(e.amount), e.notes || ''])) };
      case 'summary': { const m = C.report(d, shop, C.monthStart(), C.today()), db = C.dashboard(d, shop);
        return { name: 'Summary', money: [1], rows: [['Zarai Shop Manager', ''], ['Shop', d.settings.shopName], ['Saved on', new Date().toLocaleString('en-GB')], ['', ''],
          ['Sales this month', r2(m.revenue)], ['Net profit before stock loss (this month)', r2(m.netBeforeStock)], ['Net profit after stock loss (this month)', r2(m.netProfit)], ['Udhaar to collect', r2(db.udhaarTotal)], ['Owed to suppliers', r2(db.payableTotal)], ['Stock value (cost)', r2(db.stockValue)],
          ['Clients', C.live(d.customers).length], ['Products', C.live(d.products).length], ['', ''], ['To restore', 'Open Zarai Shop Manager → Data & Settings → Restore, and choose this file.']] }; }
    }
  }
  function workbook(d, includePrivate) {
    const kinds = ['summary', 'sales', 'saleItems', 'clients', 'stock', 'batches', 'purchases', 'payments', 'expenses', 'cardcash', 'writeoffs', 'suppliers'].concat(includePrivate ? ['investments', 'personal'] : []);
    const sheets = kinds.map(k => sheetFor(k, d, 'all', null, null));
    const json = JSON.stringify(C.exportData(d, includePrivate));
    const chunks = []; for (let i = 0; i < json.length; i += 30000) chunks.push([json.slice(i, i + 30000)]);
    sheets.push({ name: '_backup', hidden: true, header: false, rows: [['ZARAI_BACKUP_V1']].concat(chunks) });
    return XLSX.write(sheets);
  }
  const fileSafe = s => String(s).replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'shop';
  const stampNow = () => { const n = new Date(), p = v => String(v).padStart(2, '0'); return `${C.today()}-${p(n.getHours())}${p(n.getMinutes())}`; };
  async function doBackup() {
    const d = D();
    const name = `Zarai-backup-${fileSafe(d.settings.shopName)}-${stampNow()}.xlsx`;
    const r = await api.saveBinary(name, workbook(d, true), { backup: true });
    if (!r || !r.ok) return;
    if (api.backupFolder) { const f = await api.backupFolder('get'); S.backupFolder = (f && f.folder) || ''; }
    d.settings.lastBackupAt = new Date().toISOString();
    commit('Backup saved: ' + (r.path || name));
  }
  async function doExport() {
    const inc = !!(document.getElementById('incPriv') && document.getElementById('incPriv').checked);
    const name = `Zarai-transfer-${fileSafe(D().settings.shopName)}-${stampNow()}.xlsx`;
    const r = await api.saveBinary(name, workbook(D(), inc));
    if (r && r.ok) toast('Saved ' + (r.path || name) + (inc ? ' (with Owner\'s Section)' : ''));
  }
  async function exportXlsx(kind) {
    const d = D(), from = S.params.from || ALL(), to = S.params.to || C.today();
    const ranged = ['sales', 'saleItems', 'purchases', 'payments', 'expenses'].includes(kind);
    const sheets = kind === 'sales' ? [sheetFor('sales', d, S.shop, from, to), sheetFor('saleItems', d, S.shop, from, to)] : [sheetFor(kind, d, S.shop, ranged ? from : null, ranged ? to : null)];
    const name = `${fileSafe(sheets[0].name)}${ranged ? `-${from}-to-${to}` : ''}-${C.today()}.xlsx`;
    const r = await api.saveBinary(name, XLSX.write(sheets));
    if (r && r.ok) toast('Saved ' + (r.path || name));
  }
  async function readBackupFile(r) {
    const b = new Uint8Array(r.bytes);
    if (b[0] === 0x50 && b[1] === 0x4B) {
      const wb = await XLSX.read(b);
      const rows = wb.sheets._backup;
      if (!rows || String(rows[0] && rows[0][0]) !== 'ZARAI_BACKUP_V1') throw new Error('This Excel file is not a Zarai Shop Manager backup.');
      return JSON.parse(rows.slice(1).map(x => x[0] || '').join(''));
    }
    return JSON.parse(new TextDecoder().decode(b));
  }
  async function doImport(forceMode) {
    const mode = forceMode || (document.querySelector('input[name=imode]:checked') || {}).value || 'merge';
    const r = await api.openFile();
    if (!r || !r.ok) return;
    let obj;
    try { obj = await readBackupFile(r); } catch (e) { return toast(e.message && e.message.includes('Zarai') ? e.message : 'This file could not be read.', true); }
    const bad = C.validateImport(obj);
    if (bad) return toast(bad, true);
    const info = obj.exportInfo;
    const desc = `<p>Backup of <b>${esc(info.fromShopName)}</b>, saved ${fmtDate(C.today(new Date(info.exportedAt)))} at ${new Date(info.exportedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}${info.includesPrivate ? ', including the Owner\'s Section' : ''}.</p>`;
    if (mode === 'replace') {
      confirmBox('Restore this backup?', desc + '<p><b>Everything on this computer will be replaced</b> by this backup.</p>', 'Restore', async () => {
        await api.backupNow('before-replace');
        S.data = C.replaceData(D(), obj); S.shop = own(); commit('Backup restored');
      });
    } else {
      confirmBox('Add data from this file?', desc + '<p>Records are added to this computer. Records that already exist are updated if the file has a newer version. Nothing is deleted.</p>', 'Add data', async () => {
        await api.backupNow('before-import');
        const res = C.mergeData(D(), obj); S.data = res.data;
        commit(`Imported: ${res.counts.added} new, ${res.counts.updated} updated`);
      });
    }
  }

  // ---------- notifications ----------
  let seenAlerts = null;
  function activeAlerts() { const d = D(), t = C.today(); return C.alerts(d).filter(a => d.settings.dismissed[a.id] !== t); }
  const ALERT_IC = { stock: 'box', expiry: 'clock', udhaar: 'users', backup: 'cloud' };
  function bellPanel() {
    const list = activeAlerts();
    return `<div class="bell-panel" id="bellPanel"><div class="bp-head"><b>Notifications</b><button class="ghost small" data-act="go" data-view="settings">${I('sliders', 14)} Settings</button></div>
      ${list.length ? `<div class="bp-list">${list.map(a => `<div class="bp-item" data-act="alertGo" data-id="${esc(a.id)}"><span class="li-ic ${a.level}">${I(ALERT_IC[a.type], 16)}</span><div><b>${esc(a.title)}</b><div class="hint">${esc(a.text)}</div></div>
        <button class="ghost small" data-act="dismissAlert" data-id="${esc(a.id)}" title="Hide until tomorrow">${I('x', 14)}</button></div>`).join('')}</div>` : `<div class="empty">${I('check', 26)}<div>You're all caught up</div></div>`}</div>`;
  }
  function checkAlerts(fromTimer) {
    const list = activeAlerts();
    const ids = new Set(list.map(a => a.id));
    if (seenAlerts === null) { if (list.length) toast(list.length + ' notification' + (list.length === 1 ? '' : 's') + ' need your attention — see the bell'); }
    else if (fromTimer) {
      const fresh = list.filter(a => !seenAlerts.has(a.id));
      if (fresh.length) {
        toast(fresh[0].title);
        try { if (window.Notification && Notification.permission === 'granted') fresh.slice(0, 3).forEach(a => new Notification(a.title, { body: a.text })); } catch (e) { /* not available here */ }
      }
    }
    seenAlerts = ids;
  }

  // ---------- record windows (click a row) ----------
  const kv = rows => `<div class="kv">${rows.filter(r => r && r[1] !== undefined && r[1] !== '').map(([k, v]) => `<div><span>${esc(k)}</span><b>${v}</b></div>`).join('')}</div>`;
  function viewExpense(id, coll) {
    coll = coll || 'expenses';
    const e = C.byId(D()[coll], id); if (!e) return;
    const personal = coll === 'personalExpenses', mine = personal || e.shopId === own();
    openModal({
      title: (personal ? 'Personal expense' : 'Shop expense'),
      body: `<div class="rec-hero"><div class="rec-amt">${M(e.amount)}</div><span class="pill">${esc(e.category)}</span></div>
        ${kv([e.no ? ['Expense no.', esc(e.no)] : null, ['Date', fmtDate(e.date)], ['Category', esc(e.category)], !personal ? ['Shop', esc(C.shopName(D(), e.shopId))] : null, ['Notes', esc(e.notes || '—')]])}`,
      extraFoot: mine ? `<button type="button" class="danger" id="del">${I('trash', 15)} Delete</button><button type="button" class="primary" id="edit">${I('edit', 15)} Edit</button>` : '',
      onOpen(form) {
        if (!mine) return;
        form.querySelector('#edit').onclick = () => expenseForm(e, coll, personal ? C.PERSONAL_CATEGORIES : C.EXPENSE_CATEGORIES);
        form.querySelector('#del').onclick = () => confirmBox('Delete expense', `Delete ${esc(e.category)} expense of ${M(e.amount)}?`, 'Delete', () => { e.deleted = true; C.stamp(e); commit('Expense deleted'); });
      }
    });
  }
  function viewPayment(id, coll) {
    const p = C.byId(D()[coll], id); if (!p) return;
    const isC = coll === 'customerPayments', who = isC ? custName(p.customerId) : supName(p.supplierId), mine = p.shopId === own();
    openModal({
      title: isC ? 'Payment received' : 'Payment to supplier',
      body: `<div class="rec-hero"><div class="rec-amt ok">${M(p.amount)}</div><span class="pill">${esc(p.method || 'Cash')}</span></div>
        ${kv([[isC ? 'Receipt no.' : 'Payment no.', esc(p.no || '—')], [isC ? 'From client' : 'To supplier', esc(who)], ['Date', fmtDate(p.date)], ['Method', esc(p.method || 'Cash')], p.ref ? ['Reference', esc(p.ref)] : null, ['Shop', esc(C.shopName(D(), p.shopId))], ['Notes', esc(p.notes || '—')]])}`,
      extraFoot: mine ? `<button type="button" class="danger" id="del">${I('trash', 15)} Delete</button><button type="button" class="primary" id="edit">${I('edit', 15)} Edit</button>` : '',
      onOpen(form) {
        if (!mine) return;
        form.querySelector('#edit').onclick = () => paymentForm(isC ? 'customer' : 'supplier', isC ? p.customerId : p.supplierId, null, p);
        form.querySelector('#del').onclick = () => confirmBox('Delete payment', `Delete this payment of ${M(p.amount)}?`, 'Delete', () => { p.deleted = true; C.stamp(p); commit('Payment deleted'); });
      }
    });
  }
  function partyModal(kind, id) {
    const d = D(), isC = kind === 'customer';
    const r = C.byId(isC ? d.customers : d.suppliers, id); if (!r) return;
    const rows = isC ? C.customerLedger(d, id, 'all') : C.supplierLedger(d, id, 'all');
    const bal = rows.length ? rows[rows.length - 1].balance : 0;
    const bought = C.sum(rows, x => isC ? x.debit : x.credit), paid = C.sum(rows, x => isC ? x.credit : x.debit);
    const recent = rows.slice(-6).reverse().map(x => `<tr><td class="muted">${fmtDate(x.date) || '—'}</td><td>${esc(x.type)}</td><td class="num">${M(isC ? x.debit : x.credit) === 'Rs 0' ? '' : M(isC ? x.debit : x.credit)}</td><td class="num ok">${(isC ? x.credit : x.debit) ? M(isC ? x.credit : x.debit) : ''}</td><td class="num"><b>${M(x.balance)}</b></td></tr>`).join('');
    openModal({
      title: isC ? 'Client' : 'Supplier', wide: true,
      body: `<div class="profile flat">${avatar(r.name, true)}<div class="profile-main"><h2>${esc(r.name)} ${isC ? typePill(r.type) : ''}</h2><div class="hint">${esc([r.village, r.phone, r.notes].filter(Boolean).join(' · ') || 'No contact details')}</div></div></div>
        <div class="mini-kpis"><div><span>${isC ? 'Udhaar balance' : 'You owe'}</span><b class="${bal > 0.009 ? 'neg' : 'ok'}">${M(bal)}</b></div><div><span>${isC ? 'Total bought' : 'Total purchases'}</span><b>${M(bought)}</b></div><div><span>Total paid</span><b>${M(paid)}</b></div></div>
        <h4 class="sec">Recent activity</h4>${recent ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Details</th><th class="num">Amount</th><th class="num">Paid</th><th class="num">Balance</th></tr></thead><tbody>${recent}</tbody></table></div>` : '<div class="hint">No activity yet.</div>'}`,
      extraFoot: `<button type="button" class="ghost" id="full">${I('eye', 15)} Full account</button><button type="button" id="edit">${I('edit', 15)} Edit</button>${isC ? `<button type="button" id="sale">${I('plus', 15)} New sale</button>` : ''}<button type="button" class="primary" id="pay">${I('coins', 15)} ${isC ? 'Receive payment' : 'Make payment'}</button>`,
      onOpen(form) {
        form.querySelector('#full').onclick = () => { closeModal(); nav(isC ? 'customer' : 'supplier', { id }); };
        form.querySelector('#edit').onclick = () => partyForm(isC ? 'customers' : 'suppliers', r);
        if (isC) form.querySelector('#sale').onclick = () => newSale(id);
        form.querySelector('#pay').onclick = () => paymentForm(isC ? 'customer' : 'supplier', id);
      }
    });
  }
  // Every required field gets a visible marker on its label.
  function markRequired(root) {
    root.querySelectorAll('input[required], select[required], textarea[required]').forEach(el => {
      const f = el.closest('.field'); const l = f && f.querySelector('label'); if (l) l.classList.add('req');
    });
  }

  // ---------- first run ----------
  function firstRun() {
    openModal({
      title: 'Welcome to Zarai Shop Manager', submit: 'Start',
      body: `<p>Let's set up this laptop. You can change these later in Data & Settings.</p>
        <div class="field"><label>Shop name</label><input name="shopName" placeholder="e.g. Target Zarai Markaz — Chak 12" required></div>
        <div class="field"><label>Owner name</label><input name="ownerName"></div>
        <div class="field"><label>How do you want to start?</label>
          <label class="inline" style="font-weight:400"><input type="radio" name="start" value="empty" checked style="width:auto"> Start with an empty shop</label>
          <label class="inline" style="font-weight:400"><input type="radio" name="start" value="demo" style="width:auto"> Load demo data to explore first (you can delete it later)</label>
          <label class="inline" style="font-weight:400"><input type="radio" name="start" value="import" style="width:auto"> I have a backup file (.xlsx) to restore</label></div>`,
      cancel: 'Later',
      onSubmit(fd) {
        const s = D().settings;
        s.shopName = fd.shopName.trim() || 'My Shop'; s.ownerName = fd.ownerName; s.setupDone = true;
        D().shops.find(x => x.id === s.shopId).name = s.shopName;
        if (fd.start === 'demo') Demo.build(D());
        commit('Welcome!');
        if (fd.start === 'import') setTimeout(() => { nav('settings'); doImport('replace'); }, 80);
      }
    });
  }

  // ---------- actions (event delegation) ----------
  const ACT = {
    go: el => nav(el.dataset.view),
    newSale: () => newSale(), newSaleFor: el => newSale(el.dataset.id), viewSale: el => viewSale(el.dataset.id),
    voidSale: el => { const s = C.byId(D().sales, el.dataset.id); confirmBox('Cancel sale', `Cancel sale <b>${esc(s.invoiceNo)}</b> of ${M(s.total)}? The stock goes back and the client's udhaar is reversed.`, 'Cancel sale', () => { s.deleted = true; C.stamp(s); commit('Sale cancelled'); }); },
    newPurchase: () => newPurchase(), viewPurchase: el => viewPurchase(el.dataset.id),
    voidPurchase: el => {
      const p = C.byId(D().purchases, el.dataset.id);
      const used = C.batches(D(), 'all').some(b => b.purchaseId === p.id && (b.sold > 0 || b.adjusted !== 0));
      if (used) return toast('Some of this stock has already been sold or written off, so this purchase cannot be cancelled.', true);
      confirmBox('Cancel purchase', `Cancel purchase of ${M(p.total)} from ${esc(supName(p.supplierId))}? Its stock will be removed.`, 'Cancel purchase', () => { p.deleted = true; C.stamp(p); commit('Purchase cancelled'); });
    },
    newProduct: () => productForm(), openProduct: el => openProduct(el.dataset.id), writeOff: el => writeOff(el.dataset.id),
    undoWriteOff: el => { const a = C.byId(D().adjustments, el.dataset.id); if (!a) return; confirmBox('Undo write-off', `Undo ${esc(a.no || 'this write-off')}? ${Q(-C.num(a.qty))} goes back into stock and the loss is removed from profit.`, 'Undo', () => { a.deleted = true; C.stamp(a); commit('Write-off undone'); }); },
    stockTab: el => { S.params.tab = el.dataset.tab; render(); },
    newCustomer: () => partyForm('customers'), editCustomer: el => partyForm('customers', C.byId(D().customers, el.dataset.id)),
    openCustomer: el => nav('customer', { id: el.dataset.id }),
    newSupplier: () => partyForm('suppliers'), editSupplier: el => partyForm('suppliers', C.byId(D().suppliers, el.dataset.id)),
    openSupplier: el => nav('supplier', { id: el.dataset.id }),
    receivePayment: el => paymentForm('customer', el.dataset.id), payPayment: el => paymentForm('supplier', el.dataset.id),
    delPayment: el => { const r = C.byId(D()[el.dataset.coll], el.dataset.id); confirmBox('Delete payment', `Delete this payment of ${M(r.amount)}?`, 'Delete', () => { r.deleted = true; C.stamp(r); commit('Payment deleted'); }); },
    newCardCash: () => cardCashForm(), viewCardCash: el => viewCardCashRec(el.dataset.id),
    newExpense: () => expenseForm(), editExpense: el => expenseForm(C.byId(D().expenses, el.dataset.id)),
    delExpense: el => { const r = C.byId(D().expenses, el.dataset.id); confirmBox('Delete expense', `Delete ${esc(r.category)} expense of ${M(r.amount)}?`, 'Delete', () => { r.deleted = true; C.stamp(r); commit('Expense deleted'); }); },
    viewExpense: el => viewExpense(el.dataset.id), viewPersonal: el => viewExpense(el.dataset.id, 'personalExpenses'),
    viewPayment: el => viewPayment(el.dataset.id, el.dataset.coll),
    clientModal: el => partyModal('customer', el.dataset.id), supplierModal: el => partyModal('supplier', el.dataset.id),
    salesTab: el => { S.params.tab = el.dataset.tab; render(); },
    clientTab: el => { S.params.tab = el.dataset.tab; render(); },
    collect: el => { const s = C.byId(D().sales, el.dataset.id); paymentForm('customer', s.customerId, C.round2(s.total - s.paid)); },
    preset: el => { S.params.from = el.dataset.from; S.params.to = el.dataset.to; render(); },
    ownerTab: el => { S.params = { tab: el.dataset.tab }; render(); }, lockOwner: () => { S.ownerUnlocked = false; render(); },
    newInvestment: () => investmentForm(), openInvestment: el => openInvestment(el.dataset.id), newInvTxn: () => invTxnForm(),
    delInvTxn: el => { const t = C.byId(D().investmentTxns, el.dataset.id); t.deleted = true; C.stamp(t); const inv = t.investmentId; commit('Entry deleted'); openInvestment(inv); },
    newPersonal: () => expenseForm(null, 'personalExpenses', C.PERSONAL_CATEGORIES),
    editPersonal: el => expenseForm(C.byId(D().personalExpenses, el.dataset.id), 'personalExpenses', C.PERSONAL_CATEGORIES),
    delPersonal: el => { const r = C.byId(D().personalExpenses, el.dataset.id); confirmBox('Delete expense', `Delete ${esc(r.category)} expense of ${M(r.amount)}?`, 'Delete', () => { r.deleted = true; C.stamp(r); commit('Deleted'); }); },
    setPin: () => pinForm(),
    removePin: () => openModal({ title: 'Remove PIN', submit: 'Remove', body: '<div class="field"><label>Current PIN</label><input type="password" name="old" required></div>',
      async onSubmit(fd) { if (await sha(fd.old) !== D().settings.pinHash) return 'Wrong PIN.'; D().settings.pinHash = ''; commit('PIN removed'); } }),
    exportData: () => doExport(), importData: () => doImport(), backupNow: () => doBackup(),
    toggleBell: () => { S.bellOpen = !S.bellOpen; render(); },
    dismissAlert: el => { D().settings.dismissed[el.dataset.id] = C.today(); save(); render(); },
    alertGo: el => {
      const a = C.alerts(D()).find(x => x.id === el.dataset.id); S.bellOpen = false; render(); if (!a) return;
      if (a.type === 'backup') doBackup(); else if (a.type === 'udhaar') partyModal('customer', a.ref); else openProduct(a.ref);
    },
    allowPopups: async () => { try { await Notification.requestPermission(); } catch (e) { /* ignore */ } render(); },
    exportPurchases: () => exportXlsx('purchases'),
    chooseBackupFolder: async () => { const r = await api.backupFolder('choose'); S.backupFolder = (r && r.folder) || ''; render(); if (S.backupFolder) toast('Backups will be saved in ' + S.backupFolder); },
    openBackupFolder: () => api.backupFolder('open'),
    openBackups: async () => { const r = await api.openBackups(); if (!r || !r.ok) toast('Backups folder is only available in the desktop app.', true); },
    exportStock: () => exportXlsx('stock'), exportUdhaar: () => exportXlsx('clients'), exportSales: () => exportXlsx('sales'), exportExpenses: () => exportXlsx('expenses'),
    loadDemo: () => { Demo.build(D()); commit('Demo data loaded'); },
    resetAll: () => openModal({ title: 'Delete all data on this laptop', submit: 'Delete everything',
      body: '<p>This removes every record on this laptop. Export a data file first if you might need it. A backup copy is still kept in the backups folder.</p><div class="field"><label>Type DELETE to confirm</label><input name="c" required></div>',
      async onSubmit(fd) { if (fd.c !== 'DELETE') return 'Type DELETE in capital letters.'; await api.backupNow('before-delete-all'); const name = D().settings.shopName; S.data = C.emptyData(name); S.data.settings.setupDone = true; S.shop = own(); S.ownerUnlocked = false; commit('All data deleted'); } })
  };

  document.addEventListener('click', e => {
    if (S.bellOpen && !e.target.closest('.bell-wrap')) { S.bellOpen = false; render(); }
    const n = e.target.closest('#nav a');
    if (n) { nav(n.dataset.view); return; }
    const el = e.target.closest('[data-act]');
    if (el && ACT[el.dataset.act]) { e.preventDefault(); ACT[el.dataset.act](el); }
  });
  document.addEventListener('keydown', e => {
    if ((e.key === 'n' || e.key === 'N') && !e.metaKey && !e.ctrlKey && document.getElementById('modal').classList.contains('hidden') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && S.view !== 'owner') { e.preventDefault(); newSale(); }
  });
  document.addEventListener('keydown', e => { const m = document.getElementById('modal'); if (e.key === 'Escape' && !m.classList.contains('hidden')) (m._tryClose || closeModal)(); });

  const VIEWS = {
    dashboard: viewDashboard, sales: viewSales, purchases: viewPurchases, stock: viewStock, customers: viewCustomers,
    customer: () => ledgerView('customer'), suppliers: viewSuppliers, supplier: () => ledgerView('supplier'),
    expenses: viewExpenses, cardcash: viewCardCash, reports: viewReports, owner: viewOwner, settings: viewSettings
  };
  const AFTER = {
    dashboard: v => bindRange(v, 'd'), sales: afterSales, purchases: v => bindRange(v, 'p'), stock: afterStock, customers: afterCustomers,
    expenses: v => bindRange(v, 'e'), cardcash: v => bindRange(v, 'k'), reports: v => bindRange(v, 'r'), owner: afterOwner, settings: afterSettings
  };

  // ---------- start ----------
  async function start() {
    S.info = (await api.info()) || {};
    try { const bf = api.backupFolder ? await api.backupFolder('get') : null; S.backupFolder = (bf && bf.folder) || ''; } catch (e) { S.backupFolder = ''; }
    let raw = null;
    try { raw = await api.load(); } catch (e) { raw = null; }
    let data = null;
    if (raw) { try { data = JSON.parse(raw); } catch (e) { toast('Data file could not be read. A new one was started; check the backups folder.', true); } }
    S.data = C.migrate(data || C.emptyData());
    S.shop = own();
    render();
    if (!S.data.settings.setupDone) firstRun();
    if (!data) save();
    setTimeout(() => checkAlerts(false), 1200);
    setInterval(() => { if (!S.bellOpen && document.getElementById('modal').classList.contains('hidden')) renderTopOnly(); checkAlerts(true); }, 60000);
  }
  function renderTopOnly() { const v = document.getElementById('view'), st = v.scrollTop; render(); v.scrollTop = st; }
  window.ZaraiApp = { state: S, nav, render }; // for testing
  start();
})();
