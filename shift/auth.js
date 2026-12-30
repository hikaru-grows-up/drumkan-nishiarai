/* ログイン処理。確認・ロック・トークン発行はすべてGAS側(gas/Code.gs)で行う。
 * ここでは、入力をGASへ送り、返ってきたトークンを預かるだけ。
 * 預け先は、管理者とスタッフはこのタブ(sessionStorage)、店舗タブレットは端末(localStorage)。
 * タブレットはアプリを閉じてもログインしたままで、使っているあいだは期限が延びる。
 *
 * 【暫定】シフトの提出データはまだブラウザ内のダミー保存。そのため session.id は
 * 旧画面と同じ番号('S002' → '2')にしてある。シフトをGAS側に移すときに外す。 */
(function (root) {
  var SKEY = 'drum-session-v2';
  // auth.js の置き場所を基準に、ログイン画面・管理者トップ・シフト提出の場所を決める。
  // (どのフォルダのページから呼んでも、同じ場所に飛べる)
  var BASE = (document.currentScript && document.currentScript.src) || location.href;
  var URLS = { login: new URL('index.html', BASE).href, top: new URL('../index.html', BASE).href, submit: new URL('submit.html', BASE).href, tablet: new URL('../tablet.html', BASE).href };
  function home(role) { return role === 'admin' ? URLS.top : (role === 'tablet' ? URLS.tablet : URLS.submit); }
  // お店の名簿は staff.local.js(このPCだけ)にある。無ければダミー名簿で動く。
  var L = root.STAFF_LOCAL;
  var base = L ? L.users : [
    { id: '1', name: '山田', noSubmit: true }, { id: '2', name: '佐藤' }, { id: '3', name: '鈴木' },
    { id: '4', name: '高橋' }, { id: '5', name: '田中' }, { id: '6', name: '伊藤' }
  ];
  var USERS = base.map(function (u) { return { id: u.id, name: u.name, admin: false, noSubmit: !!u.noSubmit }; });
  var LUNCH_BACKUP = L ? L.lunchBackup : { main: '2', sub: '1' };

  function url() { return (root.APP_CONFIG || {}).GAS_URL || ''; }
  // GASを呼ぶ。text/plain で送ると、ブラウザの事前確認(CORS preflight)が要らない。
  function call(action, data, token) {
    if (!url()) return Promise.reject(new Error('接続先(config.js)が未設定です'));
    return fetch(url(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: action, data: data || {}, token: token || undefined }) })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'network', message: '通信できませんでした。電波やWi-Fiを確認してください。' }; });
  }

  /* ===== 端末のキャッシュ(画面を先に出す) =====
   * swr: 前回の結果があれば先に cb へ渡し、そのあとサーバーの最新で cb をもう一度呼ぶ。
   * 保存先は localStorage(店舗タブレットの端末内だけ)。ログアウトで消す。
   * cb(結果, {cached, age, t}) : t = その結果を取った時刻(端末の時計) */
  var CK = 'drum-cache-v1:', QK = 'drum-queue-v1';
  function ckey(action, data) { var s = session(); return CK + (s ? s.gasId : '') + ':' + action + ':' + JSON.stringify(data || {}); }
  function cacheGet(action, data) {
    try { var o = JSON.parse(localStorage.getItem(ckey(action, data))); return o && o.d !== undefined ? o : null; } catch (e) { return null; }
  }
  function cachePut(action, data, d) { try { localStorage.setItem(ckey(action, data), JSON.stringify({ t: Date.now(), d: d })); } catch (e) {} }
  function cacheClear() {
    try {
      var del = [];
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(CK) === 0) del.push(k); }
      del.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
  }
  function swr(action, data, token, cb, opt) {
    if (!(opt && opt.skipCached)) {
      var c = cacheGet(action, data);
      if (c) cb({ ok: true, data: c.d }, { cached: true, age: Date.now() - c.t, t: c.t });
    }
    return call(action, data, token).then(function (r) {
      if (r && r.ok) cachePut(action, data, r.data);
      cb(r, { cached: false, age: 0, t: Date.now() });
      return r;
    });
  }

  /* ===== 裏で送る(先に画面を更新して、あとから送る) =====
   * send: 送る内容を端末に控えてから、順番にGASへ送る。通信できなければ控えを残して再送する。
   * 送る内容には requestId を付けること(再送しても二重に記録されない)。
   * h.ok(data) / h.err(結果) は、この画面が開いているあいだだけ呼ばれる。 */
  var queue = [], cbs = {}, running = false, inflight = null, listeners = [], RETRY_MS = 5000;
  try { queue = JSON.parse(localStorage.getItem(QK)) || []; } catch (e) { queue = []; }
  function qsave() { try { localStorage.setItem(QK, JSON.stringify(queue)); } catch (e) {} }
  function notify() { listeners.forEach(function (f) { try { f(queue.length); } catch (e) {} }); }
  function onQueue(f) { listeners.push(f); }
  function pending() { return queue.length; }
  function run() {
    if (running || !queue.length) return;
    var s = session(); if (!s) return;
    running = true; var it = queue[0]; inflight = it.id;
    call(it.action, it.data, s.token).then(function (r) {
      running = false; inflight = null;
      if (!r.ok && r.error === 'network') { notify(); setTimeout(run, RETRY_MS); return; }
      if (!r.ok && r.error === 'unauthorized') { expired(r); return; } // ログインし直すと、残りは自動で送られる
      queue.shift(); qsave();
      var h = cbs[it.id] || {}; delete cbs[it.id];
      try { if (r.ok) { if (h.ok) h.ok(r.data); } else if (h.err) h.err(r); } catch (e) {}
      notify(); run();
    });
  }
  function send(action, data, h) {
    var id = 'q' + Date.now() + Math.random().toString(36).slice(2, 7);
    queue.push({ id: id, action: action, data: data }); cbs[id] = h || {}; qsave(); notify(); run();
    return id;
  }
  // まだ送っていない分だけ取り消せる(送信中なら false)
  function cancel(id) {
    if (inflight === id) return false;
    for (var i = 0; i < queue.length; i++) if (queue[i].id === id) { queue.splice(i, 1); delete cbs[id]; qsave(); notify(); return true; }
    return false;
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('online', run);
    setTimeout(run, 0); // 前回送れなかった分があれば、ここで再送する
  }

  // 戻り値: Promise<{ok:true, session} | {ok:false, msg}>
  function login(email, password) {
    if (!email || !password) return Promise.resolve({ ok: false, msg: 'Gmailとパスワードを入れてください。' });
    return call('auth.login', { email: email, password: password }).then(accept);
  }
  // Googleでログイン。credential は Google が発行したIDトークン(確認はGAS側で行う)
  function loginGoogle(credential) {
    return call('auth.google', { credential: credential }).then(accept);
  }
  function accept(r) {
    if (!r.ok) return { ok: false, msg: r.message || 'ログインできませんでした。' };
    var d = r.data;
    // 管理者かどうかは、GAS側の名簿の「権限」で決まる(ここでは受け取るだけ)
    var s = { id: ids.fromGas(d.id), gasId: d.id, name: d.name,
      role: d.role === 'admin' ? 'admin' : (d.role === 'tablet' ? 'tablet' : 'user'), exp: d.exp, token: d.token };
    drop(); // 前の人の分を残さない
    keep(s);
    return { ok: true, session: s };
  }
  function keep(s) { (s.role === 'tablet' ? localStorage : sessionStorage).setItem(SKEY, JSON.stringify(s)); }
  function drop() { sessionStorage.removeItem(SKEY); localStorage.removeItem(SKEY); }
  function read(store) {
    var s; try { s = JSON.parse(store.getItem(SKEY)); } catch (e) {}
    if (s && s.exp >= Date.now()) return s;
    store.removeItem(SKEY); return null;
  }
  function session() {
    var s = read(sessionStorage); if (s) return s;
    s = read(localStorage); // 端末に残すのはタブレットだけ
    return s && s.role === 'tablet' ? s : null;
  }
  // 画面側のID('2')と名簿のID('S002')の変換(暫定)
  var ids = {
    toGas: function (x) { x = String(x); return /^S\d+$/.test(x) ? x : 'S' + ('000' + x).slice(-3); },
    fromGas: function (x) { return String(parseInt(String(x).replace(/\D/g, ''), 10)); }
  };
  // 作業用コピー(ShiftData)は、ログアウトで消す。共用の端末にスタッフの希望を残さない。
  function logout() { drop(); cacheClear(); if (root.ShiftData && root.ShiftData.clearLocal) root.ShiftData.clearLocal(); }
  // サーバーの返事が「ログインが切れた/権限がない」なら、ログイン画面に戻す。戻したら true。
  function expired(r) {
    if (r && !r.ok && (r.error === 'unauthorized')) { logout(); location.replace(URLS.login); return true; }
    return false;
  }
  var RENEW_MS = 12 * 3600 * 1000;
  // サーバーにログインの確認をする。新しいトークンが返ったら(タブレットだけ)差し替える。
  function check(s) {
    call('auth.me', {}, s.token).then(function (r) {
      if (!r.ok) { if (r.error === 'unauthorized' || r.error === 'forbidden') { logout(); location.replace(URLS.login); } return; }
      var now = session(); // 返事を待つ間にログアウト・入れ替えがあったら何もしない
      if (r.data && r.data.token && s.role === 'tablet' && now && now.gasId === s.gasId) {
        s.token = r.data.token; s.exp = r.data.exp; keep(s); // 画面が持っている s もそのまま新しくなる
      }
    });
  }
  // 画面の入口で呼ぶ。条件を満たさなければログインへ戻す。
  // 見た目の判定だけでなく、サーバー(auth.me)にも確認し、無効にされた人はその場で戻す。
  function guard(role) {
    var s = session();
    if (!s) { location.replace(URLS.login); return null; }
    // 管理者ページを権限のない人が開いたら、その人の入口(シフト提出)へ戻す
    if (role === 'admin' && s.role !== 'admin') { location.replace(home(s.role)); return null; }
    // 店舗タブレットの画面は、タブレットと管理者だけ
    if (role === 'tablet' && s.role === 'user') { location.replace(home(s.role)); return null; }
    // シフト提出は店舗タブレットでは使えない
    if (role === 'user' && s.role === 'tablet') { location.replace(home(s.role)); return null; }
    check(s);
    // タブレットは画面を開いたままにするので、ときどき確認して期限を延ばす
    if (s.role === 'tablet') setInterval(function () { check(s); }, RENEW_MS);
    return s;
  }
  // サーバーから受け取ったスタッフ一覧(名簿)と昼の自動補充の設定を、画面の形に直して入れる。
  // 一覧にはID・名前・提出不要・有効だけが入る(Gmailやパスワードは来ない)。
  function setStaff(list, lb) {
    if (!list) return;
    root.Auth.USERS = (list || []).map(function (u) {
      return { id: ids.fromGas(u.id), name: u.name, admin: false, noSubmit: !!u.noSubmit, active: u.active !== false };
    });
    if (lb && lb.main && lb.sub) root.Auth.LUNCH_BACKUP = { main: ids.fromGas(lb.main), sub: ids.fromGas(lb.sub) };
  }
  root.Auth = { urls: URLS, home: home, setStaff: setStaff, ids: ids, expired: expired, login: login, loginGoogle: loginGoogle, session: session, logout: logout, guard: guard, call: call,
    swr: swr, cacheGet: cacheGet, cachePut: cachePut, send: send, cancel: cancel, pending: pending, onQueue: onQueue, USERS: USERS, LUNCH_BACKUP: LUNCH_BACKUP };
})(this);
