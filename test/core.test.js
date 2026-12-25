// Run: node test/core.test.js
const assert = require('assert');
const C = require('../renderer/core.js');
const Demo = require('../renderer/demo.js');

let passed = 0;
function t(name, fn) { fn(); passed++; console.log('ok -', name); }

const asOf = '2026-12-13';

t('empty data has all collections', () => {
  const d = C.emptyData('Shop A');
  C.ALL_COLLECTIONS.forEach(c => assert.ok(Array.isArray(d[c])));
  assert.strictEqual(d.shops.length, 1);
});

// Build a tiny scenario by hand
const d = C.emptyData('Shop A');
const shop = d.settings.shopId;
const prod = { id: 'p1', name: 'Test', category: 'Insecticide', unit: 'Bottle', salePrice: 100, reorderLevel: 5 };
d.products.push(prod);
d.customers.push({ id: 'c1', name: 'Farmer', openingBalance: 500 });
d.suppliers.push({ id: 's1', name: 'Supplier', openingBalance: 1000 });
d.purchases.push({ id: 'pu1', shopId: shop, date: '2026-12-01', supplierId: 's1', total: 1300, paid: 300,
  items: [
    { id: 'b-late', productId: 'p1', batchNo: 'L', expiry: '2027-06-01', qty: 10, unitCost: 60 },
    { id: 'b-soon', productId: 'p1', batchNo: 'S', expiry: '2027-01-10', qty: 5, unitCost: 50 },
    { id: 'b-dead', productId: 'p1', batchNo: 'D', expiry: '2026-12-01', qty: 4, unitCost: 40 }
  ] });

t('batches compute quantities', () => {
  const bs = C.batches(d, shop);
  assert.strictEqual(bs.length, 3);
  assert.strictEqual(bs.find(b => b.id === 'b-late').qty, 10);
});

t('FEFO allocation uses earliest unexpired batch first and skips expired', () => {
  const a = C.allocate(d, shop, 'p1', 7, asOf);
  assert.ok(a.ok);
  assert.deepStrictEqual(a.parts.map(p => [p.batchId, p.qty]), [['b-soon', 5], ['b-late', 2]]);
});

t('allocation refuses more than sellable stock', () => {
  const a = C.allocate(d, shop, 'p1', 16, asOf);
  assert.ok(!a.ok);
  assert.strictEqual(a.available, 15);
});

t('pending items in the same sale are respected', () => {
  const a = C.allocate(d, shop, 'p1', 3, asOf, [{ batchId: 'b-soon', qty: 4 }]);
  assert.deepStrictEqual(a.parts.map(p => [p.batchId, p.qty]), [['b-soon', 1], ['b-late', 2]]);
});

// record a sale on credit
const alloc = C.allocate(d, shop, 'p1', 7, asOf).parts;
d.sales.push({ id: 'sa1', shopId: shop, date: asOf, customerId: 'c1', discount: 0, total: 700, paid: 200,
  items: alloc.map(p => ({ productId: 'p1', batchId: p.batchId, qty: p.qty, unitPrice: 100, unitCost: p.unitCost })) });
d.customerPayments.push({ id: 'cp1', shopId: shop, date: asOf, customerId: 'c1', amount: 100 });
d.supplierPayments.push({ id: 'sp1', shopId: shop, date: asOf, supplierId: 's1', amount: 400 });
d.expenses.push({ id: 'e1', shopId: shop, date: asOf, category: 'Rent', amount: 50 });
d.adjustments.push({ id: 'a1', shopId: shop, date: asOf, batchId: 'b-dead', qty: -4, reason: 'Expired' });

t('stock after sale and write-off', () => {
  const s = C.stockSummary(d, shop, asOf)[0];
  assert.strictEqual(s.qty, 8);       // 10-2 late, 0 soon, 0 dead
  assert.strictEqual(s.sellable, 8);
  assert.strictEqual(s.expired, false);
});

t('customer balance = opening + credit - payments', () => {
  assert.strictEqual(C.customerBalance(d, 'c1', shop), 500 + 500 - 100);
});

t('supplier balance = opening + unpaid purchase - payments', () => {
  assert.strictEqual(C.supplierBalance(d, 's1', shop), 1000 + 1000 - 400);
});

