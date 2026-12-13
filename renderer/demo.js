/* Demo data so the owner can try the app before entering real records. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core.js'));
  else root.Demo = factory(root.Core);
})(typeof self !== 'undefined' ? self : this, function (Core) {
  'use strict';

  function build(d, asOf) {
    const C = Core;
    asOf = asOf || C.today();
    const shop = d.settings.shopId;
    const day = n => C.addDays(asOf, n);
    const mk = (coll, rec) => { rec.id = rec.id || C.uid(); C.stamp(rec); d[coll].push(rec); return rec; };

    const P = [
      ['Bifenthrin 10% EC', 'Insecticide', 'Bottle', 950, 10],
      ['Emamectin 1.9% EC', 'Insecticide', 'Bottle', 1250, 8],
      ['Glyphosate 48% SL', 'Herbicide', 'Litre', 1400, 6],
      ['Mancozeb 80% WP', 'Fungicide', 'Pack', 780, 10],
      ['Zinc Sulphate 33%', 'Micronutrient', 'Bag', 2600, 5],
      ['Boron 17%', 'Micronutrient', 'Pack', 650, 10],
      ['Hybrid Rice Seed', 'Seed', 'Bag', 5200, 4]
    ].map(([name, category, unit, salePrice, reorderLevel]) => mk('products', { name, category, unit, salePrice, reorderLevel, notes: '' }));

    const sup = mk('suppliers', { name: 'Company Distributor', phone: '0300-0000000', notes: 'Main supplier', openingBalance: 0 });
    const farmers = [
      ['Muhammad Aslam', 'Chak 12'], ['Ghulam Rasool', 'Chak 7'], ['Rana Imran', 'Basti Noor'],
      ['Haji Bashir', 'Chak 12'], ['Allah Ditta', 'Mauza Khan']
    ].map(([name, village]) => mk('customers', { name, phone: '', village, notes: '', openingBalance: 0 }));

    // Two purchases
    const p1Items = [
      [0, 'B-2311', day(300), 40, 700], [1, 'E-118', day(400), 30, 950], [2, 'G-77', day(45), 20, 1050],
      [3, 'M-501', day(500), 40, 560], [4, 'Z-09', day(700), 15, 2100], [5, 'BR-3', day(-5), 6, 450],
      [6, 'RS-26', day(200), 10, 4300]
    ].map(([pi, batchNo, expiry, qty, unitCost]) => ({ id: C.uid(), productId: P[pi].id, batchNo, expiry, qty, unitCost }));
    const total1 = C.sum(p1Items, i => i.qty * i.unitCost);
    mk('purchases', { shopId: shop, date: day(-25), supplierId: sup.id, invoiceNo: 'INV-1001', items: p1Items, total: total1, paid: 150000, notes: '' });

    // Sales
    const sell = (n, ci, lines, paidAll) => {
      const date = day(n);
      const items = [];
      for (const [pi, qty] of lines) {
        const a = C.allocate(d, shop, P[pi].id, qty, date, items);
        if (!a.ok) continue;
        a.parts.forEach(pt => items.push({ productId: P[pi].id, batchId: pt.batchId, qty: pt.qty, unitPrice: P[pi].salePrice, unitCost: pt.unitCost }));
      }
      const total = C.sum(items, i => i.qty * i.unitPrice);
      mk('sales', { shopId: shop, date, invoiceNo: 'S-' + (d.sales.length + 1001), customerId: ci === null ? '' : farmers[ci].id, items, discount: 0, total, paid: paidAll ? total : Math.round(total * 0.3), notes: '' });
    };
    sell(-20, 0, [[0, 6], [3, 4]], false);
    sell(-15, 1, [[4, 3], [6, 2]], false);
    sell(-10, null, [[1, 2]], true);
    sell(-6, 2, [[2, 6], [5, 0]], false);
    sell(-3, 3, [[0, 10], [1, 5]], false);
    sell(-1, null, [[3, 6]], true);
    sell(0, 4, [[6, 3], [4, 2]], false);
    sell(0, null, [[0, 2]], true);

    mk('customerPayments', { shopId: shop, date: day(-4), customerId: farmers[0].id, amount: 3000, method: 'Cash', notes: '' });
    mk('supplierPayments', { shopId: shop, date: day(-8), supplierId: sup.id, amount: 20000, method: 'Bank', notes: '' });
    [['Rent', 15000, -24], ['Salaries', 20000, -2], ['Electricity', 6200, -9], ['Transport', 2500, -12]]
      .forEach(([category, amount, n]) => mk('expenses', { shopId: shop, date: day(n), category, amount, notes: '' }));

    const inv1 = mk('investments', { name: 'Target Zarai shop', type: 'Business', startDate: day(-200), ownershipPct: 100, notes: '' });
    const inv2 = mk('investments', { name: 'Plot (partnership)', type: 'Property', startDate: day(-400), ownershipPct: 50, notes: '' });
    mk('investmentTxns', { investmentId: inv1.id, date: day(-200), kind: 'invest', amount: 1500000, notes: 'Initial setup' });
    mk('investmentTxns', { investmentId: inv1.id, date: day(-30), kind: 'return', amount: 80000, notes: 'Monthly profit' });
    mk('investmentTxns', { investmentId: inv2.id, date: day(-400), kind: 'invest', amount: 2500000, notes: 'My share' });
    [['Household', 40000, -10], ['Education', 15000, -12], ['Travel', 8000, -5]]
      .forEach(([category, amount, n]) => mk('personalExpenses', { date: day(n), category, amount, notes: '' }));
    return d;
  }
  return { build };
});
