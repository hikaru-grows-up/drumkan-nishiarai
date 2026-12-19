/* ログイン処理。確認・ロック・トークン発行はすべてGAS側(gas/Code.gs)で行う。
 * ここでは、入力をGASへ送り、返ってきたトークンをこのタブ(sessionStorage)に預かるだけ。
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

  // 戻り値: Promise<{ok:true, session} | {ok:false, msg}>
  function login(email, password) {
    if (!email || !password) return Promise.resolve({ ok: false, msg: 'Gmailとパスワードを入れてください。' });
    return call('auth.login', { email: email, password: password }).then(function (r) {
      if (!r.ok) return { ok: false, msg: r.message || 'ログインできませんでした。' };
      var d = r.data;
      // 管理者かどうかは、GAS側の名簿の「権限」で決まる(ここでは受け取るだけ)
      var s = { id: ids.fromGas(d.id), gasId: d.id, name: d.name,
        role: d.role === 'admin' ? 'admin' : (d.role === 'tablet' ? 'tablet' : 'user'), exp: d.exp, token: d.token };
      sessionStorage.setItem(SKEY, JSON.stringify(s));
      return { ok: true, session: s };
    });
  }
  function session() {
    var s; try { s = JSON.parse(sessionStorage.getItem(SKEY)); } catch (e) {}
    if (!s || s.exp < Date.now()) { sessionStorage.removeItem(SKEY); return null; }
    return s;
  }
  // 画面側のID('2')と名簿のID('S002')の変換(暫定)
  var ids = {
    toGas: function (x) { x = String(x); return /^S\d+$/.test(x) ? x : 'S' + ('000' + x).slice(-3); },
    fromGas: function (x) { return String(parseInt(String(x).replace(/\D/g, ''), 10)); }
  };
  // 作業用コピー(ShiftData)は、ログアウトで消す。共用の端末にスタッフの希望を残さない。
  function logout() { sessionStorage.removeItem(SKEY); if (root.ShiftData && root.ShiftData.clearLocal) root.ShiftData.clearLocal(); }
  // サーバーの返事が「ログインが切れた/権限がない」なら、ログイン画面に戻す。戻したら true。
  function expired(r) {
    if (r && !r.ok && (r.error === 'unauthorized')) { logout(); location.replace(URLS.login); return true; }
    return false;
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
    call('auth.me', {}, s.token).then(function (r) {
      if (!r.ok && (r.error === 'unauthorized' || r.error === 'forbidden')) { logout(); location.replace(URLS.login); }
    });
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
  root.Auth = { urls: URLS, home: home, setStaff: setStaff, ids: ids, expired: expired, login: login, session: session, logout: logout, guard: guard, call: call, USERS: USERS, LUNCH_BACKUP: LUNCH_BACKUP };
})(this);
