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
    ].map(([name, village]) => mk('customers', { name, type: 'Farmer', phone: '', village, notes: '', openingBalance: 0 }));
    farmers.push(mk('customers', { name: 'Al-Noor Traders', type: 'Dealer', phone: '0301-1111111', village: 'City', notes: '', openingBalance: 0 }));

    // Six months of stock purchases and sales, so the charts have history
    const rnd = (() => { let x = 7; return () => (x = (x * 9301 + 49297) % 233280) / 233280; })();
    const plan = [ // product index, batch prefix, qty per restock, cost, days to expiry
      [0, 'B', 160, 700, 300], [1, 'E', 120, 950, 400], [2, 'G', 70, 1050, 45], [3, 'M', 160, 560, 500],
      [4, 'Z', 60, 2100, 700], [5, 'BR', 200, 450, -5], [6, 'RS', 50, 4300, 200]];
    let inv = 1000;
    const restock = (n, which) => {
      const items = which.map(k => { const [pi, pre, qty, cost, exp] = plan[k];
        return { id: C.uid(), productId: P[pi].id, batchNo: pre + '-' + (inv + k), expiry: k === 5 ? day(-5) : day(n + exp), qty, unitCost: cost }; });
      const total = C.sum(items, i => i.qty * i.unitCost);
      mk('purchases', { shopId: shop, date: day(n), supplierId: sup.id, invoiceNo: 'INV-' + (inv++), items, total, paid: Math.round(total * 0.85), notes: '' });
    };
    restock(-175, [0, 1, 3, 4, 6]); restock(-120, [0, 1, 2, 3, 6]); restock(-70, [0, 1, 3, 4, 6]);
    restock(-30, [0, 1, 2, 3, 4, 5, 6]);
    restock(-25, [2]);

    const sell = (n, ci, lines, paidShare) => {
      const date = day(n);
      const items = [];
      for (const [pi, qty] of lines) {
        const a = C.allocate(d, shop, P[pi].id, qty, date, items);
        if (!a.ok) continue;
        a.parts.forEach(pt => items.push({ productId: P[pi].id, batchId: pt.batchId, qty: pt.qty, unitPrice: P[pi].salePrice, unitCost: pt.unitCost }));
      }
      if (!items.length) return;
      const total = C.sum(items, i => i.qty * i.unitPrice);
      const paid = ci === null ? total : Math.round(total * paidShare);
      const pm = paid > 0 ? ['Cash', 'Cash', 'Cash', 'Kisan Card', 'Kisan Card', 'JazzCash', 'Bank'][Math.floor(rnd() * 7)] : '';
      mk('sales', { shopId: shop, date, invoiceNo: 'S-' + (d.sales.length + 1001), customerId: ci === null ? '' : farmers[ci].id, items, discount: 0, total, paid, payMethod: pm, payRef: pm === 'Kisan Card' ? 'KC-' + Math.floor(100000 + rnd() * 899999) : '', notes: '' });
    };
    for (let n = -170; n <= 0; n += 1) {
      const perDay = rnd() < 0.15 ? 0 : 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < perDay; k++) {
      const pi = Math.floor(rnd() * 7), q = 2 + Math.floor(rnd() * 6);
      const who = rnd() < 0.45 ? null : Math.floor(rnd() * farmers.length);
      const share = [1, 1, 1, 0.5, 0.3, 0][Math.floor(rnd() * 6)];
      sell(n, who, [[pi, q]].concat(rnd() < 0.5 ? [[(pi + 3) % 7, 1 + Math.floor(rnd() * 3)]] : []), share);
      }
    }
    sell(0, 4, [[6, 1], [4, 1]], 0.3);
    sell(0, null, [[0, 2]], 1);

    mk('customerPayments', { shopId: shop, date: day(-4), customerId: farmers[0].id, amount: 3000, method: 'Cash', notes: '' });
    mk('supplierPayments', { shopId: shop, date: day(-8), supplierId: sup.id, amount: 20000, method: 'Bank', notes: '' });
    for (let mth = 5; mth >= 0; mth--) {
      [['Rent', 12000, 2], ['Salaries', 25000, 28], ['Electricity', 4500 + Math.round(rnd() * 3000), 12], ['Transport', 1500 + Math.round(rnd() * 2000), 18]]
        .forEach(([category, amount, dd]) => { const dt = day(-mth * 30 - (30 - dd)); if (dt <= asOf) mk('expenses', { shopId: shop, date: dt, category, amount, notes: '' }); });
    }

    const inv1 = mk('investments', { name: 'Target Zarai shop', type: 'Business', startDate: day(-200), ownershipPct: 100, notes: '' });
    const inv2 = mk('investments', { name: 'Plot (partnership)', type: 'Property', startDate: day(-400), ownershipPct: 50, notes: '' });
    mk('investmentTxns', { investmentId: inv1.id, date: day(-200), kind: 'invest', amount: 1500000, notes: 'Initial setup' });
    mk('investmentTxns', { investmentId: inv1.id, date: day(-30), kind: 'return', amount: 80000, notes: 'Monthly profit' });
    mk('investmentTxns', { investmentId: inv2.id, date: day(-400), kind: 'invest', amount: 2500000, notes: 'My share' });
    [['Household', 40000, -10], ['Education', 15000, -12], ['Travel', 8000, -5]]
      .forEach(([category, amount, n]) => mk('personalExpenses', { date: day(n), category, amount, notes: '' }));
    C.assignNumbers(d);
    return d;
  }
  return { build };
});
