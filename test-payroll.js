// node test-payroll.js
const c = require('./payroll.js');
let n = 0, ng = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ng++; console.log('NG:', m, a, '!=', b); } };
const hm = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const d = (i, o, breaks) => ({ in: hm(i), out: hm(o), breaks: breaks || [] });

let r = c.day(d('10:26', '18:04', [[hm('13:00'), hm('14:00')]]));
eq([r.start, r.end, r.brk, r.work, r.night], [hm('10:30'), hm('18:00'), 60, 390, 0], '出社は切り上げ・退社は切り捨て');
r = c.day(d('22:02', '29:12'));
eq([r.work, r.night, r.early], [405, 405, 0], '深夜は22時〜29時');
r = c.day(d('20:59', '25:00'));
eq([r.work, r.night], [240, 180], '21:00-25:00 の深夜は3時間');
r = c.day(d('11:00', '22:30'));
eq([r.work, r.over, r.night], [690, 210, 30], '8時間を超えた分は残業時間');
r = c.day(d('21:00', '25:00', [[hm('23:00'), hm('23:30')]]));
eq([r.brk, r.work, r.night], [30, 210, 150], '深夜の休憩は深夜時間からも引く');
r = c.day(d('10:00', '15:00', [[hm('12:00'), hm('12:47')]]));
eq(r.brk, 60, '打刻の休憩は15分単位で切り上げ');
r = c.day(d('17:00', '25:00', [[hm('23:00'), hm('23:20')]]));
eq([r.brk, r.work, r.night], [30, 450, 150], '切り上げた休憩は深夜時間からも引く');
r = c.day({ in: hm('18:00') });
eq([r.open, r.work], [true, 0], '退勤が無い日は数えない');
eq(c.day(d('10:00', '15:00'), { out: hm('16:00'), brk: 60 }).work, 300, '直しは打刻より優先');
eq(c.day(d('10:00', '15:00'), { off: true }).work, 0, '出勤なしに直す');

// Drive の11月分の明細と同じ金額になる形(40時間30分、深夜39時間30分、時給1200)
const days = {}, dates = [];
for (let i = 1; i <= 10; i++) { dates.push('d' + i); days['d' + i] = i < 10 ? d('22:00', '26:00') : d('21:00', '25:30'); }
let m = c.month({ dates, days, rate: 1200 }).total;
eq([m.work, m.night, m.basePay, m.nightPay, m.tax, m.total, m.totalWithTax, m.days], [2430, 2370, 48600, 3950, 4860, 52550, 57410, 10], '消費税は基本給だけ');
m = c.month({ dates: ['a'], days: { a: d('10:00', '14:00') }, rate: 1200, edits: { rate: 1500, transport: 500, adjust: -100, days: { a: { other: 300 } } } }).total;
eq([m.rate, m.basePay, m.other, m.total, m.totalWithTax], [1500, 6000, 300, 6700, 7300], '時給・交通費・調整・手当の直し');
// 祝日(2026年と2027年の一部)
const hol = ['2026/01/12', '2026/03/20', '2026/05/06', '2026/09/22', '2026/09/23', '2026/10/12', '2027/03/21', '2027/03/22'];
const work = ['2026/01/05', '2026/05/07', '2026/10/13', '2026/10/19', '2026/12/28', '2027/03/23'];
eq([hol.map(c.holiday), work.map(c.holiday)], [hol.map(() => true), work.map(() => false)], '祝日');
console.log(ng ? ng + ' 件失敗' : 'OK ' + n + ' 件');
