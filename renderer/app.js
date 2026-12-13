/* Zarai Shop Manager - screens. */
(function () {
  'use strict';
  const C = window.Core;

  // ---------- storage bridge (desktop app) with browser fallback for testing ----------
  const api = window.api || {
    async load() { return localStorage.getItem('zarai-data'); },
    async save(json) { localStorage.setItem('zarai-data', json); return { ok: true }; },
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
    async backupNow() { return { ok: true }; },
    saveSync(json) { localStorage.setItem('zarai-data', json); return { ok: true }; }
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
  const prodName = id => { const p = C.byId(D().products, id); return p ? p.name : '(deleted product)'; };
  const custName = id => { if (!id) return 'Walk-in (cash)'; const c = C.byId(D().customers, id); return c ? c.name : '(deleted farmer)'; };
  const supName = id => { if (!id) return 'Cash purchase'; const s = C.byId(D().suppliers, id); return s ? s.name : '(deleted supplier)'; };
  const sortedLive = (arr, key) => C.live(arr).slice().sort((a, b) => String(a[key] || '').localeCompare(String(b[key] || '')));
  const byDateDesc = arr => arr.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const shopCol = () => S.shop === 'all';
  const shopTag = r => shopCol() ? `<span class="badge grey">${esc(C.shopName(D(), r.shopId))}</span>` : '';
  function stat(label, value, sub, cls) { return `<div class="card stat ${cls || ''}"><div class="label">${esc(label)}</div><div class="value">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`; }
  function nextNo(coll, prefix) {
    let max = 1000;
    C.live(D()[coll]).filter(r => r.shopId === own()).forEach(r => { const n = parseInt(String(r.invoiceNo || '').replace(/\D/g, ''), 10); if (n > max) max = n; });
    return prefix + (max + 1);
  }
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
  function openModal({ title, body, submit, onSubmit, onOpen, wide, cancel, extraFoot }) {
    const m = document.getElementById('modal');
    m.innerHTML = `<div class="modal ${wide ? 'wide' : ''}"><form id="mform" autocomplete="off">
      <div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="link" data-close>✕</button></div>
      <div class="modal-body">${body}</div>
      <div class="modal-foot"><span class="err" id="merr"></span>${extraFoot || ''}
        <button type="button" data-close>${esc(cancel || (onSubmit ? 'Cancel' : 'Close'))}</button>
        ${onSubmit ? `<button type="submit" class="primary">${esc(submit || 'Save')}</button>` : ''}</div>
    </form></div>`;
    m.classList.remove('hidden');
    const form = m.querySelector('#mform');
    m.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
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
    dashboard: 'Dashboard', sales: 'Sales', purchases: 'Purchases', stock: 'Stock & Products', customers: 'Farmers (Udhaar)',
    customer: 'Farmer account', suppliers: 'Suppliers', supplier: 'Supplier account', expenses: 'Shop Expenses',
    reports: 'Reports', owner: "Owner's Section", settings: 'Data & Settings'
  };
  function nav(view, params) { S.view = view; S.params = params || {}; render(); document.getElementById('view').scrollTop = 0; }

  function render() {
    const d = D();
    document.getElementById('brandShop').textContent = d.settings.shopName;
    document.getElementById('title').textContent = TITLES[S.view] || '';
    const navKey = S.view === 'customer' ? 'customers' : S.view === 'supplier' ? 'suppliers' : S.view;
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.dataset.view === navKey));
    document.getElementById('footInfo').textContent = 'Version ' + (S.info.version || '') ;

    // shop selector
    const top = document.getElementById('topRight');
    if (d.shops.length > 1 && S.view !== 'owner' && S.view !== 'settings') {
      const list = [{ value: own(), label: d.settings.shopName + ' (this laptop)' }]
        .concat(d.shops.filter(s => s.id !== own()).map(s => ({ value: s.id, label: s.name })))
        .concat([{ value: 'all', label: 'All shops combined' }]);
      top.innerHTML = `<label style="margin:0">Showing</label><select id="shopSel" style="width:auto">${opts(list, S.shop)}</select>`;
      top.querySelector('#shopSel').onchange = e => { S.shop = e.target.value; render(); };
    } else top.innerHTML = '';
    document.getElementById('banner').innerHTML = !viewingOwn() && S.view !== 'owner' && S.view !== 'settings'
      ? `<div class="banner">You are viewing <b>${esc(S.shop === 'all' ? 'all shops combined' : C.shopName(d, S.shop))}</b>. Anything new you add is saved to <b>${esc(d.settings.shopName)}</b> (this laptop).</div>` : '';

    const v = document.getElementById('view');
    const fn = VIEWS[S.view] || VIEWS.dashboard;
    v.innerHTML = fn();
    if (AFTER[S.view]) AFTER[S.view](v);
  }

  // ======================================================================
  // DASHBOARD
  // ======================================================================
  function viewDashboard() {
    const d = D(), db = C.dashboard(d, S.shop);
    const quick = `<div class="toolbar" style="margin-bottom:16px">
      <button class="primary" data-act="newSale">+ New sale</button>
      <button data-act="newPurchase">+ New purchase</button>
      <button data-act="receivePayment">Receive payment</button>
      <button data-act="newExpense">+ Expense</button></div>`;
    const cards = `<div class="cards">
      ${stat("Today's sales", M(db.today.revenue), db.today.salesCount + ' sale(s)', 'green')}
      ${stat('Cash received today', M(db.today.cashIn), 'Sales paid + udhaar collected', 'blue')}
      ${stat('This month net profit', M(db.month.netProfit), 'Sales ' + M(db.month.revenue), db.month.netProfit >= 0 ? 'green' : 'red')}
      ${stat('Udhaar to collect', M(db.udhaarTotal), db.udhaarCount + ' farmer(s)', 'amber')}
      ${stat('Payable to suppliers', M(db.payableTotal), '', 'red')}
      ${stat('Stock value (cost)', M(db.stockValue), '', 'blue')}
    </div>`;
    const lowRows = db.low.map(s => `<tr><td>${esc(s.product.name)}</td><td class="num">${Q(s.sellable)}</td><td class="num">${Q(s.product.reorderLevel)}</td></tr>`).join('');
    const expRows = db.expired.concat(db.expiring.filter(x => !db.expired.includes(x))).map(s => {
      const warn = d.settings.expiryWarnDays;
      return s.batches.filter(b => C.batchStatus(b, warn) !== 'ok').map(b => {
        const st = C.batchStatus(b, warn);
        return `<tr><td>${esc(s.product.name)} ${shopCol() ? `<span class="badge grey">${esc(C.shopName(d, b.shopId))}</span>` : ''}</td><td>${esc(b.batchNo)}</td><td>${fmtDate(b.expiry)}</td><td class="num">${Q(b.qty)}</td><td>${st === 'expired' ? '<span class="badge red">Expired</span>' : '<span class="badge amber">Expiring soon</span>'}</td></tr>`;
      }).join('');
    }).join('');
    const udRows = db.topUdhaar.map(x => `<tr class="click" data-act="openCustomer" data-id="${x.c.id}"><td>${esc(x.c.name)}</td><td>${esc(x.c.village || '')}</td><td class="num pos">${M(x.bal)}</td></tr>`).join('');
    return quick + cards + `<div class="two-col">
      <div class="panel"><div class="panel-head"><h3>⚠️ Expired / expiring stock</h3><span class="hint">Warning ${d.settings.expiryWarnDays} days before expiry</span></div>
        ${expRows ? `<table><thead><tr><th>Product</th><th>Batch</th><th>Expiry</th><th class="num">Qty</th><th></th></tr></thead><tbody>${expRows}</tbody></table>` : '<div class="empty">Nothing expiring soon 👍</div>'}</div>
      <div class="panel"><div class="panel-head"><h3>📉 Low stock</h3></div>
        ${lowRows ? `<table><thead><tr><th>Product</th><th class="num">In stock</th><th class="num">Reorder at</th></tr></thead><tbody>${lowRows}</tbody></table>` : '<div class="empty">All products above reorder level</div>'}</div>
    </div>
    <div class="panel"><div class="panel-head"><h3>👨‍🌾 Biggest udhaar balances</h3><button class="small" data-act="go" data-view="customers">All farmers</button></div>
      ${udRows ? `<table><thead><tr><th>Farmer</th><th>Village</th><th class="num">Balance</th></tr></thead><tbody>${udRows}</tbody></table>` : '<div class="empty">No udhaar outstanding</div>'}</div>`;
  }

  // ======================================================================
  // SALES
  // ======================================================================
  function rangeBar(prefix) {
    const p = S.params;
    if (!p.from) p.from = C.monthStart();
    if (!p.to) p.to = C.today();
    return `<label style="margin:0">From</label><input type="date" id="${prefix}From" value="${p.from}">
      <label style="margin:0">To</label><input type="date" id="${prefix}To" value="${p.to}">`;
  }
  function bindRange(v, prefix) {
    const f = v.querySelector('#' + prefix + 'From'), t = v.querySelector('#' + prefix + 'To');
    if (f) f.onchange = () => { S.params.from = f.value; render(); };
    if (t) t.onchange = () => { S.params.to = t.value; render(); };
  }

  function viewSales() {
    const p = S.params, q = (p.q || '').toLowerCase();
    const list = byDateDesc(C.live(D().sales).filter(s => C.inShop(s, S.shop) && C.inRange(s, p.from || C.monthStart(), p.to || C.today())))
      .filter(s => !q || custName(s.customerId).toLowerCase().includes(q) || String(s.invoiceNo).toLowerCase().includes(q));
    const rows = list.map(s => {
      const due = C.round2(s.total - s.paid);
      return `<tr><td>${fmtDate(s.date)}</td><td>${esc(s.invoiceNo)} ${shopTag(s)}</td><td>${esc(custName(s.customerId))}</td>
        <td>${(s.items || []).length} item(s)</td><td class="num">${M(s.total)}</td><td class="num">${M(s.paid)}</td>
        <td class="num ${due > 0 ? 'pos' : ''}">${due > 0 ? M(due) : '-'}</td>
        <td class="num"><button class="small" data-act="viewSale" data-id="${s.id}">View / print</button>
        ${s.shopId === own() ? `<button class="small danger" data-act="voidSale" data-id="${s.id}">Cancel</button>` : ''}</td></tr>`;
    }).join('');
    return `<div class="panel"><div class="panel-head"><div class="toolbar">${rangeBar('s')}
        <input id="sq" placeholder="Search farmer or bill no." value="${esc(p.q || '')}" style="width:220px"></div>
        <button class="primary" data-act="newSale">+ New sale</button></div>
      ${rows ? `<table><thead><tr><th>Date</th><th>Bill no.</th><th>Farmer</th><th>Items</th><th class="num">Total</th><th class="num">Paid</th><th class="num">Udhaar</th><th></th></tr></thead>
      <tbody>${rows}</tbody><tfoot><tr><td colspan="4">${list.length} sale(s)</td><td class="num">${M(C.sum(list, s => s.total))}</td><td class="num">${M(C.sum(list, s => s.paid))}</td><td class="num">${M(C.sum(list, s => s.total - s.paid))}</td><td></td></tr></tfoot></table>`
      : '<div class="empty">No sales in this period.</div>'}</div>`;
  }
  function afterSales(v) {
    bindRange(v, 's');
    const sq = v.querySelector('#sq');
    sq.oninput = () => { S.params.q = sq.value; clearTimeout(sq._t); sq._t = setTimeout(() => { render(); const n = document.getElementById('sq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
  }

  function newSale(prefCustomer) {
    const d = D();
    const products = sortedLive(d.products, 'name');
    if (!products.length) return toast('Add products first (Stock & Products).', true);
    const stock = {};
    C.stockSummary(d, own()).forEach(s => { stock[s.product.id] = s.sellable; });
    const prodOpts = products.map(p => ({ value: p.id, label: `${p.name} — ${Q(stock[p.id] || 0)} ${p.unit || ''} in stock` }));
    const custOpts = [{ value: '', label: 'Walk-in (cash)' }].concat(sortedLive(d.customers, 'name').map(c => ({ value: c.id, label: c.name + (c.village ? ' — ' + c.village : '') })));
    const body = `<div class="grid3">
        <div class="field"><label>Date</label><input type="date" name="date" value="${C.today()}" required></div>
        <div class="field"><label>Bill no.</label><input name="invoiceNo" value="${nextNo('sales', 'S-')}"></div>
        <div class="field"><label>Farmer</label><select name="customerId">${opts(custOpts, prefCustomer || '')}</select></div></div>
      <table class="lines"><thead><tr><th style="width:46%">Product</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Amount</th><th></th></tr></thead><tbody id="lines"></tbody></table>
      <button type="button" class="small" id="addLine" style="margin-top:6px">+ Add item</button>
      <div class="totals">
        <div class="row"><span>Subtotal</span><b id="sub">Rs 0</b></div>
        <div class="row"><span>Discount</span><input type="number" step="any" min="0" name="discount" value="0"></div>
        <div class="row grand"><span>Total</span><span id="tot">Rs 0</span></div>
        <div class="row"><span>Paid now</span><input type="number" step="any" min="0" name="paid" value="0"></div>
        <div class="row"><span>Udhaar (on credit)</span><b id="due" class="pos">Rs 0</b></div>
        <div class="row"><span></span><button type="button" class="small" id="fullPay">Paid in full</button></div>
      </div>
      <div class="field"><label>Notes</label><input name="notes" placeholder="Optional"></div>`;
    openModal({
      title: 'New sale', wide: true, body, submit: 'Save sale',
      onOpen(form) {
        const tb = form.querySelector('#lines');
        let paidTouched = false;
        const addLine = () => {
          const tr = document.createElement('tr');
          tr.innerHTML = `<td><select data-f="p">${opts(prodOpts, '', 'Choose product…')}</select></td>
            <td><input data-f="q" type="number" step="any" min="0" style="width:90px;text-align:right"></td>
            <td><input data-f="r" type="number" step="any" min="0" style="width:110px;text-align:right"></td>
            <td class="num" data-f="a">-</td><td><button type="button" class="small link" data-rm>✕</button></td>`;
          tb.appendChild(tr);
          tr.querySelector('[data-f=p]').onchange = e => { const pr = C.byId(d.products, e.target.value); if (pr) tr.querySelector('[data-f=r]').value = pr.salePrice || ''; recalc(); tr.querySelector('[data-f=q]').focus(); };
          tr.querySelector('[data-rm]').onclick = () => { tr.remove(); recalc(); };
          tr.querySelectorAll('input').forEach(i => i.oninput = recalc);
        };
        const recalc = () => {
          let sub = 0;
          tb.querySelectorAll('tr').forEach(tr => {
            const a = C.num(tr.querySelector('[data-f=q]').value) * C.num(tr.querySelector('[data-f=r]').value);
            tr.querySelector('[data-f=a]').textContent = a ? M(a) : '-'; sub += a;
          });
          const tot = Math.max(0, C.round2(sub - C.num(form.discount.value)));
          if (!paidTouched && !form.customerId.value) form.paid.value = tot;
          form.querySelector('#sub').textContent = M(sub);
          form.querySelector('#tot').textContent = M(tot);
          form.querySelector('#due').textContent = M(Math.max(0, tot - C.num(form.paid.value)));
          form._total = tot;
        };
        form.querySelector('#addLine').onclick = addLine;
        form.querySelector('#fullPay').onclick = () => { form.paid.value = form._total || 0; paidTouched = true; recalc(); };
        form.discount.oninput = recalc;
        form.paid.oninput = () => { paidTouched = true; recalc(); };
        form.customerId.onchange = recalc;
        addLine(); addLine();
        form._lines = () => Array.from(tb.querySelectorAll('tr')).map(tr => ({
          productId: tr.querySelector('[data-f=p]').value, qty: C.num(tr.querySelector('[data-f=q]').value), price: C.num(tr.querySelector('[data-f=r]').value)
        })).filter(l => l.productId || l.qty);
        recalc();
      },
      onSubmit(fd, form) {
        const lines = form._lines();
        if (!lines.length) return 'Add at least one item.';
        const items = [];
        for (const l of lines) {
          if (!l.productId) return 'Choose a product on every line.';
          if (l.qty <= 0) return 'Enter a quantity for ' + prodName(l.productId) + '.';
          const a = C.allocate(d, own(), l.productId, l.qty, fd.date, items);
          if (!a.ok) return prodName(l.productId) + ': ' + a.error;
          a.parts.forEach(pt => items.push({ productId: l.productId, batchId: pt.batchId, qty: pt.qty, unitPrice: l.price, unitCost: pt.unitCost }));
        }
        const subtotal = C.sum(items, i => i.qty * i.unitPrice);
        const discount = C.num(fd.discount);
        const total = C.round2(subtotal - discount);
        const paid = C.num(fd.paid);
        if (total < 0) return 'Discount is more than the bill.';
        if (paid > total + 0.001) return 'Paid amount is more than the total.';
        if (!fd.customerId && paid + 0.001 < total) return 'Choose a farmer to give udhaar (credit). Walk-in sales must be paid in full.';
        const rec = C.stamp({ id: C.uid(), shopId: own(), date: fd.date, invoiceNo: fd.invoiceNo, customerId: fd.customerId, items, discount, total, paid, notes: fd.notes });
        d.sales.push(rec);
        commit('Sale saved');
        setTimeout(() => viewSale(rec.id), 50);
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
      <div>Bill: ${esc(s.invoiceNo)}<br>Date: ${fmtDate(s.date)}<br>Farmer: ${esc(custName(s.customerId))}</div><div class="line"></div>
      <table><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="line"></div>
      <table>${C.num(s.discount) ? `<tr><td>Discount</td><td class="num">${M(s.discount)}</td></tr>` : ''}
        <tr><td><b>Total</b></td><td class="num"><b>${M(s.total)}</b></td></tr>
        <tr><td>Paid</td><td class="num">${M(s.paid)}</td></tr>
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
      title: 'Sale ' + (s.invoiceNo || ''), wide: true,
      body: `<div class="two-col"><div>${receiptHTML(s)}</div><div><h4 style="margin-top:0">Batches used</h4>
        <table><thead><tr><th>Product</th><th>Batch</th><th>Expiry</th><th class="num">Qty</th><th class="num">Rate</th></tr></thead><tbody>${batchInfo}</tbody></table>
        ${s.notes ? `<p class="hint">Notes: ${esc(s.notes)}</p>` : ''}</div></div>`,
      extraFoot: '<button type="button" class="primary" id="printBtn">🖨️ Print receipt</button>',
      onOpen(form) { form.querySelector('#printBtn').onclick = () => printHTML(receiptHTML(s)); }
    });
  }
  function printHTML(html) { const pa = document.getElementById('printArea'); pa.innerHTML = html; window.print(); }

  // ======================================================================
  // PURCHASES
  // ======================================================================
  function viewPurchases() {
    const p = S.params;
    const list = byDateDesc(C.live(D().purchases).filter(x => C.inShop(x, S.shop) && C.inRange(x, p.from || C.monthStart(), p.to || C.today())));
    const rows = list.map(x => {
      const due = C.round2(x.total - x.paid);
      return `<tr><td>${fmtDate(x.date)}</td><td>${esc(x.invoiceNo)} ${shopTag(x)}</td><td>${esc(supName(x.supplierId))}</td><td>${(x.items || []).length} item(s)</td>
      <td class="num">${M(x.total)}</td><td class="num">${M(x.paid)}</td><td class="num ${due > 0 ? 'pos' : ''}">${due > 0 ? M(due) : '-'}</td>
      <td class="num"><button class="small" data-act="viewPurchase" data-id="${x.id}">View</button>
      ${x.shopId === own() ? `<button class="small danger" data-act="voidPurchase" data-id="${x.id}">Cancel</button>` : ''}</td></tr>`;
    }).join('');
    return `<div class="panel"><div class="panel-head"><div class="toolbar">${rangeBar('p')}</div><button class="primary" data-act="newPurchase">+ New purchase</button></div>
      ${rows ? `<table><thead><tr><th>Date</th><th>Invoice</th><th>Supplier</th><th>Items</th><th class="num">Total</th><th class="num">Paid</th><th class="num">Still owed</th><th></th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="4">${list.length} purchase(s)</td><td class="num">${M(C.sum(list, x => x.total))}</td><td class="num">${M(C.sum(list, x => x.paid))}</td><td class="num">${M(C.sum(list, x => x.total - x.paid))}</td><td></td></tr></tfoot></table>`
      : '<div class="empty">No purchases in this period. Stock comes in through purchases.</div>'}</div>`;
  }
  function newPurchase() {
    const d = D();
    const products = sortedLive(d.products, 'name');
    if (!products.length) return toast('Add products first (Stock & Products).', true);
    const prodOpts = products.map(p => ({ value: p.id, label: p.name + (p.unit ? ' (' + p.unit + ')' : '') }));
    const supOpts = [{ value: '', label: 'Cash purchase (no supplier account)' }].concat(sortedLive(d.suppliers, 'name').map(s => ({ value: s.id, label: s.name })));
    const defSup = (sortedLive(d.suppliers, 'name')[0] || {}).id || '';
    openModal({
      title: 'New purchase (stock in)', wide: true, submit: 'Save purchase',
      body: `<div class="grid3">
        <div class="field"><label>Date</label><input type="date" name="date" value="${C.today()}" required></div>
        <div class="field"><label>Supplier</label><select name="supplierId">${opts(supOpts, defSup)}</select></div>
        <div class="field"><label>Supplier invoice no.</label><input name="invoiceNo"></div></div>
        <table class="lines"><thead><tr><th style="width:34%">Product</th><th>Batch no.</th><th>Expiry date</th><th class="num">Qty</th><th class="num">Cost per unit</th><th class="num">Amount</th><th></th></tr></thead><tbody id="lines"></tbody></table>
        <button type="button" class="small" id="addLine" style="margin-top:6px">+ Add item</button>
        <div class="totals"><div class="row grand"><span>Total</span><span id="tot">Rs 0</span></div>
          <div class="row"><span>Paid now</span><input type="number" step="any" min="0" name="paid" value="0"></div>
          <div class="row"><span>Still owed to supplier</span><b id="due" class="pos">Rs 0</b></div></div>
        <div class="field"><label>Notes</label><input name="notes" placeholder="Optional"></div>`,
      onOpen(form) {
        const tb = form.querySelector('#lines');
        const addLine = () => {
          const tr = document.createElement('tr');
          tr.innerHTML = `<td><select data-f="p">${opts(prodOpts, '', 'Choose product…')}</select></td>
            <td><input data-f="b" style="width:100px"></td><td><input data-f="e" type="date"></td>
            <td><input data-f="q" type="number" step="any" min="0" style="width:80px;text-align:right"></td>
            <td><input data-f="c" type="number" step="any" min="0" style="width:100px;text-align:right"></td>
            <td class="num" data-f="a">-</td><td><button type="button" class="small link" data-rm>✕</button></td>`;
          tb.appendChild(tr);
          tr.querySelector('[data-rm]').onclick = () => { tr.remove(); recalc(); };
          tr.querySelectorAll('input').forEach(i => i.oninput = recalc);
        };
        const recalc = () => {
          let tot = 0;
          tb.querySelectorAll('tr').forEach(tr => { const a = C.num(tr.querySelector('[data-f=q]').value) * C.num(tr.querySelector('[data-f=c]').value); tr.querySelector('[data-f=a]').textContent = a ? M(a) : '-'; tot += a; });
          tot = C.round2(tot);
          if (!form.supplierId.value) form.paid.value = tot;
          form.querySelector('#tot').textContent = M(tot);
          form.querySelector('#due').textContent = M(Math.max(0, tot - C.num(form.paid.value)));
        };
        form.querySelector('#addLine').onclick = addLine;
        form.paid.oninput = recalc; form.supplierId.onchange = recalc;
        addLine(); addLine(); addLine();
        form._lines = () => Array.from(tb.querySelectorAll('tr')).map(tr => ({
          productId: tr.querySelector('[data-f=p]').value, batchNo: tr.querySelector('[data-f=b]').value.trim(), expiry: tr.querySelector('[data-f=e]').value,
          qty: C.num(tr.querySelector('[data-f=q]').value), unitCost: C.num(tr.querySelector('[data-f=c]').value)
        })).filter(l => l.productId || l.qty);
      },
      onSubmit(fd, form) {
        const lines = form._lines();
        if (!lines.length) return 'Add at least one item.';
        for (const l of lines) {
          if (!l.productId) return 'Choose a product on every line.';
          if (l.qty <= 0) return 'Enter a quantity for ' + prodName(l.productId) + '.';
          if (l.expiry && l.expiry < fd.date) return prodName(l.productId) + ': expiry date is before the purchase date.';
        }
        const items = lines.map(l => Object.assign({ id: C.uid() }, l));
        const total = C.sum(items, i => i.qty * i.unitCost);
        const paid = C.num(fd.paid);
        if (paid > total + 0.001) return 'Paid amount is more than the total.';
        if (!fd.supplierId && paid + 0.001 < total) return 'Choose a supplier if part of this purchase is unpaid.';
        d.purchases.push(C.stamp({ id: C.uid(), shopId: own(), date: fd.date, supplierId: fd.supplierId, invoiceNo: fd.invoiceNo, items, total, paid, notes: fd.notes }));
        commit('Purchase saved. Stock updated.');
      }
    });
  }
  function viewPurchase(id) {
    const x = C.byId(D().purchases, id); if (!x) return;
    const bs = C.batches(D(), 'all');
    const rows = (x.items || []).map(it => { const b = bs.find(z => z.id === it.id) || {}; return `<tr><td>${esc(prodName(it.productId))}</td><td>${esc(it.batchNo)}</td><td>${fmtDate(it.expiry)}</td><td class="num">${Q(it.qty)}</td><td class="num">${M(it.unitCost)}</td><td class="num">${M(it.qty * it.unitCost)}</td><td class="num">${Q(b.qty)}</td></tr>`; }).join('');
    openModal({
      title: 'Purchase ' + (x.invoiceNo || ''), wide: true,
      body: `<p><b>${esc(supName(x.supplierId))}</b> · ${fmtDate(x.date)} · ${esc(C.shopName(D(), x.shopId))}</p>
      <table><thead><tr><th>Product</th><th>Batch</th><th>Expiry</th><th class="num">Qty</th><th class="num">Cost</th><th class="num">Amount</th><th class="num">Left now</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="5">Total · Paid ${M(x.paid)}</td><td class="num">${M(x.total)}</td><td></td></tr></tfoot></table>${x.notes ? `<p class="hint">Notes: ${esc(x.notes)}</p>` : ''}`
    });
  }

  // ======================================================================
  // STOCK & PRODUCTS
  // ======================================================================
  function viewStock() {
    const d = D(), p = S.params, q = (p.q || '').toLowerCase();
    const list = C.stockSummary(d, S.shop)
      .filter(s => (!p.cat || s.product.category === p.cat) && (!q || s.product.name.toLowerCase().includes(q)))
      .sort((a, b) => a.product.name.localeCompare(b.product.name));
    const rows = list.map(s => {
      const badges = [s.expired ? '<span class="badge red">Expired stock</span>' : '', s.expiring ? '<span class="badge amber">Expiring</span>' : '', s.low ? '<span class="badge blue">Low</span>' : ''].join(' ');
      return `<tr class="click" data-act="openProduct" data-id="${s.product.id}"><td><b>${esc(s.product.name)}</b></td><td>${esc(s.product.category)}</td>
        <td class="num">${Q(s.qty)} ${esc(s.product.unit || '')}</td><td class="num">${Q(s.sellable)}</td><td class="num">${M(s.product.salePrice)}</td>
        <td class="num">${M(s.value)}</td><td>${fmtDate(s.nextExpiry)}</td><td>${badges}</td></tr>`;
    }).join('');
    return `<div class="panel"><div class="panel-head"><div class="toolbar">
        <input id="stq" placeholder="Search product" value="${esc(p.q || '')}" style="width:200px">
        <select id="stc">${opts(C.PRODUCT_CATEGORIES, p.cat || '', 'All categories')}</select></div>
        <div class="toolbar"><button data-act="exportStock">Export to Excel</button><button class="primary" data-act="newProduct">+ Add product</button></div></div>
      ${rows ? `<table><thead><tr><th>Product</th><th>Category</th><th class="num">In stock</th><th class="num">Sellable</th><th class="num">Sale price</th><th class="num">Value (cost)</th><th>Next expiry</th><th></th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="5">${list.length} product(s)</td><td class="num">${M(C.sum(list, s => s.value))}</td><td colspan="2"></td></tr></tfoot></table>`
      : '<div class="empty">No products yet. Click “Add product” to start your list.</div>'}</div>
      <p class="hint">“Sellable” leaves out expired batches. Click a product to see its batches, edit it, or write off damaged / expired stock.</p>`;
  }
  function afterStock(v) {
    const q = v.querySelector('#stq'), c = v.querySelector('#stc');
    q.oninput = () => { S.params.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { render(); const n = document.getElementById('stq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    c.onchange = () => { S.params.cat = c.value; render(); };
  }
  function productForm(p) {
    p = p || {};
    openModal({
      title: p.id ? 'Edit product' : 'Add product', submit: 'Save',
      body: `<div class="field"><label>Product name</label><input name="name" value="${esc(p.name)}" required></div>
        <div class="grid2"><div class="field"><label>Category</label><select name="category">${opts(C.PRODUCT_CATEGORIES, p.category || 'Insecticide')}</select></div>
        <div class="field"><label>Unit</label><select name="unit">${opts(C.UNITS, p.unit || 'Bottle')}</select></div>
        <div class="field"><label>Sale price (Rs per unit)</label><input type="number" step="any" min="0" name="salePrice" value="${esc(p.salePrice || '')}"></div>
        <div class="field"><label>Reorder when stock falls to</label><input type="number" step="any" min="0" name="reorderLevel" value="${esc(p.reorderLevel || '')}"></div></div>
        <div class="field"><label>Notes</label><input name="notes" value="${esc(p.notes)}" placeholder="e.g. pack size, company"></div>`,
      onSubmit(fd) {
        const name = fd.name.trim();
        if (!name) return 'Enter a name.';
        if (C.live(D().products).some(x => x.id !== p.id && x.name.toLowerCase() === name.toLowerCase())) return 'A product with this name already exists.';
        const rec = p.id ? C.byId(D().products, p.id) : { id: C.uid() };
        Object.assign(rec, { name, category: fd.category, unit: fd.unit, salePrice: C.num(fd.salePrice), reorderLevel: C.num(fd.reorderLevel), notes: fd.notes });
        C.stamp(rec);
        if (!p.id) D().products.push(rec);
        commit('Product saved');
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
      title: p.name, wide: true,
      body: `<p class="hint">${esc(p.category)} · ${esc(p.unit || '')} · Sale price ${M(p.salePrice)} · Reorder at ${Q(p.reorderLevel)}</p>
        <h4>Batches in stock</h4>${rows ? `<table><thead><tr><th>Batch</th>${shopCol() ? '<th>Shop</th>' : ''}<th>Received</th><th>Expiry</th><th class="num">Qty left</th><th class="num">Cost</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : '<div class="empty">No stock. Add it through a purchase.</div>'}`,
      extraFoot: `${!used ? '<button type="button" class="danger" id="delP">Delete product</button>' : ''}<button type="button" id="editP">Edit product</button>`,
      onOpen(form) {
        form.querySelector('#editP').onclick = () => productForm(p);
        const del = form.querySelector('#delP');
        if (del) del.onclick = () => confirmBox('Delete product', `Delete <b>${esc(p.name)}</b>?`, 'Delete', () => { p.deleted = true; C.stamp(p); commit('Product deleted'); });
      }
    });
  }
  function writeOff(batchId) {
    const b = C.batches(D(), own()).find(x => x.id === batchId); if (!b) return;
    openModal({
      title: 'Write off stock — ' + prodName(b.productId), submit: 'Write off',
      body: `<p class="hint">Batch ${esc(b.batchNo || '-')} · ${Q(b.qty)} left · expiry ${fmtDate(b.expiry)}</p>
        <div class="grid2"><div class="field"><label>Quantity to remove</label><input type="number" step="any" min="0" name="qty" value="${b.qty}" required></div>
        <div class="field"><label>Date</label><input type="date" name="date" value="${C.today()}"></div></div>
        <div class="field"><label>Reason</label><select name="reason">${opts(['Expired', 'Damaged / leaked', 'Returned to company', 'Stock count correction', 'Other'])}</select></div>
        <p class="hint">The cost of written-off stock is counted as a loss in reports.</p>`,
      onSubmit(fd) {
        const q = C.num(fd.qty);
        if (q <= 0 || q > b.qty + 1e-9) return 'Enter a quantity between 0 and ' + Q(b.qty) + '.';
        D().adjustments.push(C.stamp({ id: C.uid(), shopId: own(), date: fd.date, batchId, qty: -q, reason: fd.reason }));
        commit('Stock written off');
      }
    });
  }

  // ======================================================================
  // FARMERS (customers) & SUPPLIERS
  // ======================================================================
  function viewCustomers() {
    const d = D(), q = (S.params.q || '').toLowerCase(), only = S.params.only !== 'all';
    const list = sortedLive(d.customers, 'name').map(c => ({ c, bal: C.customerBalance(d, c.id, S.shop), last: C.customerLastPayment(d, c.id) }))
      .filter(x => (!q || (x.c.name + ' ' + (x.c.village || '') + ' ' + (x.c.phone || '')).toLowerCase().includes(q)) && (!only || Math.abs(x.bal) > 0.009 || q));
    const rows = list.map(x => `<tr class="click" data-act="openCustomer" data-id="${x.c.id}"><td><b>${esc(x.c.name)}</b></td><td>${esc(x.c.village || '')}</td><td>${esc(x.c.phone || '')}</td>
      <td>${fmtDate(x.last) || '<span class="hint">never</span>'}</td><td class="num ${x.bal > 0 ? 'pos' : 'ok'}">${M(x.bal)}</td></tr>`).join('');
    return `<div class="panel"><div class="panel-head"><div class="toolbar"><input id="cq" placeholder="Search name, village or phone" value="${esc(S.params.q || '')}" style="width:240px">
        <select id="conly">${opts([{ value: 'due', label: 'With a balance' }, { value: 'all', label: 'All farmers' }], only ? 'due' : 'all')}</select></div>
        <div class="toolbar"><button data-act="exportUdhaar">Export to Excel</button><button data-act="receivePayment">Receive payment</button><button class="primary" data-act="newCustomer">+ Add farmer</button></div></div>
      ${rows ? `<table><thead><tr><th>Farmer</th><th>Village</th><th>Phone</th><th>Last payment</th><th class="num">Udhaar balance</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="4">${list.length} farmer(s)</td><td class="num">${M(C.sum(list, x => x.bal))}</td></tr></tfoot></table>` : '<div class="empty">No farmers here. Add farmers who buy on udhaar.</div>'}</div>`;
  }
  function afterCustomers(v) {
    const q = v.querySelector('#cq');
    q.oninput = () => { S.params.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { render(); const n = document.getElementById('cq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    v.querySelector('#conly').onchange = e => { S.params.only = e.target.value; render(); };
  }
  function partyForm(kind, rec) {
    rec = rec || {};
    const isC = kind === 'customers';
    openModal({
      title: (rec.id ? 'Edit ' : 'Add ') + (isC ? 'farmer' : 'supplier'), submit: 'Save',
      body: `<div class="field"><label>Name</label><input name="name" value="${esc(rec.name)}" required></div>
        <div class="grid2"><div class="field"><label>Phone</label><input name="phone" value="${esc(rec.phone)}"></div>
        ${isC ? `<div class="field"><label>Village / area</label><input name="village" value="${esc(rec.village)}"></div>` : '<div></div>'}</div>
        <div class="field"><label>${isC ? 'Old udhaar already owed by this farmer (opening balance)' : 'Amount you already owe this supplier (opening balance)'}</label>
          <input type="number" step="any" name="openingBalance" value="${esc(rec.openingBalance || 0)}"><div class="hint">Use this once, to carry over balances from your Excel or register.</div></div>
        <div class="field"><label>Notes</label><input name="notes" value="${esc(rec.notes)}"></div>`,
      onSubmit(fd) {
        if (!fd.name.trim()) return 'Enter a name.';
        const r = rec.id ? C.byId(D()[kind], rec.id) : { id: C.uid() };
        Object.assign(r, { name: fd.name.trim(), phone: fd.phone, notes: fd.notes, openingBalance: C.num(fd.openingBalance) });
        if (isC) r.village = fd.village;
        C.stamp(r);
        if (!rec.id) D()[kind].push(r);
        commit('Saved');
      }
    });
  }
  function ledgerView(kind) {
    const d = D(), id = S.params.id, isC = kind === 'customer';
    const rec = C.byId(isC ? d.customers : d.suppliers, id);
    if (!rec) return '<div class="empty">Not found.</div>';
    const rows = isC ? C.customerLedger(d, id, S.shop) : C.supplierLedger(d, id, S.shop);
    const bal = rows.length ? rows[rows.length - 1].balance : 0;
    const payColl = isC ? 'customerPayments' : 'supplierPayments';
    const tr = rows.map(r => `<tr><td>${fmtDate(r.date)}</td><td>${esc(r.type)} ${r.shopId && shopCol() ? `<span class="badge grey">${esc(C.shopName(d, r.shopId))}</span>` : ''}${r.notes ? `<div class="hint">${esc(r.notes)}</div>` : ''}</td>
      <td class="num">${(isC ? r.debit : r.credit) ? M(isC ? r.debit : r.credit) : ''}</td><td class="num">${(isC ? r.credit : r.debit) ? M(isC ? r.credit : r.debit) : ''}</td>
      <td class="num">${M(r.balance)}</td>
      <td class="num">${r.ref && C.byId(d[payColl], r.ref) && C.byId(d[payColl], r.ref).shopId === own() ? `<button class="small danger" data-act="delPayment" data-coll="${payColl}" data-id="${r.ref}">Delete</button>` : r.ref && isC && C.byId(d.sales, r.ref) ? `<button class="small" data-act="viewSale" data-id="${r.ref}">View</button>` : ''}</td></tr>`).join('');
    return `<div class="toolbar" style="margin-bottom:14px"><button data-act="go" data-view="${isC ? 'customers' : 'suppliers'}">← Back</button></div>
      <div class="cards">${stat(isC ? 'Farmer' : 'Supplier', esc(rec.name), esc([rec.village, rec.phone].filter(Boolean).join(' · ')), 'blue')}
      ${stat(isC ? 'Udhaar balance' : 'You owe', M(bal), bal > 0 ? (isC ? 'To collect' : 'To pay') : 'Settled', bal > 0 ? 'red' : 'green')}</div>
      <div class="panel"><div class="panel-head"><h3>Account history</h3><div class="toolbar">
        <button data-act="${isC ? 'editCustomer' : 'editSupplier'}" data-id="${id}">Edit details</button>
        ${isC ? `<button data-act="newSaleFor" data-id="${id}">+ New sale</button>` : ''}
        <button class="primary" data-act="${isC ? 'receivePayment' : 'payPayment'}" data-id="${id}">${isC ? 'Receive payment' : 'Make payment'}</button></div></div>
      ${tr ? `<table><thead><tr><th>Date</th><th>Details</th><th class="num">${isC ? 'Sale amount' : 'Purchase amount'}</th><th class="num">Paid</th><th class="num">Balance</th><th></th></tr></thead><tbody>${tr}</tbody></table>` : '<div class="empty">No entries yet.</div>'}</div>`;
  }
  function paymentForm(kind, presetId) {
    const d = D(), isC = kind === 'customer';
    const list = sortedLive(isC ? d.customers : d.suppliers, 'name');
    if (!list.length) return toast(isC ? 'Add a farmer first.' : 'Add a supplier first.', true);
    const label = r => r.name + ' — balance ' + M(isC ? C.customerBalance(d, r.id, 'all') : C.supplierBalance(d, r.id, 'all'));
    openModal({
      title: isC ? 'Receive payment from farmer' : 'Pay supplier', submit: 'Save payment',
      body: `<div class="field"><label>${isC ? 'Farmer' : 'Supplier'}</label><select name="pid" required>${opts(list.map(r => ({ value: r.id, label: label(r) })), presetId || '', 'Choose…')}</select></div>
        <div class="grid3"><div class="field"><label>Amount (Rs)</label><input type="number" step="any" min="0" name="amount" required></div>
        <div class="field"><label>Date</label><input type="date" name="date" value="${C.today()}"></div>
        <div class="field"><label>Method</label><select name="method">${opts(C.PAY_METHODS)}</select></div></div>
        <div class="field"><label>Notes</label><input name="notes"></div>`,
      onSubmit(fd) {
        if (!fd.pid) return 'Choose who the payment is ' + (isC ? 'from.' : 'to.');
        const amt = C.num(fd.amount);
        if (amt <= 0) return 'Enter an amount.';
        const rec = { id: C.uid(), shopId: own(), date: fd.date, amount: amt, method: fd.method, notes: fd.notes };
        rec[isC ? 'customerId' : 'supplierId'] = fd.pid;
        d[isC ? 'customerPayments' : 'supplierPayments'].push(C.stamp(rec));
        commit('Payment saved');
      }
    });
  }
  function viewSuppliers() {
    const d = D();
    const list = sortedLive(d.suppliers, 'name').map(s => ({ s, bal: C.supplierBalance(d, s.id, S.shop) }));
    const rows = list.map(x => `<tr class="click" data-act="openSupplier" data-id="${x.s.id}"><td><b>${esc(x.s.name)}</b></td><td>${esc(x.s.phone || '')}</td><td>${esc(x.s.notes || '')}</td><td class="num ${x.bal > 0 ? 'pos' : 'ok'}">${M(x.bal)}</td></tr>`).join('');
    return `<div class="panel"><div class="panel-head"><h3>Suppliers</h3><div class="toolbar"><button data-act="payPayment">Make payment</button><button class="primary" data-act="newSupplier">+ Add supplier</button></div></div>
      ${rows ? `<table><thead><tr><th>Supplier</th><th>Phone</th><th>Notes</th><th class="num">You owe</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="3">Total</td><td class="num">${M(C.sum(list, x => x.bal))}</td></tr></tfoot></table>` : '<div class="empty">No suppliers yet. Add the company distributor you buy from.</div>'}</div>`;
  }

  // ======================================================================
  // SHOP EXPENSES
  // ======================================================================
  function viewExpenses() {
    const p = S.params;
    const list = byDateDesc(C.live(D().expenses).filter(e => C.inShop(e, S.shop) && C.inRange(e, p.from || C.monthStart(), p.to || C.today())));
    const byCat = {};
    list.forEach(e => { byCat[e.category] = (byCat[e.category] || 0) + C.num(e.amount); });
    const rows = list.map(e => `<tr><td>${fmtDate(e.date)}</td><td>${esc(e.category)} ${shopTag(e)}</td><td>${esc(e.notes || '')}</td><td class="num">${M(e.amount)}</td>
      <td class="num">${e.shopId === own() ? `<button class="small" data-act="editExpense" data-id="${e.id}">Edit</button> <button class="small danger" data-act="delExpense" data-id="${e.id}">Delete</button>` : ''}</td></tr>`).join('');
    const catRows = Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${M(v)}</td></tr>`).join('');
    return `<div class="two-col" style="grid-template-columns:2fr 1fr"><div class="panel"><div class="panel-head"><div class="toolbar">${rangeBar('e')}</div><button class="primary" data-act="newExpense">+ Add expense</button></div>
      ${rows ? `<table><thead><tr><th>Date</th><th>Category</th><th>Notes</th><th class="num">Amount</th><th></th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="3">Total</td><td class="num">${M(C.sum(list, e => e.amount))}</td><td></td></tr></tfoot></table>` : '<div class="empty">No expenses in this period.</div>'}</div>
      <div class="panel"><div class="panel-head"><h3>By category</h3></div>${catRows ? `<table><tbody>${catRows}</tbody></table>` : '<div class="empty">-</div>'}</div></div>`;
  }
  function expenseForm(e, coll, cats) {
    coll = coll || 'expenses'; cats = cats || C.EXPENSE_CATEGORIES; e = e || {};
    const personal = coll === 'personalExpenses';
    openModal({
      title: (e.id ? 'Edit ' : 'Add ') + (personal ? 'personal expense' : 'shop expense'), submit: 'Save',
      body: `<div class="grid3"><div class="field"><label>Date</label><input type="date" name="date" value="${e.date || C.today()}"></div>
        <div class="field"><label>Category</label><select name="category">${opts(cats, e.category)}</select></div>
        <div class="field"><label>Amount (Rs)</label><input type="number" step="any" min="0" name="amount" value="${esc(e.amount || '')}" required></div></div>
        <div class="field"><label>Notes</label><input name="notes" value="${esc(e.notes)}"></div>`,
      onSubmit(fd) {
        if (C.num(fd.amount) <= 0) return 'Enter an amount.';
        const r = e.id ? C.byId(D()[coll], e.id) : { id: C.uid() };
        Object.assign(r, { date: fd.date, category: fd.category, amount: C.num(fd.amount), notes: fd.notes });
        if (!personal && !e.id) r.shopId = own();
        C.stamp(r);
        if (!e.id) D()[coll].push(r);
        commit('Expense saved');
      }
    });
  }

  // ======================================================================
  // REPORTS
  // ======================================================================
  function viewReports() {
    const d = D(), p = S.params;
    const from = p.from || C.monthStart(), to = p.to || C.today();
    const r = C.report(d, S.shop, from, to);
    const catRows = Object.entries(r.expensesByCategory).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${M(v)}</td></tr>`).join('');
    const topRows = r.topProducts.slice(0, 15).map(x => `<tr><td>${esc(prodName(x.productId))}</td><td class="num">${Q(x.qty)}</td><td class="num">${M(x.revenue)}</td><td class="num">${M(x.revenue - x.cost)}</td></tr>`).join('');
    const presets = [['This month', C.monthStart(), C.today()], ['Last 30 days', C.addDays(C.today(), -30), C.today()], ['This year', C.today().slice(0, 4) + '-01-01', C.today()]];
    return `<div class="toolbar" style="margin-bottom:16px">${rangeBar('r')} ${presets.map(([l, f, t]) => `<button class="small" data-act="preset" data-from="${f}" data-to="${t}">${l}</button>`).join('')}
        <button class="small" data-act="exportSales">Export sales to Excel</button></div>
      <div class="cards">
        ${stat('Sales', M(r.revenue), r.salesCount + ' bill(s)', 'green')}
        ${stat('Cost of goods sold', M(r.cogs), 'What the sold stock cost you', 'blue')}
        ${stat('Gross profit', M(r.grossProfit), r.revenue ? Math.round(r.grossProfit / r.revenue * 100) + '% margin' : '', 'green')}
        ${stat('Shop expenses', M(r.expenseTotal), '', 'amber')}
        ${stat('Stock written off', M(r.writeOffs), 'Expired / damaged', 'red')}
        ${stat('Net profit', M(r.netProfit), 'Gross profit − expenses − write-offs', r.netProfit >= 0 ? 'green' : 'red')}
      </div>
      <div class="cards">
        ${stat('Given on udhaar', M(r.creditGiven), 'Unpaid part of sales', 'amber')}
        ${stat('Udhaar collected', M(r.collected), '', 'green')}
        ${stat('Purchases', M(r.purchasesTotal), '', 'blue')}
        ${stat('Cash in − cash out', M(r.netCash), 'In ' + M(r.cashIn) + ' · Out ' + M(r.cashOut), r.netCash >= 0 ? 'green' : 'red')}
      </div>
      <div class="two-col"><div class="panel"><div class="panel-head"><h3>Best-selling products</h3></div>
        ${topRows ? `<table><thead><tr><th>Product</th><th class="num">Qty</th><th class="num">Sales</th><th class="num">Profit</th></tr></thead><tbody>${topRows}</tbody></table>` : '<div class="empty">No sales.</div>'}</div>
      <div class="panel"><div class="panel-head"><h3>Expenses by category</h3></div>
        ${catRows ? `<table><tbody>${catRows}</tbody><tfoot><tr><td>Total</td><td class="num">${M(r.expenseTotal)}</td></tr></tfoot></table>` : '<div class="empty">No expenses.</div>'}</div></div>`;
  }

  // ======================================================================
  // OWNER'S SECTION
  // ======================================================================
  function viewOwner() {
    const d = D();
    if (d.settings.pinHash && !S.ownerUnlocked) {
      return `<div class="lock card"><div class="big">🔒</div><h2>Owner's Section</h2><p class="hint">Investments and personal expenses. Enter your PIN to open.</p>
        <form id="pinForm"><input type="password" id="pin" placeholder="PIN" inputmode="numeric" style="text-align:center;font-size:18px;margin-bottom:10px"><button class="primary" style="width:100%">Open</button></form>
        <p class="err" id="pinErr"></p></div>`;
    }
    const tab = S.params.tab || 'overview';
    const tabs = `<div class="tabs">${[['overview', 'Overview'], ['investments', 'Investments'], ['personal', 'Personal expenses']].map(([k, l]) => `<button class="${tab === k ? 'active' : ''}" data-act="ownerTab" data-tab="${k}">${l}</button>`).join('')}
      <span style="margin-left:auto"></span>${d.settings.pinHash ? '<button data-act="lockOwner">🔒 Lock</button>' : '<span class="hint" style="align-self:center">Tip: set a PIN in Data & Settings to lock this section.</span>'}</div>`;
    const inv = C.investmentSummary(d);
    if (tab === 'investments') {
      const rows = inv.rows.map(x => `<tr class="click" data-act="openInvestment" data-id="${x.inv.id}"><td><b>${esc(x.inv.name)}</b><div class="hint">${esc(x.inv.type)}${x.inv.ownershipPct ? ' · ' + x.inv.ownershipPct + '% share' : ''}</div></td>
        <td>${fmtDate(x.inv.startDate)}</td><td class="num">${M(x.invested)}</td><td class="num">${M(x.returns)}</td><td class="num">${M(x.withdrawn)}</td>
        <td class="num ${x.net >= 0 ? 'ok' : 'pos'}">${M(x.net)}</td><td>${fmtDate(x.lastDate)}</td></tr>`).join('');
      return tabs + `<div class="panel"><div class="panel-head"><h3>My investments</h3><div class="toolbar"><button data-act="newInvTxn">+ Add entry</button><button class="primary" data-act="newInvestment">+ New investment</button></div></div>
        ${rows ? `<table><thead><tr><th>Investment</th><th>Started</th><th class="num">Money put in</th><th class="num">Returns / profit</th><th class="num">Taken out</th><th class="num">Net (back − in)</th><th>Last entry</th></tr></thead><tbody>${rows}</tbody>
        <tfoot><tr><td colspan="2">Total</td><td class="num">${M(inv.invested)}</td><td class="num">${M(inv.returns)}</td><td class="num">${M(inv.withdrawn)}</td><td class="num">${M(inv.net)}</td><td></td></tr></tfoot></table>` : '<div class="empty">Add each business, property or partnership you have money in.</div>'}</div>
        <p class="hint">“Returns” = profit, rent or dividends received. “Taken out” = capital you withdrew. Net shows how much has come back compared with what you put in.</p>`;
    }
    if (tab === 'personal') {
      const p = S.params;
      const list = byDateDesc(C.live(d.personalExpenses).filter(e => C.inRange(e, p.from || C.monthStart(), p.to || C.today())));
      const ps = C.personalSummary(d, p.from || C.monthStart(), p.to || C.today());
      const rows = list.map(e => `<tr><td>${fmtDate(e.date)}</td><td>${esc(e.category)}</td><td>${esc(e.notes || '')}</td><td class="num">${M(e.amount)}</td>
        <td class="num"><button class="small" data-act="editPersonal" data-id="${e.id}">Edit</button> <button class="small danger" data-act="delPersonal" data-id="${e.id}">Delete</button></td></tr>`).join('');
      const cat = Object.entries(ps.byCategory).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${M(v)}</td></tr>`).join('');
      return tabs + `<div class="two-col" style="grid-template-columns:2fr 1fr"><div class="panel"><div class="panel-head"><div class="toolbar">${rangeBar('o')}</div><button class="primary" data-act="newPersonal">+ Add expense</button></div>
        ${rows ? `<table><thead><tr><th>Date</th><th>Category</th><th>Notes</th><th class="num">Amount</th><th></th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td colspan="3">Total</td><td class="num">${M(ps.total)}</td><td></td></tr></tfoot></table>` : '<div class="empty">No personal expenses in this period.</div>'}</div>
        <div class="panel"><div class="panel-head"><h3>By category</h3></div>${cat ? `<table><tbody>${cat}</tbody></table>` : '<div class="empty">-</div>'}</div></div>`;
    }
    const m = C.report(d, 'all', C.monthStart(), C.today());
    const ps = C.personalSummary(d, C.monthStart(), C.today());
    return tabs + `<div class="cards">
        ${stat('Total money invested', M(inv.invested), inv.rows.length + ' investment(s)', 'blue')}
        ${stat('Total returns received', M(inv.returns), 'Withdrawn ' + M(inv.withdrawn), 'green')}
        ${stat('Net position', M(inv.net), 'Money back − money in', inv.net >= 0 ? 'green' : 'amber')}
      </div><div class="cards">
        ${stat('Shop net profit this month', M(m.netProfit), d.shops.length > 1 ? 'All shops on this laptop' : '', m.netProfit >= 0 ? 'green' : 'red')}
        ${stat('Personal expenses this month', M(ps.total), ps.count + ' entr' + (ps.count === 1 ? 'y' : 'ies'), 'amber')}
        ${stat('Shop profit − personal spend', M(m.netProfit - ps.total), 'This month', (m.netProfit - ps.total) >= 0 ? 'green' : 'red')}
      </div>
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
        <div class="grid3"><div class="field"><label>Type</label><select name="type">${opts(C.INVESTMENT_TYPES, inv.type)}</select></div>
        <div class="field"><label>Start date</label><input type="date" name="startDate" value="${inv.startDate || C.today()}"></div>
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
      body: `<div class="field"><label>Investment</label><select name="investmentId">${opts(list.map(i => ({ value: i.id, label: i.name })), invId || '')}</select></div>
        <div class="grid3"><div class="field"><label>Type of entry</label><select name="kind">${opts([{ value: 'invest', label: 'Put more money in' }, { value: 'return', label: 'Profit / return received' }, { value: 'withdraw', label: 'Took capital out' }])}</select></div>
        <div class="field"><label>Amount (Rs)</label><input type="number" step="any" min="0" name="amount" required></div>
        <div class="field"><label>Date</label><input type="date" name="date" value="${C.today()}"></div></div>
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
      extraFoot: '<button type="button" class="danger" id="delInv">Delete investment</button><button type="button" id="editInv">Edit</button><button type="button" class="primary" id="addTx">+ Add entry</button>',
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
    const counts = `${C.live(d.products).length} products · ${C.live(d.customers).length} farmers · ${C.live(d.sales).length} sales · ${C.live(d.purchases).length} purchases`;
    const shops = d.shops.map(x => `<tr><td>${esc(x.name)}</td><td>${x.id === s.shopId ? '<span class="badge green">This laptop</span>' : '<span class="badge grey">Imported</span>'}</td>
      <td class="num">${C.live(d.sales).filter(r => r.shopId === x.id).length}</td></tr>`).join('');
    return `<div class="two-col">
      <div class="panel"><div class="panel-head"><h3>Shop details</h3></div><div class="panel-body"><form id="setForm">
        <div class="field"><label>Shop name (shown on receipts)</label><input name="shopName" value="${esc(s.shopName)}" required></div>
        <div class="field"><label>Owner name</label><input name="ownerName" value="${esc(s.ownerName)}"></div>
        <div class="field"><label>Warn me about expiry this many days before</label><input type="number" min="1" name="expiryWarnDays" value="${esc(s.expiryWarnDays)}"></div>
        <button class="primary">Save details</button></form></div></div>
      <div class="panel"><div class="panel-head"><h3>Owner's PIN</h3></div><div class="panel-body">
        <p class="hint">Locks the Owner's Section (investments and personal expenses). ${s.pinHash ? 'A PIN is set.' : 'No PIN set yet.'}</p>
        <button data-act="setPin">${s.pinHash ? 'Change PIN' : 'Set PIN'}</button> ${s.pinHash ? '<button class="danger" data-act="removePin">Remove PIN</button>' : ''}
        <p class="hint" style="margin-top:12px">The PIN keeps casual users out. It does not encrypt the data file.</p></div></div></div>

      <div class="panel"><div class="panel-head"><h3>🔁 Move or combine data between laptops</h3></div><div class="panel-body">
        <div class="two-col"><div>
          <h4 style="margin-top:0">1. Export from this laptop</h4>
          <p class="hint">Saves one data file. Send it by USB, email or WhatsApp to the other laptop.</p>
          <label class="inline" style="font-weight:400"><input type="checkbox" id="incPriv" style="width:auto"> Include Owner's Section (investments, personal expenses)</label>
          <button class="primary" data-act="exportData" style="margin-top:10px">Export data file</button></div>
        <div>
          <h4 style="margin-top:0">2. Import on the other laptop</h4>
          <label class="inline" style="font-weight:400;margin-bottom:6px"><input type="radio" name="imode" value="merge" checked style="width:auto"> <span><b>Add to this laptop</b> — keeps this laptop's data and adds the other shop's records. Use this to see all shops together.</span></label>
          <label class="inline" style="font-weight:400"><input type="radio" name="imode" value="replace" style="width:auto"> <span><b>Replace this laptop's data</b> — makes this laptop an exact copy. Use this when moving to a new laptop.</span></label>
          <button data-act="importData" style="margin-top:10px">Choose data file…</button></div></div>
        ${d.shops.length > 1 ? `<h4>Shops on this laptop</h4><table><thead><tr><th>Shop</th><th></th><th class="num">Sales</th></tr></thead><tbody>${shops}</tbody></table>` : ''}
      </div></div>

      <div class="two-col">
      <div class="panel"><div class="panel-head"><h3>💾 Backups</h3></div><div class="panel-body">
        <p class="hint">The app saves automatically after every change and keeps a daily backup copy for the last 30 days.</p>
        <p class="hint">Also export a data file to a USB drive or Google Drive once a week, so your records are safe if this laptop is lost or broken.</p>
        <div class="toolbar"><button data-act="openBackups">Open backups folder</button></div>
        <p class="hint" style="margin-top:10px">Data file: <code>${esc(S.info.dataPath || '')}</code></p></div></div>
      <div class="panel"><div class="panel-head"><h3>📤 Export to Excel</h3></div><div class="panel-body"><div class="toolbar">
        <button data-act="exportStock">Stock</button><button data-act="exportUdhaar">Farmers' udhaar</button><button data-act="exportSales">Sales (this month)</button><button data-act="exportExpenses">Expenses (all)</button></div>
        <p class="hint" style="margin-top:10px">Files are saved as .csv, which opens in Excel.</p></div></div></div>

      <div class="panel"><div class="panel-head"><h3>About</h3></div><div class="panel-body"><p class="hint">${counts}</p>
        <p class="hint">Zarai Shop Manager ${esc(S.info.version || '')} · ${esc(S.info.platform || '')}</p>
        ${C.live(d.sales).length === 0 && C.live(d.products).length === 0 ? '<button data-act="loadDemo">Load demo data to try the app</button>' : ''}
        <button class="danger" data-act="resetAll">Delete all data on this laptop…</button></div></div>`;
  }
  function afterSettings(v) {
    v.querySelector('#setForm').onsubmit = e => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      const s = D().settings;
      s.shopName = fd.shopName.trim() || s.shopName; s.ownerName = fd.ownerName; s.expiryWarnDays = Math.max(1, parseInt(fd.expiryWarnDays, 10) || 60);
      const me = D().shops.find(x => x.id === s.shopId); if (me) me.name = s.shopName;
      commit('Details saved');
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
  async function doExport() {
    const inc = document.getElementById('incPriv') && document.getElementById('incPriv').checked;
    const out = C.exportData(D(), inc);
    const safe = D().settings.shopName.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'shop';
    const r = await api.exportFile(JSON.stringify(out, null, 1), `${safe}-data-${C.today()}.zarai.json`);
    if (r && r.ok) toast('Data exported' + (inc ? ' (with Owner\'s Section)' : ''));
  }
  async function doImport() {
    const mode = (document.querySelector('input[name=imode]:checked') || {}).value || 'merge';
    const r = await api.importFile();
    if (!r || !r.ok) return;
    let obj;
    try { obj = JSON.parse(r.text); } catch (e) { return toast('This file could not be read.', true); }
    const bad = C.validateImport(obj);
    if (bad) return toast(bad, true);
    const info = obj.exportInfo;
    const desc = `<p>File from <b>${esc(info.fromShopName)}</b>, exported ${fmtDate(info.exportedAt.slice(0, 10))}${info.includesPrivate ? ', including the Owner\'s Section' : ''}.</p>`;
    if (mode === 'replace') {
      confirmBox('Replace all data on this laptop?', desc + '<p><b>Everything on this laptop will be replaced</b> by this file. A backup of the current data is kept in the backups folder.</p>', 'Replace data', async () => {
        await api.backupNow('before-replace');
        S.data = C.replaceData(D(), obj); S.shop = own(); commit('Data replaced from file');
      });
    } else {
      confirmBox('Add data from another laptop?', desc + '<p>Records will be added to this laptop. Records that already exist are updated if the file has a newer version. Nothing is deleted.</p>', 'Add data', async () => {
        await api.backupNow('before-import');
        const res = C.mergeData(D(), obj); S.data = res.data;
        commit(`Imported: ${res.counts.added} new, ${res.counts.updated} updated`);
      });
    }
  }
  async function exportCsv(kind) {
    const d = D();
    let rows, cols, name;
    if (kind === 'stock') {
      rows = C.stockSummary(d, S.shop); name = 'stock';
      cols = [{ label: 'Product', get: r => r.product.name }, { label: 'Category', get: r => r.product.category }, { label: 'Unit', get: r => r.product.unit },
        { label: 'In stock', get: r => r.qty }, { label: 'Sellable', get: r => r.sellable }, { label: 'Sale price', get: r => r.product.salePrice },
        { label: 'Value at cost', get: r => r.value }, { label: 'Next expiry', get: r => r.nextExpiry }];
    } else if (kind === 'udhaar') {
      rows = sortedLive(d.customers, 'name').map(c => ({ c, bal: C.customerBalance(d, c.id, S.shop), last: C.customerLastPayment(d, c.id) })); name = 'farmers-udhaar';
      cols = [{ label: 'Farmer', get: r => r.c.name }, { label: 'Village', get: r => r.c.village }, { label: 'Phone', get: r => r.c.phone }, { label: 'Last payment', get: r => r.last }, { label: 'Balance', get: r => r.bal }];
    } else if (kind === 'sales') {
      const from = S.params.from || C.monthStart(), to = S.params.to || C.today();
      rows = []; name = `sales-${from}-to-${to}`;
      C.live(d.sales).filter(s => C.inShop(s, S.shop) && C.inRange(s, from, to)).forEach(s => (s.items || []).forEach(it => rows.push({ s, it })));
      cols = [{ label: 'Date', get: r => r.s.date }, { label: 'Bill', get: r => r.s.invoiceNo }, { label: 'Shop', get: r => C.shopName(d, r.s.shopId) }, { label: 'Farmer', get: r => custName(r.s.customerId) },
        { label: 'Product', get: r => prodName(r.it.productId) }, { label: 'Qty', get: r => r.it.qty }, { label: 'Rate', get: r => r.it.unitPrice },
        { label: 'Amount', get: r => C.round2(r.it.qty * r.it.unitPrice) }, { label: 'Cost', get: r => C.round2(r.it.qty * r.it.unitCost) }];
    } else {
      rows = byDateDesc(C.live(d.expenses).filter(e => C.inShop(e, S.shop))); name = 'shop-expenses';
      cols = [{ label: 'Date', get: 'date' }, { label: 'Shop', get: r => C.shopName(d, r.shopId) }, { label: 'Category', get: 'category' }, { label: 'Amount', get: 'amount' }, { label: 'Notes', get: 'notes' }];
    }
    const r = await api.saveCsv(`${name}-${C.today()}.csv`, C.toCSV(rows, cols));
    if (r && r.ok) toast('Saved ' + (r.path || 'file'));
  }

  // ---------- first run ----------
  function firstRun() {
    openModal({
      title: 'Welcome to Zarai Shop Manager 🌱', submit: 'Start',
      body: `<p>Let's set up this laptop. You can change these later in Data & Settings.</p>
        <div class="field"><label>Shop name</label><input name="shopName" placeholder="e.g. Target Zarai Markaz — Chak 12" required></div>
        <div class="field"><label>Owner name</label><input name="ownerName"></div>
        <div class="field"><label>How do you want to start?</label>
          <label class="inline" style="font-weight:400"><input type="radio" name="start" value="empty" checked style="width:auto"> Start with an empty shop</label>
          <label class="inline" style="font-weight:400"><input type="radio" name="start" value="demo" style="width:auto"> Load demo data to explore first (you can delete it later)</label>
          <label class="inline" style="font-weight:400"><input type="radio" name="start" value="import" style="width:auto"> I have a data file from another laptop</label></div>`,
      cancel: 'Later',
      onSubmit(fd) {
        const s = D().settings;
        s.shopName = fd.shopName.trim() || 'My Shop'; s.ownerName = fd.ownerName; s.setupDone = true;
        D().shops.find(x => x.id === s.shopId).name = s.shopName;
        if (fd.start === 'demo') Demo.build(D());
        commit('Welcome!');
        if (fd.start === 'import') setTimeout(() => nav('settings'), 50);
      }
    });
  }

  // ---------- actions (event delegation) ----------
  const ACT = {
    go: el => nav(el.dataset.view),
    newSale: () => newSale(), newSaleFor: el => newSale(el.dataset.id), viewSale: el => viewSale(el.dataset.id),
    voidSale: el => { const s = C.byId(D().sales, el.dataset.id); confirmBox('Cancel sale', `Cancel sale <b>${esc(s.invoiceNo)}</b> of ${M(s.total)}? The stock goes back and the farmer's udhaar is reversed.`, 'Cancel sale', () => { s.deleted = true; C.stamp(s); commit('Sale cancelled'); }); },
    newPurchase: () => newPurchase(), viewPurchase: el => viewPurchase(el.dataset.id),
    voidPurchase: el => {
      const p = C.byId(D().purchases, el.dataset.id);
      const used = C.batches(D(), 'all').some(b => b.purchaseId === p.id && (b.sold > 0 || b.adjusted !== 0));
      if (used) return toast('Some of this stock has already been sold or written off, so this purchase cannot be cancelled.', true);
      confirmBox('Cancel purchase', `Cancel purchase of ${M(p.total)} from ${esc(supName(p.supplierId))}? Its stock will be removed.`, 'Cancel purchase', () => { p.deleted = true; C.stamp(p); commit('Purchase cancelled'); });
    },
    newProduct: () => productForm(), openProduct: el => openProduct(el.dataset.id), writeOff: el => writeOff(el.dataset.id),
    newCustomer: () => partyForm('customers'), editCustomer: el => partyForm('customers', C.byId(D().customers, el.dataset.id)),
    openCustomer: el => nav('customer', { id: el.dataset.id }),
    newSupplier: () => partyForm('suppliers'), editSupplier: el => partyForm('suppliers', C.byId(D().suppliers, el.dataset.id)),
    openSupplier: el => nav('supplier', { id: el.dataset.id }),
    receivePayment: el => paymentForm('customer', el.dataset.id), payPayment: el => paymentForm('supplier', el.dataset.id),
    delPayment: el => { const r = C.byId(D()[el.dataset.coll], el.dataset.id); confirmBox('Delete payment', `Delete this payment of ${M(r.amount)}?`, 'Delete', () => { r.deleted = true; C.stamp(r); commit('Payment deleted'); }); },
    newExpense: () => expenseForm(), editExpense: el => expenseForm(C.byId(D().expenses, el.dataset.id)),
    delExpense: el => { const r = C.byId(D().expenses, el.dataset.id); confirmBox('Delete expense', `Delete ${esc(r.category)} expense of ${M(r.amount)}?`, 'Delete', () => { r.deleted = true; C.stamp(r); commit('Expense deleted'); }); },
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
    exportData: () => doExport(), importData: () => doImport(),
    openBackups: async () => { const r = await api.openBackups(); if (!r || !r.ok) toast('Backups folder is only available in the desktop app.', true); },
    exportStock: () => exportCsv('stock'), exportUdhaar: () => exportCsv('udhaar'), exportSales: () => exportCsv('sales'), exportExpenses: () => exportCsv('expenses'),
    loadDemo: () => { Demo.build(D()); commit('Demo data loaded'); },
    resetAll: () => openModal({ title: 'Delete all data on this laptop', submit: 'Delete everything',
      body: '<p>This removes every record on this laptop. Export a data file first if you might need it. A backup copy is still kept in the backups folder.</p><div class="field"><label>Type DELETE to confirm</label><input name="c" required></div>',
      async onSubmit(fd) { if (fd.c !== 'DELETE') return 'Type DELETE in capital letters.'; await api.backupNow('before-delete-all'); const name = D().settings.shopName; S.data = C.emptyData(name); S.data.settings.setupDone = true; S.shop = own(); S.ownerUnlocked = false; commit('All data deleted'); } })
  };

  document.addEventListener('click', e => {
    const n = e.target.closest('#nav a');
    if (n) { nav(n.dataset.view); return; }
    const el = e.target.closest('[data-act]');
    if (el && ACT[el.dataset.act]) { e.preventDefault(); ACT[el.dataset.act](el); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.getElementById('modal').classList.contains('hidden')) closeModal(); });

  const VIEWS = {
    dashboard: viewDashboard, sales: viewSales, purchases: viewPurchases, stock: viewStock, customers: viewCustomers,
    customer: () => ledgerView('customer'), suppliers: viewSuppliers, supplier: () => ledgerView('supplier'),
    expenses: viewExpenses, reports: viewReports, owner: viewOwner, settings: viewSettings
  };
  const AFTER = {
    sales: afterSales, purchases: v => bindRange(v, 'p'), stock: afterStock, customers: afterCustomers,
    expenses: v => bindRange(v, 'e'), reports: v => bindRange(v, 'r'), owner: afterOwner, settings: afterSettings
  };

  // ---------- start ----------
  async function start() {
    S.info = (await api.info()) || {};
    let raw = null;
    try { raw = await api.load(); } catch (e) { raw = null; }
    let data = null;
    if (raw) { try { data = JSON.parse(raw); } catch (e) { toast('Data file could not be read. A new one was started; check the backups folder.', true); } }
    S.data = C.migrate(data || C.emptyData());
    S.shop = own();
    render();
    if (!S.data.settings.setupDone) firstRun();
    if (!data) save();
  }
  window.ZaraiApp = { state: S, nav, render }; // for testing
  start();
})();
