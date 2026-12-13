// Run: node test/xlsx.test.js [out.xlsx]
const assert = require('assert');
const X = require('../renderer/xlsx.js');
(async () => {
  const big = JSON.stringify({ text: 'x'.repeat(70000), urdu: 'کھاد', amp: 'A & B <c> "d"' });
  const chunks = []; for (let i = 0; i < big.length; i += 30000) chunks.push([big.slice(i, i + 30000)]);
  const bytes = X.write([
    { name: 'Sales', rows: [['Date', 'Client', 'Amount'], ['2026-12-14', 'Ali & Sons', 1500.5], ['2026-12-14', 'کھاد', 200]], money: [2] },
    { name: '_backup', rows: [['ZARAI_BACKUP_V1'], ...chunks], hidden: true, header: false }
  ]);
  if (process.argv[2]) require('fs').writeFileSync(process.argv[2], bytes);
  const r = await X.read(bytes);
  assert.deepStrictEqual(r.sheets.Sales[1], ['2026-12-14', 'Ali & Sons', 1500.5]);
  assert.strictEqual(r.sheets.Sales[2][1], 'کھاد');
  assert.strictEqual(r.sheets._backup.slice(1).map(x => x[0]).join(''), big);
  console.log('ok - xlsx write/read round trip (' + bytes.length + ' bytes)');
})().catch(e => { console.error(e); process.exit(1); });
