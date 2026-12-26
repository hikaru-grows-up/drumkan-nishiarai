// 給与明細の計算(画面とテストで共通)。名前や時給はここに書かない。
// 時刻は「営業日の0時からの分」。25:00 は 1500。
(function (root) {
  var UNIT = 15, EARLY = [[300, 540], [1740, 1980]], NIGHT = [[1320, 1740]], OVER_AFTER = 480;
  var PREMIUM = { early: 100, night: 100 }, TAX_PCT = 10; // 消費税は基本給だけにかける

  function up(m) { return Math.ceil(m / UNIT) * UNIT; }
  function down(m) { return Math.floor(m / UNIT) * UNIT; }
  function overlap(a, b, c, d) { return Math.max(0, Math.min(b, d) - Math.max(a, c)); }
  function inWindows(start, end, breaks, windows) {
    var total = 0;
    windows.forEach(function (w) {
      var m = overlap(start, end, w[0], w[1]);
      (breaks || []).forEach(function (b) { m -= down(overlap(Math.max(b[0], start), Math.min(b[1], end), w[0], w[1])); });
      total += Math.max(0, m);
    });
    return total;
  }

  // 1日分。src: {in, out, breaks:[[s,e]]}(打刻)、ed: {in, out, brk, other, off}(直し)
  function day(src, ed) {
    src = src || {}; ed = ed || {};
    var has = function (k) { return ed[k] !== undefined && ed[k] !== null; };
    var r = { rawIn: has('in') ? ed['in'] : src['in'], rawOut: has('out') ? ed.out : src.out, start: null, end: null,
      brk: 0, work: 0, early: 0, night: 0, over: 0, other: has('other') ? ed.other : (src.other || 0), open: false };
    if (ed.off) { r.rawIn = r.rawOut = null; return r; }
    if (r.rawIn == null && r.rawOut == null) return r;
    if (r.rawIn == null || r.rawOut == null) { r.open = true; return r; } // 出勤か退勤が無い日は時間を数えない
    r.start = up(r.rawIn); r.end = Math.max(r.start, down(r.rawOut));
    var breaks = has('brk') ? [] : (src.breaks || []), sum = 0;
    breaks.forEach(function (b) { sum += overlap(b[0], b[1], r.start, r.end); });
    r.brk = Math.min(r.end - r.start, has('brk') ? ed.brk : down(sum)); // 打刻の休憩は15分未満を切り捨て
    r.work = r.end - r.start - r.brk;
    r.early = Math.min(r.work, inWindows(r.start, r.end, breaks, EARLY));
    r.night = Math.min(r.work, inWindows(r.start, r.end, breaks, NIGHT));
    r.over = Math.max(0, r.work - OVER_AFTER);
    return r;
  }

  function pay(min, rate) { return Math.floor(min * rate / 60); }

  // o: {dates:[...], days:{date:src}, edits:{rate, transport, adjust, memo, days:{date:ed}}, rate}
  function month(o) {
    var edits = o.edits || {}, ed = edits.days || {};
    var rate = edits.rate != null ? edits.rate : o.rate;
    var t = { work: 0, early: 0, night: 0, over: 0, other: 0, days: 0 };
    var rows = o.dates.map(function (d) {
      var r = day((o.days || {})[d], ed[d]);
      r.date = d; r.edited = !!ed[d];
      t.work += r.work; t.early += r.early; t.night += r.night; t.over += r.over; t.other += r.other;
      if (r.work > 0) t.days++;
      return r;
    });
    t.rate = rate;
    t.basePay = pay(t.work, rate);
    t.earlyPay = pay(t.early, PREMIUM.early);
    t.nightPay = pay(t.night, PREMIUM.night);
    t.overPay = 0; // 残業の割増は0円(時間だけ出す)
    t.transport = edits.transport || 0;
    t.adjust = edits.adjust || 0;
    t.total = t.basePay + t.earlyPay + t.nightPay + t.overPay + t.other + t.transport + t.adjust;
    t.tax = Math.floor(t.basePay * TAX_PCT / 100);
    t.totalWithTax = t.total + t.tax;
    return { rows: rows, total: t };
  }

  var api = { day: day, month: month };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PayrollCalc = api;
})(this);
