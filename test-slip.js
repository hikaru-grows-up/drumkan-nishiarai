// 給与明細のファイル出力の確認: node test-slip.js
const C = require('./payroll.js'), S = require('./slip.js');
let ng = 0, n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ng++; console.log('NG', m, JSON.stringify(a)); } };
const dates = [], days = {};
for (let i = 1; i <= 31; i++) dates.push('2026/10/' + String(i).padStart(2, '0'));
days['2026/10/02'] = { in: 1075, out: 1500, breaks: [], other: 650 };
const r = C.month({ dates, days, rate: 1300 });
const m = S.model({ year: 2026, month: 10, name: 'テスト<&>', shop: '店', address: '住所', rows: r.rows, total: r.total, memo: '', holiday: C.holiday });

// 同じ行のセルが重ならない(縦に結合した分も含む)
const used = m.rows.map(() => []);
let overlap = 0;
m.rows.forEach((row, i) => row.cells.forEach(c => {
  for (let y = i; y < i + c.rs; y++) {
    if (used[y].some(u => u[0] < c.x1 && c.x0 < u[1])) overlap++;
    used[y].push([c.x0, c.x1]);
  }
}));
eq(overlap, 0, 'セルの重なり');

const pdf = Buffer.from(S.pdf(new Uint8Array([255, 216, 255, 217]), 10, 20)).toString('latin1');
const start = +/startxref\n(\d+)/.exec(pdf)[1];
eq([pdf.startsWith('%PDF-1.4'), pdf.slice(start, start + 4), pdf.includes('/MediaBox [0 0 595.28 841.89]')], [true, 'xref', true], 'PDFの形');
const offs = [...pdf.slice(start).matchAll(/(\d{10}) 00000 n/g)].map((x, i) => pdf.slice(+x[1], +x[1] + 7) === (i + 1) + ' 0 obj');
eq(offs, [true, true, true, true, true], 'PDFの位置');

const x = S.xlsx(m, '明細');
eq([x[0], x[1], x[2], x[3]], [80, 75, 3, 4], 'xlsxはzip');
if (process.argv[2]) require('fs').writeFileSync(process.argv[2], x);
console.log(ng ? ng + ' 件失敗' : 'OK ' + n + ' 件');