t('report profit', () => {
  const r = C.report(d, shop, asOf, asOf);
  assert.strictEqual(r.revenue, 700);
  assert.strictEqual(r.cogs, 5 * 50 + 2 * 60);
  assert.strictEqual(r.writeOffs, 160);
  assert.strictEqual(r.netProfit, 700 - 370 - 160 - 50);
  assert.strictEqual(r.cashIn, 300);
});

t('voiding a sale returns the stock', () => {
  const copy = JSON.parse(JSON.stringify(d));
  copy.sales[0].deleted = true;
  assert.strictEqual(C.stockSummary(copy, shop, asOf)[0].sellable, 15);
});

t('export without private data strips it', () => {
  const x = C.emptyData('X');
  x.investments.push({ id: 'i1', name: 'Secret' });
  x.settings.pinHash = 'abc';
  const out = C.exportData(x, false);
  assert.strictEqual(out.investments.length, 0);
  assert.strictEqual(out.settings.pinHash, '');
  assert.strictEqual(x.investments.length, 1, 'original untouched');
});

t('merge: data from shop B is added and kept separate', () => {
  const A = Demo.build(C.emptyData('Shop A'), asOf);
  const B = Demo.build(C.emptyData('Shop B'), asOf);
  const res = C.mergeData(A, C.exportData(B, false));
  const m = res.data;
  assert.strictEqual(m.shops.length, 2);
  assert.strictEqual(m.settings.shopId, A.settings.shopId, 'keeps own identity');
  assert.strictEqual(m.sales.length, A.sales.length + B.sales.length);
  assert.strictEqual(m.investments.length, A.investments.length, 'private not imported');
  const rA = C.report(m, A.settings.shopId, null, null).revenue;
  const rAll = C.report(m, 'all', null, null).revenue;
  assert.strictEqual(rA, C.report(A, 'all', null, null).revenue);
  assert.strictEqual(rAll, C.round2(rA + C.report(B, 'all', null, null).revenue));
});

t('merge matches same-named products and farmers instead of duplicating', () => {
  const A = Demo.build(C.emptyData('Shop A'), asOf);
  const B = Demo.build(C.emptyData('Shop B'), asOf);
  const m = C.mergeData(A, C.exportData(B, false));
  assert.strictEqual(C.live(m.data.products).length, C.live(A.products).length);
  assert.strictEqual(C.live(m.data.customers).length, C.live(A.customers).length);
  assert.strictEqual(C.live(m.data.suppliers).length, 1);
  // every sale item points at a product that exists
  m.data.sales.forEach(s => s.items.forEach(i => assert.ok(C.byId(m.data.products, i.productId))));
  // B's stock is counted against A's product ids, per shop
  const stB = C.stockSummary(m.data, B.settings.shopId, asOf);
  const stBorig = C.stockSummary(B, B.settings.shopId, asOf);
  assert.strictEqual(C.sum(stB, s => s.qty), C.sum(stBorig, s => s.qty));
  // balances survive the remap
  const tot = C.sum(C.live(m.data.customers), c => C.customerBalance(m.data, c.id, 'all'));
  const exp = C.round2(C.sum(C.live(A.customers), c => C.customerBalance(A, c.id, 'all')) + C.sum(C.live(B.customers), c => C.customerBalance(B, c.id, 'all')));
  assert.strictEqual(tot, exp);
});

t('merge again is idempotent; newer edits win', () => {
  const A = Demo.build(C.emptyData('Shop A'), asOf);
  const B = Demo.build(C.emptyData('Shop B'), asOf);
  let m = C.mergeData(A, C.exportData(B, false)).data;
  const n = m.sales.length;
  B.expenses[0].amount = 99999; B.expenses[0].updatedAt = '2999-01-01T00:00:00Z';
  const res = C.mergeData(m, C.exportData(B, false));
  assert.strictEqual(res.data.sales.length, n);
  assert.strictEqual(res.counts.added, 0);
  assert.strictEqual(res.counts.updated, 1);
  assert.strictEqual(res.data.expenses.find(e => e.id === B.expenses[0].id).amount, 99999);
});

