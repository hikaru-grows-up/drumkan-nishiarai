/* シフト提出データと判定の共通処理。
 * 正本はGAS側のスプレッドシート。ここのlocalStorageは「いま開いている期間の作業用コピー」で、
 * 画面を開くたびにサーバーから読み直し(importPeriod)、変えたらサーバーへ送る(exportPeriod)。ログアウトで消す(clearLocal)。
 * 時刻はすべて「0時からの分」の整数で持つ。25:00(翌1時)=1500。 */
(function (root) {
  var DKEY = 'drum-shift-sub-v3', FKEY = 'drum-shift-fix-v4', RKEY = 'drum-shift-rules-v1';
  var PRESETS = [ // かんたん入力用(自由記入もできる)
    { s: 660, e: 1080 }, { s: 1080, e: 1260 }, { s: 1080, e: 1320 },
    { s: 1260, e: 1440 }, { s: 1320, e: 1620 }, { s: 1440, e: 1620 }
  ];
  var DEFAULT_RULES = {
    closeNormal: 1500,   // 通常の閉店 25:00(翌1時)
    closeFriSat: 1620,   // 金・土の閉店 27:00(翌3時)
    lunchBefore: 1080,   // この時刻より前に始まる人を「昼の担当」とみなす 18:00
    overlapWarn: true,   // ワンオペ前提: 時間が重なる日は「要確認」にする
    gapWarn: true,       // 営業時間内に誰もいない空き時間がある日も「要確認」にする
    openAt: 660,         // 開店時刻 11:00(空き時間の判定の始まり。設定で変更)
    special: {}          // 特別な日(祝日など)の閉店 {'2027-01-01':1620}
  };

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function fmt(m) { return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
  function fmtRange(s, e) { return fmt(s) + '〜' + fmt(e); }
  // 紙のシフト表用の短い書き方: 18:00→「18」、21:30→「21.5」(25時=翌1時もそのまま)
  function fmtShort(m) { return String(Math.round(m / 60 * 100) / 100); }
  function fmtRangeShort(s, e) { return fmtShort(s) + '-' + fmtShort(e); }
  // 自由記入を分に変換。「18」「18:30」「18時30分」「21.5」「２５」などを受け付ける。0:00〜30:00まで。
  function parseTime(t) {
    if (t == null) return null;
    t = String(t).trim().replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/[：]/g, ':').replace(/[．]/g, '.');
    var m, v = null;
    if ((m = /^(\d{1,2})(?:\.(\d+))?$/.exec(t))) v = Math.round((+m[1] + (m[2] ? parseFloat('0.' + m[2]) : 0)) * 60);
    else if ((m = /^(\d{1,2})\s*[:時]\s*(\d{1,2})?\s*分?$/.exec(t))) { if (m[2] && +m[2] > 59) return null; v = +m[1] * 60 + (m[2] ? +m[2] : 0); }
    if (v == null || v < 0 || v > 1800) return null;
    return v;
  }

  function get(k, d) { try { var r = JSON.parse(localStorage.getItem(k)); return r == null ? d : r; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function key(ym, half) { return ym + '#' + half; }
  function period(ym, half) {
    var y = +ym.slice(0, 4), m = +ym.slice(5, 7), last = new Date(y, m, 0).getDate();
    return half === '1' ? { from: 1, to: 15 } : { from: 16, to: last };
  }
  function defaultPeriod() { // 今日が1〜15日なら当月後半、16日以降なら翌月前半
    var d = new Date(), y = d.getFullYear(), m = d.getMonth() + 1;
    if (d.getDate() <= 15) return { ym: y + '-' + pad(m), half: '2' };
    m += 1; if (m > 12) { m = 1; y += 1; }
    return { ym: y + '-' + pad(m), half: '1' };
  }
  function weekday(ym, day) { return new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, day).getDay(); }
  function wd(ym, day) { return '日月火水木金土'.charAt(weekday(ym, day)); }

  // 提出(希望): days[日] = [{s,e},...]。同じ人・同じ期間の再提出は上書き(最新だけ有効)
  function submit(ym, half, id, name, days) {
    var o = get(DKEY, {}), k = key(ym, half); o[k] = o[k] || {};
    o[k][id] = { name: name, days: days, at: Date.now() }; put(DKEY, o);
  }
  function getSub(ym, half, id) { var o = get(DKEY, {}), k = key(ym, half); return o[k] && o[k][id] || null; }
  function list(ym, half) { return get(DKEY, {})[key(ym, half)] || {}; }

  // シフト(画面に出ているもの): st = { days: {日: [{id,s,e,ws,we,x}]}, synced: {人: 取り込んだ提出の時刻} }
  //  ws/we = スタッフの元の希望(希望のない追加は無し)。x=true は管理者が外したもの。
  //  提出された希望は、そのまま全部シフトに載る。再提出されたら、その人の分は新しい希望で丸ごと置き換える。
  function syncShift(st, subs) {
    st = st || {}; st.days = st.days || {}; st.synced = st.synced || {};
    Object.keys(subs).forEach(function (id) {
      var sb = subs[id];
      if (st.synced[id] === sb.at) return;
      Object.keys(st.days).forEach(function (d) {
        st.days[d] = st.days[d].filter(function (x) { return x.id !== id; });
        if (!st.days[d].length) delete st.days[d];
      });
      Object.keys(sb.days || {}).forEach(function (d) {
        (sb.days[d] || []).forEach(function (r) { (st.days[d] = st.days[d] || []).push({ id: id, s: r.s, e: r.e, ws: r.s, we: r.e, x: false }); });
      });
      st.synced[id] = sb.at;
    });
    return st;
  }
  // 昼の自動補充: 昼(18時前に始まる人)に誰もいない日は、sub(提出しない方)を自動で入れる。
  // main(主担当)でも、ほかの誰でも、昼に入っていれば sub は要らない。
  // 自動のシフトは auto:true。昼に誰かが入った(再提出など)ら、手を付けていない自動分は消える。
  function applyBackup(st, from, to, rb, lunchS, lunchE) {
    if (!rb) return st;
    for (var d = from; d <= to; d++) {
      var list = st.days[d] || [];
      var mainOn = list.some(function (x) { return x.id !== rb.sub && !x.x && x.s < lunchE; });
      var subAny = list.some(function (x) { return x.id === rb.sub; });
      if (mainOn) {
        var keep = list.filter(function (x) { return !(x.auto && !x.x && x.s === lunchS && x.e === lunchE); });
        if (keep.length !== list.length) { if (keep.length) st.days[d] = keep; else delete st.days[d]; }
      } else if (!subAny) {
        (st.days[d] = st.days[d] || []).push({ id: rb.sub, s: lunchS, e: lunchE, ws: lunchS, we: lunchE, x: false, auto: true });
      }
    }
    return st;
  }
  // 状態: 'wish'=希望どおり / 'auto'=自動で入った / 'chg'=管理者が時刻を変えた / 'add'=希望のない追加 / 'off'=外した
  function entryStatus(x) {
    if (x.ws == null) return 'add';
    if (x.x) return 'off';
    if (x.auto) return (x.s === x.ws && x.e === x.we) ? 'auto' : 'chg';
    return (x.s === x.ws && x.e === x.we) ? 'wish' : 'chg';
  }
  function active(list) { return (list || []).filter(function (x) { return !x.x; }); }
  function getShift(ym, half, rb) {
    var o = get(FKEY, {}), k = key(ym, half), st = syncShift(o[k], list(ym, half)), pr = period(ym, half);
    applyBackup(st, pr.from, pr.to, rb, 660, 1080);
    o[k] = st; put(FKEY, o); return st;
  }
  // その期間の提出・シフト・了承をすべて消す(デモの入れ直し用)
  function clearPeriod(ym, half) {
    var k = key(ym, half);
    [DKEY, FKEY, AKEY].forEach(function (kk) { var o = get(kk, {}); delete o[k]; put(kk, o); });
  }
  // ---- サーバーとの受け渡し ----
  // 画面側のスタッフIDと、サーバー(名簿)のIDの変換。画面のIDを名簿のIDにそろえたら、この変換は不要になる。
  var ids = { toGas: function (x) { return x; }, fromGas: function (x) { return x; } };
  function copyEntry(x) { var y = {}; Object.keys(x).forEach(function (k) { y[k] = x[k]; }); return y; }
  function mapShift(st, f) {
    var o = { days: {}, synced: {} };
    Object.keys(st.days || {}).forEach(function (d) { o.days[d] = st.days[d].map(function (x) { var y = copyEntry(x); y.id = f(x.id); return y; }); });
    Object.keys(st.synced || {}).forEach(function (id) { o.synced[f(id)] = st.synced[id]; });
    return o;
  }
  // GASの shift.load の返事を、この期間の作業用コピーとして入れる(前のコピーは捨てる)
  function importPeriod(ym, half, p) {
    var k = key(ym, half), f = api.ids.fromGas, subs = {}, o;
    Object.keys(p.subs || {}).forEach(function (id) { var s = p.subs[id]; subs[f(id)] = { name: s.name, days: s.days, at: s.at }; });
    o = get(DKEY, {}); o[k] = subs; put(DKEY, o);
    o = get(FKEY, {}); if (p.shift) o[k] = mapShift(p.shift, f); else delete o[k]; put(FKEY, o);
    o = get(AKEY, {}); o[k] = p.ack || {}; put(AKEY, o);
    if (p.rules) put(RKEY, p.rules);
  }
  // 保存用: いまのシフトと了承を、サーバーのIDに直して返す
  function exportPeriod(ym, half) {
    var k = key(ym, half), st = get(FKEY, {})[k] || { days: {}, synced: {} };
    return { shift: mapShift(st, api.ids.toGas), ack: get(AKEY, {})[k] || {} };
  }
  function clearLocal() { [DKEY, FKEY, AKEY, RKEY].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} }); }

  function saveShift(ym, half, st) { var o = get(FKEY, {}); o[key(ym, half)] = st; put(FKEY, o); }

  function getRules() {
    var r = get(RKEY, {}), o = {};
    Object.keys(DEFAULT_RULES).forEach(function (k) { o[k] = r[k] != null ? r[k] : DEFAULT_RULES[k]; });
    return o;
  }
  function saveRules(r) { put(RKEY, r); }

  // その日の閉店時刻: 特別な日 > 金・土 > 通常
  function closeFor(ym, day, rules) {
    var ds = ym + '-' + pad(day);
    if (rules.special && rules.special[ds] != null) return rules.special[ds];
    var w = weekday(ym, day);
    return (w === 5 || w === 6) ? rules.closeFriSat : rules.closeNormal;
  }
  // 判定(OK条件): ①昼の担当がいる ②閉店時刻ちょうどに終わる人がいる
  // 重なり(要確認): ワンオペなので、同じ時間帯に2人以上いたら知らせる。ちょうど交代(22:00終了と22:00開始)は重なりではない。
  function judge(entries, close, rules) {
    var bad = [], ppl = {}, overlaps = [], gaps = [], lunchOver = [];
    entries.forEach(function (x) { ppl[x.id] = 1; });
    if (!entries.some(function (x) { return x.s < rules.lunchBefore; })) bad.push('昼の担当なし');
    if (!entries.some(function (x) { return x.e === close; })) bad.push('閉店(' + fmt(close) + ')まで届かない');
    // 重なり: 昼(開店〜lunchBefore)に2人いたら NG(ワンオペなので了承できない)。昼より後の重なりは「要確認」(了承できる)。
    for (var i = 0; i < entries.length; i++) for (var j = i + 1; j < entries.length; j++) {
      var s = Math.max(entries[i].s, entries[j].s), e = Math.min(entries[i].e, entries[j].e);
      if (s >= e) continue;
      var le = Math.min(e, rules.lunchBefore), ns = Math.max(s, rules.lunchBefore);
      if (s < le) lunchOver.push({ a: entries[i].id, b: entries[j].id, s: s, e: le });
      if (ns < e && rules.overlapWarn !== false) overlaps.push({ a: entries[i].id, b: entries[j].id, s: ns, e: e });
    }
    if (lunchOver.length) bad.push('昼に2人以上います');
    // 空き時間: 開店〜閉店のあいだで、誰も入っていない時間帯(シフトが1人以上ある日だけ見る)
    if (rules.gapWarn !== false && entries.length) {
      var cur = rules.openAt, sorted = entries.slice().sort(function (a, b) { return a.s - b.s; });
      sorted.forEach(function (x) { if (x.s > cur && cur < close) gaps.push({ s: cur, e: Math.min(x.s, close) }); if (x.e > cur) cur = x.e; });
      if (cur < close) gaps.push({ s: cur, e: close });
    }
    return { n: Object.keys(ppl).length, bad: bad, overlaps: overlaps, lunchOver: lunchOver, gaps: gaps, ok: bad.length === 0 };
  }
  // 「重なりを了承」は、その日のシフト内容と結びつけて覚える。内容を変えたら、もう一度確認が必要になる。
  var AKEY = 'drum-shift-ack-v2';
  function signature(entries) { return entries.map(function (x) { return x.id + ':' + x.s + '-' + x.e; }).sort().join(','); }
  function getAck(ym, half) { return get(AKEY, {})[key(ym, half)] || {}; }
  function saveAck(ym, half, ack) { var o = get(AKEY, {}); o[key(ym, half)] = ack; put(AKEY, o); }
  // PDFのファイル名はシステムが決める(オーナーが自由に付けない)
  // これまでのシフト表のファイル名に合わせる(例: 202612前半シフト表)
  function pdfName(ym, half) {
    return 'シフト_' + ym.slice(0, 4) + ym.slice(5, 7) + '_' + (half === '1' ? '前半' : '後半');
  }

  var api = { ids: ids, importPeriod: importPeriod, exportPeriod: exportPeriod, clearLocal: clearLocal, PRESETS: PRESETS, DEFAULT_RULES: DEFAULT_RULES, pad: pad, fmt: fmt, fmtRange: fmtRange, fmtShort: fmtShort, fmtRangeShort: fmtRangeShort, parseTime: parseTime,
    period: period, defaultPeriod: defaultPeriod, weekday: weekday, wd: wd, submit: submit, get: getSub, list: list,
    clearPeriod: clearPeriod, getShift: getShift, saveShift: saveShift, syncShift: syncShift, applyBackup: applyBackup, entryStatus: entryStatus, active: active, getRules: getRules, saveRules: saveRules, closeFor: closeFor, judge: judge, pdfName: pdfName,
    signature: signature, getAck: getAck, saveAck: saveAck };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ShiftData = api;
})(this);
