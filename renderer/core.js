/* Zarai Shop Manager - data core.
 * Pure JavaScript, no dependencies. Works in the app and in Node (for tests).
 * All money values are in PKR. All dates are 'YYYY-MM-DD' strings.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SCHEMA_VERSION = 1;

  // Collections tied to one shop (each record has shopId)
  const SHOP_COLLECTIONS = ['purchases', 'sales', 'customerPayments', 'supplierPayments', 'expenses', 'adjustments', 'cardCashouts'];
  // Shared master lists (no shopId)
  const MASTER_COLLECTIONS = ['products', 'customers', 'suppliers'];
  // Owner's private section
  const PRIVATE_COLLECTIONS = ['investments', 'investmentTxns', 'personalExpenses'];
  const ALL_COLLECTIONS = [...MASTER_COLLECTIONS, ...SHOP_COLLECTIONS, ...PRIVATE_COLLECTIONS];

  const PRODUCT_CATEGORIES = ['Insecticide', 'Herbicide', 'Fungicide', 'Micronutrient', 'Fertilizer', 'Bio-stimulant / PGR', 'Seed', 'Household', 'Sprayer / Equipment', 'Other'];
  // Full display name: adds the pack size when the name does not already say it
  function productLabel(p) {
    if (!p) return '(deleted product)';
    const pk = (p.packSize || '').trim();
    return pk && !p.name.toLowerCase().replace(/\s/g, '').includes(pk.toLowerCase().replace(/\s/g, '')) ? p.name + ' - ' + pk : p.name;
  }
  const UNITS = ['Bottle', 'Pack', 'Bag', 'Kg', 'Litre', 'Piece', 'Box'];
  const EXPENSE_CATEGORIES = ['Rent', 'Salaries', 'Electricity', 'Transport', 'Repairs', 'Mobile & Internet', 'Tea & Food', 'Other'];
  const PERSONAL_CATEGORIES = ['Household', 'Education', 'Medical', 'Travel', 'Family', 'Charity', 'Other'];
  const INVESTMENT_TYPES = ['Business', 'Property', 'Land / Agriculture', 'Partnership', 'Savings', 'Other'];
  const PAY_METHODS = ['Cash', 'Kisan Card', 'Bank', 'JazzCash', 'EasyPaisa', 'Cheque'];
  const CLIENT_TYPES = ['Farmer', 'Dealer', 'Company', 'Other'];
  // Automatic, read-only serial numbers (per shop)
  const NUMBERING = {
    sales: { field: 'invoiceNo', prefix: 'S-' }, purchases: { field: 'no', prefix: 'P-' },
    customerPayments: { field: 'no', prefix: 'R-' }, supplierPayments: { field: 'no', prefix: 'SP-' }, expenses: { field: 'no', prefix: 'E-' },
    cardCashouts: { field: 'no', prefix: 'KC-' }, adjustments: { field: 'no', prefix: 'W-' }
  };

  // ---------- small helpers ----------
  function uid() {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function today(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function addDays(dateStr, days) {
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + days);
    return today(d);
  }
  function monthStart(dateStr) { return (dateStr || today()).slice(0, 8) + '01'; }
  function num(v) { const n = parseFloat(v); return isFinite(n) ? n : 0; }
  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }
  function sum(arr, fn) { return round2(arr.reduce((s, x) => s + num(fn ? fn(x) : x), 0)); }
  function money(n) {
    n = round2(num(n));
    const neg = n < 0;
    const s = Math.abs(n).toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return (neg ? '-' : '') + 'Rs ' + s;
  }
  function qtyFmt(n) { return round2(num(n)).toLocaleString('en-PK', { maximumFractionDigits: 2 }); }
  function live(arr) { return (arr || []).filter(r => !r.deleted); }
  function inShop(r, shop) { return shop === 'all' || !shop || r.shopId === shop; }
  function inRange(r, from, to) { return (!from || r.date >= from) && (!to || r.date <= to); }
  function byId(arr, id) { return (arr || []).find(r => r.id === id); }
  function stamp(rec) { rec.updatedAt = new Date().toISOString(); return rec; }

  // ---------- data file ----------
  function emptyData(shopName) {
    const shopId = 'shop-' + uid();
    const d = {
      schema: SCHEMA_VERSION,
      settings: {
        shopId, shopName: shopName || 'My Shop', ownerName: '', pinHash: '',
        expiryWarnDays: 60, udhaarLimit: 50000, backupHour: 18, cardCommissionPct: 2, lastBackupAt: '', dismissed: {},
        createdAt: new Date().toISOString(), setupDone: false
      },
      shops: [{ id: shopId, name: shopName || 'My Shop' }]
    };
    ALL_COLLECTIONS.forEach(c => { d[c] = []; });
    return d;
  }

  function migrate(d) {
    if (!d || typeof d !== 'object') return emptyData();
    ALL_COLLECTIONS.forEach(c => { if (!Array.isArray(d[c])) d[c] = []; });
    if (!d.settings) d.settings = emptyData().settings;
    if (!Array.isArray(d.shops)) d.shops = [];
    if (!d.shops.find(s => s.id === d.settings.shopId)) d.shops.push({ id: d.settings.shopId, name: d.settings.shopName });
    if (!d.settings.expiryWarnDays) d.settings.expiryWarnDays = 60;
    d.customers.forEach(c => { if (!c.type) c.type = 'Farmer'; });
    if (d.settings.udhaarLimit === undefined) d.settings.udhaarLimit = 50000;
    if (d.settings.backupHour === undefined) d.settings.backupHour = 18;
    if (!d.settings.dismissed) d.settings.dismissed = {};
    if (d.settings.lastBackupAt === undefined) d.settings.lastBackupAt = '';
    assignNumbers(d);
    d.schema = SCHEMA_VERSION;
    return d;
  }

  function numOf(v) { const n = parseInt(String(v || '').replace(/\D/g, ''), 10); return isFinite(n) ? n : 0; }
  function nextNo(d, coll, shopId) {
    const cfg = NUMBERING[coll];
    let max = 1000;
    (d[coll] || []).forEach(r => { if (r.shopId === shopId && String(r[cfg.field] || '').startsWith(cfg.prefix)) max = Math.max(max, numOf(r[cfg.field])); });
    return cfg.prefix + (max + 1);
  }
  // Give every record that has no serial number one, in date order.
  function assignNumbers(d) {
    Object.keys(NUMBERING).forEach(coll => {
      const cfg = NUMBERING[coll];
      (d[coll] || []).filter(r => !String(r[cfg.field] || '').startsWith(cfg.prefix))
        .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.updatedAt || '').localeCompare(b.updatedAt || ''))
        .forEach(r => { r[cfg.field] = nextNo(d, coll, r.shopId); });
    });
    return d;
  }

  function shopName(d, id) {
    const s = (d.shops || []).find(x => x.id === id);
    return s ? s.name : 'Unknown shop';
  }

  // ---------- stock (batches) ----------
  // Every purchase line is a batch. Stock left = bought - sold + adjustments.
  function batches(d, shop) {
    const list = [];
    live(d.purchases).forEach(p => {
      if (!inShop(p, shop)) return;
      (p.items || []).forEach(it => {
        list.push({
          id: it.id, purchaseId: p.id, shopId: p.shopId, date: p.date,
          productId: it.productId, batchNo: it.batchNo || '', expiry: it.expiry || '',
          qtyIn: num(it.qty), unitCost: num(it.unitCost), sold: 0, adjusted: 0, qty: 0
        });
      });
    });
    const map = {};
    list.forEach(b => { map[b.id] = b; });
    live(d.sales).forEach(s => {
      (s.items || []).forEach(it => { if (map[it.batchId]) map[it.batchId].sold += num(it.qty); });
    });
    live(d.adjustments).forEach(a => { if (map[a.batchId]) map[a.batchId].adjusted += num(a.qty); });
    list.forEach(b => { b.qty = round2(b.qtyIn - b.sold + b.adjusted); });
    return list;
  }

  function batchStatus(b, warnDays, asOf) {
    asOf = asOf || today();
    if (!b.expiry) return 'ok';
    if (b.expiry < asOf) return 'expired';
    if (b.expiry <= addDays(asOf, warnDays || 60)) return 'expiring';
    return 'ok';
  }

  function stockSummary(d, shop, asOf) {
    const warn = d.settings.expiryWarnDays || 60;
    const bs = batches(d, shop);
    return live(d.products).map(p => {
      const mine = bs.filter(b => b.productId === p.id && b.qty > 0);
      const qty = sum(mine, b => b.qty);
      const sellable = sum(mine.filter(b => batchStatus(b, warn, asOf) !== 'expired'), b => b.qty);
      const value = sum(mine, b => b.qty * b.unitCost);
      const nextExpiry = mine.filter(b => b.expiry).map(b => b.expiry).sort()[0] || '';
      return {
        product: p, qty, sellable, value, nextExpiry, batches: mine,
        low: num(p.reorderLevel) > 0 && sellable <= num(p.reorderLevel),
        expiring: mine.some(b => batchStatus(b, warn, asOf) === 'expiring'),
        expired: mine.some(b => batchStatus(b, warn, asOf) === 'expired')
      };
    });
  }

  // First-expiry-first-out allocation of a sale line across batches of one shop.
  function allocate(d, shopId, productId, qty, asOf, pendingItems) {
    qty = num(qty);
    if (qty <= 0) return { ok: false, error: 'Quantity must be more than 0.' };
    asOf = asOf || today();
    const used = {};
    (pendingItems || []).forEach(it => { used[it.batchId] = (used[it.batchId] || 0) + num(it.qty); });
    const avail = batches(d, shopId)
      .filter(b => b.productId === productId && (!b.expiry || b.expiry >= asOf))
      .map(b => Object.assign({}, b, { qty: round2(b.qty - (used[b.id] || 0)) }))
      .filter(b => b.qty > 0)
      .sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999') || a.date.localeCompare(b.date));
    const total = sum(avail, b => b.qty);
    if (total + 1e-9 < qty) return { ok: false, error: 'Not enough stock. Available: ' + qtyFmt(total) + '.', available: total };
    const parts = [];
    let left = qty;
    for (const b of avail) {
      if (left <= 1e-9) break;
      const take = Math.min(left, b.qty);
      parts.push({ batchId: b.id, qty: round2(take), unitCost: b.unitCost, expiry: b.expiry, batchNo: b.batchNo });
      left = round2(left - take);
    }
    return { ok: true, parts };
  }

  // ---------- money owed ----------
  function customerLedger(d, customerId, shop) {
    const c = byId(d.customers, customerId);
    const rows = [];
    if (c && num(c.openingBalance)) rows.push({ date: '', type: 'Opening balance', debit: num(c.openingBalance), credit: 0 });
    live(d.sales).filter(s => s.customerId === customerId && inShop(s, shop)).forEach(s => {
      rows.push({ date: s.date, type: 'Sale ' + (s.invoiceNo || ''), debit: num(s.total), credit: num(s.paid), ref: s.id, shopId: s.shopId });
    });
    live(d.customerPayments).filter(p => p.customerId === customerId && inShop(p, shop)).forEach(p => {
      rows.push({ date: p.date, type: 'Payment received (' + (p.method || 'Cash') + ')', debit: 0, credit: num(p.amount), ref: p.id, notes: p.notes, shopId: p.shopId });
    });
    rows.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    let bal = 0;
    rows.forEach(r => { bal = round2(bal + r.debit - r.credit); r.balance = bal; });
    return rows;
  }
  function customerBalance(d, id, shop) {
    const rows = customerLedger(d, id, shop);
    return rows.length ? rows[rows.length - 1].balance : 0;
  }
  function customerLastPayment(d, id) {
    const dates = live(d.customerPayments).filter(p => p.customerId === id).map(p => p.date).sort();
    return dates[dates.length - 1] || '';
  }

  function supplierLedger(d, supplierId, shop) {
    const s = byId(d.suppliers, supplierId);
    const rows = [];
    if (s && num(s.openingBalance)) rows.push({ date: '', type: 'Opening balance', credit: num(s.openingBalance), debit: 0 });
    live(d.purchases).filter(p => p.supplierId === supplierId && inShop(p, shop)).forEach(p => {
      rows.push({ date: p.date, type: 'Purchase ' + (p.invoiceNo || ''), credit: num(p.total), debit: num(p.paid), ref: p.id, shopId: p.shopId });
    });
    live(d.supplierPayments).filter(p => p.supplierId === supplierId && inShop(p, shop)).forEach(p => {
      rows.push({ date: p.date, type: 'Payment made (' + (p.method || 'Cash') + ')', credit: 0, debit: num(p.amount), ref: p.id, notes: p.notes, shopId: p.shopId });
    });
    rows.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    let bal = 0;
    rows.forEach(r => { bal = round2(bal + r.credit - r.debit); r.balance = bal; });
    return rows;
  }
  function supplierBalance(d, id, shop) {
    const rows = supplierLedger(d, id, shop);
    return rows.length ? rows[rows.length - 1].balance : 0;
  }

  // ---------- reports ----------
  function saleCost(s) { return sum(s.items || [], it => num(it.qty) * num(it.unitCost)); }

  function report(d, shop, from, to) {
    const sales = live(d.sales).filter(s => inShop(s, shop) && inRange(s, from, to));
    const expenses = live(d.expenses).filter(e => inShop(e, shop) && inRange(e, from, to));
    const purchases = live(d.purchases).filter(p => inShop(p, shop) && inRange(p, from, to) && p.kind !== 'opening');
    const custPay = live(d.customerPayments).filter(p => inShop(p, shop) && inRange(p, from, to));
    const supPay = live(d.supplierPayments).filter(p => inShop(p, shop) && inRange(p, from, to));
    const adjustments = live(d.adjustments).filter(a => inShop(a, shop) && inRange(a, from, to));
    // Kisan Card cash-out service: client swipes the card, shop gives cash minus a commission
    const cashouts = live(d.cardCashouts || []).filter(c => inShop(c, shop) && inRange(c, from, to));
    const commission = sum(cashouts, c => c.commission);
    const bmap = {};
    batches(d, 'all').forEach(b => { bmap[b.id] = b; });

    const revenue = sum(sales, s => s.total);
    const cogs = sum(sales, saleCost);
    const wo = adjustments.filter(a => num(a.qty) < 0);
    const writeOffs = sum(wo, a => writeOffValue(a, bmap));        // stock value removed (at cost)
    const stockLoss = sum(wo, a => writeOffLoss(a, bmap));         // money actually lost
    const expenseTotal = sum(expenses, e => e.amount);
    const byCat = {};
    expenses.forEach(e => { byCat[e.category || 'Other'] = round2((byCat[e.category || 'Other'] || 0) + num(e.amount)); });
    const byProduct = {};
    sales.forEach(s => (s.items || []).forEach(it => {
      const k = it.productId;
      if (!byProduct[k]) byProduct[k] = { productId: k, qty: 0, revenue: 0, cost: 0 };
      byProduct[k].qty = round2(byProduct[k].qty + num(it.qty));
      byProduct[k].revenue = round2(byProduct[k].revenue + num(it.qty) * num(it.unitPrice));
      byProduct[k].cost = round2(byProduct[k].cost + num(it.qty) * num(it.unitCost));
    }));
    const cashIn = round2(sum(sales, s => s.paid) + sum(custPay, p => p.amount));
    // Money received, split by how it was paid (sales paid at the counter + udhaar payments)
    const byMethod = {};
    sales.forEach(s => { if (num(s.paid) > 0) { const m = s.payMethod || 'Cash'; byMethod[m] = round2((byMethod[m] || 0) + num(s.paid)); } });
    custPay.forEach(p => { const m = p.method || 'Cash'; byMethod[m] = round2((byMethod[m] || 0) + num(p.amount)); });
    if (cashouts.length) byMethod['Kisan Card cash-out (swiped)'] = sum(cashouts, c => c.amount);
    const cashGiven = sum(cashouts, c => num(c.amount) - num(c.commission));
    const cashOut = round2(sum(purchases, p => p.paid) + sum(supPay, p => p.amount) + expenseTotal + cashGiven);
    return {
      salesCount: sales.length, revenue, cogs, grossProfit: round2(revenue - cogs), writeOffs, stockLoss, stockRecovered: round2(writeOffs - stockLoss),
      netBeforeStock: round2(revenue - cogs - expenseTotal + commission),
      expenseTotal, expensesByCategory: byCat,
      netProfit: round2(revenue - cogs - stockLoss - expenseTotal + commission),
      cardCommission: commission, cardSwiped: sum(cashouts, c => c.amount), cardCashGiven: cashGiven, cardCount: cashouts.length,
      purchasesTotal: sum(purchases, p => p.total), creditGiven: round2(sum(sales, s => num(s.total) - num(s.paid))),
      collected: sum(custPay, p => p.amount), cashIn, cashOut, netCash: round2(cashIn - cashOut), receivedByMethod: byMethod,
      topProducts: Object.values(byProduct).sort((a, b) => b.revenue - a.revenue)
    };
  }

  // ---------- write-offs ----------
  // A write-off removes stock (value = qty x cost). The money lost can be less, e.g. when the company
  // takes expired stock back and gives some money back. Older records without lossAmount count in full.
  function writeOffValue(a, bmap) { return round2(-num(a.qty) * (a.unitCost !== undefined ? num(a.unitCost) : num((bmap[a.batchId] || {}).unitCost))); }
  function writeOffLoss(a, bmap) {
    if (a.lossAmount !== undefined && a.lossAmount !== '') return num(a.lossAmount);
    return a.reason === 'Stock count correction' ? 0 : writeOffValue(a, bmap);
  }
  function writeOffHistory(d, shop, productId) {
    const bmap = {};
    batches(d, 'all').forEach(b => { bmap[b.id] = b; });
    return live(d.adjustments).filter(a => num(a.qty) < 0 && inShop(a, shop) && (!productId || (a.productId || (bmap[a.batchId] || {}).productId) === productId))
      .map(a => {
        const b = bmap[a.batchId] || {}, value = writeOffValue(a, bmap), loss = writeOffLoss(a, bmap);
        return { a, productId: a.productId || b.productId, batchNo: b.batchNo || '', expiry: b.expiry || '', qty: -num(a.qty), unitCost: a.unitCost !== undefined ? num(a.unitCost) : num(b.unitCost), value, loss, recovered: round2(value - loss) };
      })
      .sort((x, y) => (y.a.date || '').localeCompare(x.a.date || '') || (y.a.no || '').localeCompare(x.a.no || ''));
  }

  function dashboard(d, shop, asOf) {
    asOf = asOf || today();
    const t = report(d, shop, asOf, asOf);
    const m = report(d, shop, monthStart(asOf), asOf);
    const stock = stockSummary(d, shop, asOf);
    const customers = live(d.customers).map(c => ({ c, bal: customerBalance(d, c.id, shop) })).filter(x => x.bal > 0.009);
    const suppliers = live(d.suppliers).map(s => ({ s, bal: supplierBalance(d, s.id, shop) })).filter(x => x.bal > 0.009);
    return {
      today: t, month: m,
      udhaarTotal: sum(customers, x => x.bal), udhaarCount: customers.length,
      topUdhaar: customers.sort((a, b) => b.bal - a.bal).slice(0, 8),
      payableTotal: sum(suppliers, x => x.bal),
      stockValue: sum(stock, s => s.value),
      low: stock.filter(s => s.low), expiring: stock.filter(s => s.expiring), expired: stock.filter(s => s.expired)
    };
  }

  // Earliest date with any activity, so filters can default to "All time"
  function firstActivityDate(d, shop) {
    let min = '';
    ['sales', 'purchases', 'expenses', 'cardCashouts', 'customerPayments', 'supplierPayments', 'adjustments', 'personalExpenses', 'investmentTxns'].forEach(k => {
      live(d[k] || []).forEach(x => { if (x.date && (!shop || shop === 'all' || !x.shopId || x.shopId === shop) && (!min || x.date < min)) min = x.date; });
    });
    return min || today();
  }

  // ---------- owner's investments ----------
  function investmentSummary(d) {
    const tx = live(d.investmentTxns);
    const rows = live(d.investments).map(inv => {
      const mine = tx.filter(t => t.investmentId === inv.id);
      const invested = sum(mine.filter(t => t.kind === 'invest'), t => t.amount);
      const returns = sum(mine.filter(t => t.kind === 'return'), t => t.amount);
      const withdrawn = sum(mine.filter(t => t.kind === 'withdraw'), t => t.amount);
      const lastDate = mine.map(t => t.date).sort().slice(-1)[0] || '';
      return { inv, invested, returns, withdrawn, net: round2(returns + withdrawn - invested), lastDate };
    });
    return {
      rows,
      invested: sum(rows, r => r.invested), returns: sum(rows, r => r.returns),
      withdrawn: sum(rows, r => r.withdrawn), net: sum(rows, r => r.net)
    };
  }

  function personalSummary(d, from, to) {
    const ex = live(d.personalExpenses).filter(e => inRange(e, from, to));
    const byCat = {};
    ex.forEach(e => { byCat[e.category || 'Other'] = round2((byCat[e.category || 'Other'] || 0) + num(e.amount)); });
    return { total: sum(ex, e => e.amount), byCategory: byCat, count: ex.length };
  }

  // ---------- sale status & chart series ----------
  // paid: fully paid · partial: part paid, rest on udhaar · unpaid: all on udhaar
  function saleStatus(s) {
    const due = round2(num(s.total) - num(s.paid));
    if (due <= 0.009) return 'paid';
    return num(s.paid) > 0.009 ? 'partial' : 'unpaid';
  }

  function dailySeries(d, shop, days, asOf) {
    asOf = asOf || today();
    const start = addDays(asOf, -(days - 1));
    const map = {};
    for (let i = 0; i < days; i++) map[addDays(start, i)] = { revenue: 0, paid: 0, count: 0 };
    live(d.sales).filter(s => inShop(s, shop) && s.date >= start && s.date <= asOf).forEach(s => {
      const m = map[s.date]; if (!m) return;
      m.revenue = round2(m.revenue + num(s.total)); m.paid = round2(m.paid + num(s.paid)); m.count++;
    });
    return Object.keys(map).sort().map(date => Object.assign({ date }, map[date]));
  }

  function monthKeyAdd(key, n) {
    let [y, m] = key.split('-').map(Number);
    m += n; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; }
    return y + '-' + pad(m);
  }
  function monthEnd(key) {
    const [y, m] = key.split('-').map(Number);
    return key + '-' + pad(new Date(y, m, 0).getDate());
  }
  function monthlySeries(d, shop, months, asOf) {
    asOf = asOf || today();
    const last = asOf.slice(0, 7);
    const out = [];
    for (let i = months - 1; i >= 0; i--) {
      const key = monthKeyAdd(last, -i);
      const to = i === 0 ? asOf : monthEnd(key);
      const r = report(d, shop, key + '-01', to);
      out.push({ month: key, revenue: r.revenue, expenses: r.expenseTotal, netProfit: r.netProfit, netBeforeStock: r.netBeforeStock, grossProfit: r.grossProfit });
    }
    return out;
  }

  function categorySales(d, shop, from, to) {
    const by = {};
    live(d.sales).filter(s => inShop(s, shop) && inRange(s, from, to)).forEach(s => (s.items || []).forEach(it => {
      const p = byId(d.products, it.productId);
      const cat = (p && p.category) || 'Other';
      by[cat] = round2((by[cat] || 0) + num(it.qty) * num(it.unitPrice));
    }));
    return Object.entries(by).map(([category, revenue]) => ({ category, revenue })).sort((a, b) => b.revenue - a.revenue);
  }

  // Compact money for charts: Rs 950 · Rs 45.2k · Rs 12.3 lakh · Rs 1.2 crore
  function moneyShort(n) {
    n = num(n); const a = Math.abs(n), sg = n < 0 ? '-' : '';
    const f = v => (Math.round(v * 10) / 10).toString();
    if (a >= 1e7) return sg + 'Rs ' + f(a / 1e7) + ' cr';
    if (a >= 1e5) return sg + 'Rs ' + f(a / 1e5) + ' lakh';
    if (a >= 1e3) return sg + 'Rs ' + f(a / 1e3) + 'k';
    return sg + 'Rs ' + Math.round(a);
  }

  // ---------- Pakistan time ----------
  const PK_TZ = 'Asia/Karachi';
  function pkTime(date) {
    const parts = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: PK_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(date || new Date()).forEach(p => { parts[p.type] = p.value; });
    return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: +parts.hour, minute: +parts.minute, label: `${parts.hour}:${parts.minute}` };
  }

  // ---------- notifications ----------
  // Returns everything that needs attention now. The app hides items dismissed today.
  function alerts(d, now) {
    now = now || new Date();
    const t = today(now), out = [], set = d.settings, own = set.shopId;
    const warn = set.expiryWarnDays || 60;
    stockSummary(d, own, t).forEach(s => {
      s.batches.forEach(b => {
        const st = batchStatus(b, warn, t);
        if (st === 'expired') out.push({ id: 'exp:' + b.id, type: 'expiry', level: 'bad', title: s.product.name + ' has expired', text: `Batch ${b.batchNo || '-'} expired ${b.expiry} · ${qtyFmt(b.qty)} ${s.product.unit || ''} left`, ref: s.product.id });
        else if (st === 'expiring') out.push({ id: 'exs:' + b.id, type: 'expiry', level: 'warn', title: s.product.name + ' expires soon', text: `Batch ${b.batchNo || '-'} expires ${b.expiry} · ${qtyFmt(b.qty)} ${s.product.unit || ''} left`, ref: s.product.id });
      });
      if (s.low) out.push({ id: 'low:' + s.product.id + ':' + qtyFmt(s.sellable), type: 'stock', level: s.sellable <= 0 ? 'bad' : 'warn', title: s.sellable <= 0 ? s.product.name + ' is out of stock' : 'Low stock: ' + s.product.name, text: `${qtyFmt(s.sellable)} ${s.product.unit || ''} left · reorder level ${qtyFmt(s.product.reorderLevel)}`, ref: s.product.id });
    });
    const limit = num(set.udhaarLimit);
    if (limit > 0) live(d.customers).forEach(c => {
      const bal = customerBalance(d, c.id, 'all');
      if (bal > limit) out.push({ id: 'udh:' + c.id, type: 'udhaar', level: 'warn', title: c.name + ' owes ' + money(bal), text: 'Above your udhaar limit of ' + money(limit), ref: c.id });
    });
    // Backup reminder runs on Pakistan Standard Time (PKT, UTC+5), whatever the computer's clock zone.
    const pk = pkTime(now), pkToday = pk.date;
    const last = set.lastBackupAt ? pkTime(new Date(set.lastBackupAt)).date : '';
    const hasData = live(d.sales).length + live(d.purchases).length > 0;
    const overdue = hasData && (!last || last < addDays(pkToday, -1));
    const due = hasData && last < pkToday && pk.hour >= num(set.backupHour);
    if (overdue || due) out.push({ id: 'bak:' + pkToday, type: 'backup', level: overdue ? 'bad' : 'info', title: overdue ? (last ? 'No backup since ' + last : 'No backup yet') : 'Time for today\'s backup', text: 'Click Backup and save the file in your Google Drive folder.' });
    const order = { bad: 0, warn: 1, info: 2 };
    return out.sort((a, b) => order[a.level] - order[b.level]);
  }

  // ---------- transfer between laptops ----------
  function exportData(d, includePrivate) {
    const out = JSON.parse(JSON.stringify(d));
    out.exportInfo = {
      app: 'Zarai Shop Manager', exportedAt: new Date().toISOString(),
      fromShopId: d.settings.shopId, fromShopName: d.settings.shopName, includesPrivate: !!includePrivate
    };
    if (!includePrivate) {
      PRIVATE_COLLECTIONS.forEach(c => { out[c] = []; });
      out.settings.pinHash = '';
    }
    return out;
  }

  function validateImport(obj) {
    if (!obj || typeof obj !== 'object' || !obj.settings || !obj.exportInfo) {
      return 'This file is not a Zarai Shop Manager data file.';
    }
    return '';
  }

  // Merge: records are matched by id; the most recently changed copy wins.
  // Settings of this laptop are kept. Shops from the file are added to the shop list.
  function mergeData(local, incoming) {
    const d = migrate(JSON.parse(JSON.stringify(local)));
    const inc = migrate(JSON.parse(JSON.stringify(incoming)));
    const counts = { added: 0, updated: 0, matched: 0 };
    // Same product / farmer / supplier created separately on each laptop: match by name, not by id.
    const norm = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const keyOf = {
      products: r => norm(r.name) + '|' + norm(r.packSize).replace(/\s/g, ''),
      suppliers: r => norm(r.name),
      customers: r => norm(r.name) + '|' + (norm(r.phone).replace(/\D/g, '') || norm(r.village))
    };
    const idMap = {};
    MASTER_COLLECTIONS.forEach(c => {
      const localIds = new Set(d[c].map(r => r.id));
      const byKey = {};
      live(d[c]).forEach(r => { byKey[keyOf[c](r)] = r.id; });
      inc[c] = inc[c].filter(r => {
        if (localIds.has(r.id)) return true;
        const match = !r.deleted && byKey[keyOf[c](r)];
        if (match) { idMap[r.id] = match; counts.matched++; return false; }
        return true;
      });
    });
    const re = id => idMap[id] || id;
    inc.purchases.forEach(p => { p.supplierId = re(p.supplierId); (p.items || []).forEach(i => { i.productId = re(i.productId); }); });
    inc.sales.forEach(s => { s.customerId = re(s.customerId); (s.items || []).forEach(i => { i.productId = re(i.productId); }); });
    inc.customerPayments.forEach(p => { p.customerId = re(p.customerId); });
    inc.supplierPayments.forEach(p => { p.supplierId = re(p.supplierId); });
    ALL_COLLECTIONS.forEach(c => {
      if (PRIVATE_COLLECTIONS.includes(c) && !(incoming.exportInfo && incoming.exportInfo.includesPrivate)) return;
      const idx = {};
      d[c].forEach((r, i) => { idx[r.id] = i; });
      inc[c].forEach(r => {
        if (idx[r.id] === undefined) { d[c].push(r); counts.added++; }
        else {
          const cur = d[c][idx[r.id]];
          if ((r.updatedAt || '') > (cur.updatedAt || '')) { d[c][idx[r.id]] = r; counts.updated++; }
        }
      });
    });
    (inc.shops || []).forEach(s => {
      const ex = d.shops.find(x => x.id === s.id);
      if (!ex) d.shops.push({ id: s.id, name: s.name });
      else if (s.id !== d.settings.shopId) ex.name = s.name;
    });
    return { data: d, counts };
  }

  // Replace: this laptop becomes an exact copy of the file (used when moving to a new laptop).
  function replaceData(local, incoming) {
    const inc = migrate(JSON.parse(JSON.stringify(incoming)));
    delete inc.exportInfo;
    if (!(incoming.exportInfo && incoming.exportInfo.includesPrivate)) {
      PRIVATE_COLLECTIONS.forEach(c => { inc[c] = local[c] || []; });
      inc.settings.pinHash = local.settings.pinHash || '';
    }
    inc.settings.setupDone = true;
    return inc;
  }

  // ---------- CSV (opens in Excel) ----------
  function toCSV(rows, cols) {
    const esc = v => {
      v = v === undefined || v === null ? '' : String(v);
      return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    const head = cols.map(c => esc(c.label)).join(',');
    const body = rows.map(r => cols.map(c => esc(typeof c.get === 'function' ? c.get(r) : r[c.get])).join(',')).join('\r\n');
    return '﻿' + head + '\r\n' + body;
  }

  return {
    SCHEMA_VERSION, SHOP_COLLECTIONS, MASTER_COLLECTIONS, PRIVATE_COLLECTIONS, ALL_COLLECTIONS,
    PRODUCT_CATEGORIES, productLabel, writeOffHistory, writeOffValue, writeOffLoss, firstActivityDate, UNITS, EXPENSE_CATEGORIES, PERSONAL_CATEGORIES, INVESTMENT_TYPES, PAY_METHODS, CLIENT_TYPES, NUMBERING,
    nextNo, assignNumbers, alerts, pkTime,
    uid, today, addDays, monthStart, num, round2, sum, money, qtyFmt, live, inShop, inRange, byId, stamp,
    emptyData, migrate, shopName, batches, batchStatus, stockSummary, allocate,
    customerLedger, customerBalance, customerLastPayment, supplierLedger, supplierBalance,
    saleCost, report, dashboard, investmentSummary, personalSummary,
    saleStatus, dailySeries, monthlySeries, monthEnd, monthKeyAdd, categorySales, moneyShort,
    exportData, validateImport, mergeData, replaceData, toCSV
  };
});