t('replace keeps local private data when file has none', () => {
  const A = Demo.build(C.emptyData('Shop A'), asOf);
  const B = Demo.build(C.emptyData('Shop B'), asOf);
  A.settings.pinHash = 'pin';
  const r = C.replaceData(A, C.exportData(B, false));
  assert.strictEqual(r.settings.shopId, B.settings.shopId);
  assert.strictEqual(r.investments.length, A.investments.length);
  assert.strictEqual(r.settings.pinHash, 'pin');
});

t('demo data builds a sensible dashboard', () => {
  const A = Demo.build(C.emptyData('Shop A'), asOf);
  const db = C.dashboard(A, A.settings.shopId, asOf);
  assert.ok(db.today.revenue > 0);
  assert.ok(db.udhaarTotal > 0);
  assert.ok(db.expired.length === 1, 'boron batch expired');
  assert.ok(db.expiring.length >= 1, 'glyphosate expiring');
  const inv = C.investmentSummary(A);
  assert.strictEqual(inv.invested, 4000000);
});

t('CSV escapes commas and quotes', () => {
  const csv = C.toCSV([{ a: 'x,y', b: 'say "hi"' }], [{ label: 'A', get: 'a' }, { label: 'B', get: 'b' }]);
  assert.ok(csv.includes('"x,y"'));
  assert.ok(csv.includes('"say ""hi"""'));
});

t('serial numbers are assigned in date order and continue', () => {
  const A = C.emptyData('A'); const sh = A.settings.shopId;
  A.expenses.push({ id: 'e2', shopId: sh, date: '2026-12-02', amount: 1 }, { id: 'e1', shopId: sh, date: '2026-12-01', amount: 1 });
  C.assignNumbers(A);
  assert.strictEqual(C.byId(A.expenses, 'e1').no, 'E-1001');
  assert.strictEqual(C.byId(A.expenses, 'e2').no, 'E-1002');
  assert.strictEqual(C.nextNo(A, 'expenses', sh), 'E-1003');
  assert.strictEqual(C.nextNo(A, 'sales', sh), 'S-1001');
});

t('opening stock adds stock but is not a purchase or cash out', () => {
  const A = C.emptyData('A'); const sh = A.settings.shopId;
  A.products.push({ id: 'p', name: 'X', reorderLevel: 0 });
  A.purchases.push({ id: 'o', shopId: sh, date: asOf, kind: 'opening', supplierId: '', total: 500, paid: 500, items: [{ id: 'b', productId: 'p', qty: 10, unitCost: 50 }] });
  assert.strictEqual(C.stockSummary(A, sh, asOf)[0].qty, 10);
  const r = C.report(A, sh, asOf, asOf);
  assert.strictEqual(r.purchasesTotal, 0); assert.strictEqual(r.cashOut, 0);
});

t('alerts: low stock, udhaar limit and backup reminder', () => {
  const A = Demo.build(C.emptyData('A'), asOf);
  A.settings.udhaarLimit = 50000;
  const at6pm = new Date(asOf + 'T19:00:00+05:00');
  const al = C.alerts(A, at6pm);
  assert.ok(al.some(a => a.type === 'udhaar'));
  assert.ok(al.some(a => a.type === 'stock'));
  assert.ok(al.some(a => a.type === 'backup' && a.level === 'bad'), 'never backed up');
  A.settings.lastBackupAt = new Date(C.addDays(asOf, -1) + 'T20:00:00+05:00').toISOString();
  assert.ok(C.alerts(A, at6pm).some(a => a.type === 'backup' && a.level === 'info'), 'evening reminder after yesterday\'s backup');
  A.settings.lastBackupAt = new Date(asOf + 'T18:30:00+05:00').toISOString();
  assert.ok(!C.alerts(A, at6pm).some(a => a.type === 'backup'), 'already backed up today');
  A.settings.lastBackupAt = new Date(C.addDays(asOf, -1) + 'T20:00:00+05:00').toISOString();
  assert.ok(!C.alerts(A, new Date(asOf + 'T10:00:00+05:00')).some(a => a.type === 'backup'), 'not before backup hour');
});

t('money received is split by payment method (Kisan Card etc.)', () => {
  const A = C.emptyData('A'); const sh = A.settings.shopId;
  A.sales.push({ id: 's1', shopId: sh, date: asOf, total: 1000, paid: 1000, payMethod: 'Kisan Card', items: [] },
               { id: 's2', shopId: sh, date: asOf, total: 500, paid: 200, items: [] });
  A.customerPayments.push({ id: 'p1', shopId: sh, date: asOf, customerId: 'c', amount: 300, method: 'Kisan Card' });
  const r = C.report(A, sh, asOf, asOf);
  assert.deepStrictEqual(r.receivedByMethod, { 'Kisan Card': 1300, Cash: 200 });
  assert.ok(C.PAY_METHODS.includes('Kisan Card'));
});

t('backup reminder follows Pakistan time (PKT, UTC+5)', () => {
  const A = Demo.build(C.emptyData('A'), asOf);
  A.settings.backupHour = 18;
  A.settings.lastBackupAt = '2026-12-13T15:00:00Z';          // 13 Dec, 20:00 PKT
  const at = iso => C.alerts(A, new Date(iso)).some(a => a.type === 'backup');
  assert.strictEqual(at('2026-12-14T12:59:00Z'), false);     // 17:59 PKT
  assert.strictEqual(at('2026-12-14T13:00:00Z'), true);      // 18:00 PKT
  assert.strictEqual(C.pkTime(new Date('2026-12-14T19:30:00Z')).date, '2026-12-15'); // 00:30 PKT next day
});

t('Kisan Card cash-out: commission adds to net profit, cash given is cash out', () => {
  const A = C.emptyData('A');
  const before = C.report(A, 'all', '2026-01-01', '2026-12-31');
  A.cardCashouts.push({ id: 'k1', shopId: A.settings.shopId, date: '2026-12-10', amount: 50000, pct: 2, commission: 1000, updatedAt: '' });
  A.cardCashouts.push({ id: 'k2', shopId: A.settings.shopId, date: '2026-12-11', amount: 10000, pct: 2, commission: 200, updatedAt: '', deleted: true });
  const r = C.report(A, 'all', '2026-01-01', '2026-12-31');
  assert.strictEqual(r.cardCommission, 1000);
  assert.strictEqual(r.netProfit - before.netProfit, 1000);
  assert.strictEqual(r.cardCashGiven, 49000);
  assert.strictEqual(r.cashOut - before.cashOut, 49000);
  assert.strictEqual(r.receivedByMethod['Kisan Card cash-out (swiped)'], 50000);
  C.assignNumbers(A); assert.ok(/^KC-/.test(A.cardCashouts[0].no));
});

t('write-off: money lost reduces net profit after stock loss only; history lists it', () => {
  const A = C.emptyData('A'); const sh = A.settings.shopId;
  A.products.push({ id: 'p1', name: 'X', updatedAt: '' });
  A.purchases.push({ id: 'pu', shopId: sh, date: '2026-12-01', items: [{ id: 'b1', productId: 'p1', qty: 10, unitCost: 100 }], total: 1000, paid: 1000, updatedAt: '' });
  A.adjustments.push({ id: 'a1', shopId: sh, date: '2026-12-05', batchId: 'b1', productId: 'p1', qty: -4, unitCost: 100, reason: 'Returned to company', lossAmount: 150, updatedAt: '' });
  A.adjustments.push({ id: 'a2', shopId: sh, date: '2026-12-06', batchId: 'b1', qty: -1, reason: 'Expired', updatedAt: '' });
  A.adjustments.push({ id: 'a3', shopId: sh, date: '2026-12-07', batchId: 'b1', qty: -1, reason: 'Stock count correction', updatedAt: '' });
  const r = C.report(A, 'all', '2026-01-01', '2026-12-31');
  assert.strictEqual(r.writeOffs, 600); assert.strictEqual(r.stockLoss, 250); assert.strictEqual(r.stockRecovered, 350);
  assert.strictEqual(r.netBeforeStock - r.netProfit, 250);
  const h = C.writeOffHistory(A, 'all', 'p1'); assert.strictEqual(h.length, 3); assert.strictEqual(h[2].loss, 150);
  assert.strictEqual(C.stockSummary(A, 'all')[0].qty, 4);
});

console.log(`\n${passed} tests passed`);
