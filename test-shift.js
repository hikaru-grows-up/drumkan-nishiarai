// 実行: node test-shift.js  (時刻の読み取りと、シフトのOK判定の試験)
var D = require('./shift/shiftdata.js');
var assert = require('assert'), n = 0;
function eq(a, b, m) { assert.deepStrictEqual(a, b, m); n++; }

// 自由記入の読み取り
eq(D.parseTime('18'), 1080); eq(D.parseTime('25'), 1500); eq(D.parseTime('21.5'), 1290);
eq(D.parseTime('21:30'), 1290); eq(D.parseTime('21時30分'), 1290); eq(D.parseTime('２５'), 1500);
eq(D.parseTime('9時'), 540); eq(D.parseTime('0'), 0); eq(D.parseTime('30'), 1800);
eq(D.parseTime('31'), null); eq(D.parseTime('abc'), null); eq(D.parseTime(''), null); eq(D.parseTime('18:75'), null);
eq(D.fmt(1500), '25:00'); eq(D.fmt(1290), '21:30'); eq(D.fmtRange(660, 1080), '11:00〜18:00');

// 閉店時刻: 通常25、金・土27、特別な日は上書き
var R = JSON.parse(JSON.stringify(D.DEFAULT_RULES));
eq(D.closeFor('2027-01', 1, R), 1620, '2027/1/1は金曜');   // 金
eq(D.closeFor('2027-01', 2, R), 1620, '土曜');
eq(D.closeFor('2027-01', 3, R), 1500, '日曜');
eq(D.closeFor('2027-01', 4, R), 1500, '月曜');
R.special['2027-01-04'] = 1620;
eq(D.closeFor('2027-01', 4, R), 1620, '特別な日の上書き');
R = JSON.parse(JSON.stringify(D.DEFAULT_RULES));

// 判定: 昼の担当(18時より前に開始)がいて、閉店時刻ちょうどに終わる人がいればOK
var ok = [{ id: '1', s: 660, e: 1080 }, { id: '2', s: 1080, e: 1320 }, { id: '3', s: 1320, e: 1500 }];
eq(D.judge(ok, 1500, R).ok, true, '平日OK');
eq(D.judge(ok, 1620, R).bad, ['閉店(27:00)まで届かない'], '金土なのに25時終わり');
eq(D.judge(ok.slice(1), 1500, R).bad, ['昼の担当なし']);
eq(D.judge([], 1500, R).bad, ['昼の担当なし', '閉店(25:00)まで届かない']);
eq(D.judge([{ id: '1', s: 660, e: 1020 }], 1620, R).bad, ['閉店(27:00)まで届かない'], '昼の人が17時終わりだけ');
eq(D.judge(ok, 1500, R).n, 3);
// 設定変更: 昼の基準を変える
R.lunchBefore = 600;
eq(D.judge(ok, 1500, R).bad, ['昼の担当なし'], '10時より前開始に変更すると昼なし');
// --- ワンオペ: 重なりは「要確認」(NGとは別に数える) ---
R = JSON.parse(JSON.stringify(D.DEFAULT_RULES));
eq(D.judge(ok, 1500, R).overlaps, [], '交代ぴったり(18:00終了→18:00開始)は重なりではない');
var ov = [{ id: '1', s: 660, e: 1080 }, { id: '2', s: 1020, e: 1320 }, { id: '3', s: 1320, e: 1500 }];
eq(D.judge(ov, 1500, R).lunchOver, [{ a: '1', b: '2', s: 1020, e: 1080 }], '昼(17:00〜18:00)に2人はNG');
eq(D.judge(ov, 1500, R).ok, false, '昼に2人いたらNG');
var ev = [{ id: '1', s: 660, e: 1080 }, { id: '2', s: 1080, e: 1320 }, { id: '3', s: 1260, e: 1500 }];
eq(D.judge(ev, 1500, R).overlaps, [{ a: '2', b: '3', s: 1260, e: 1320 }], '夜の重なりは要確認');
eq(D.judge(ev, 1500, R).ok, true, '夜の重なりだけならNGではない');
var dup = [{ id: '1', s: 660, e: 1080 }, { id: '2', s: 660, e: 1500 }];
eq(D.judge(dup, 1500, R).lunchOver.length, 1, '同じ時間(昼)にふたり');
var dupN = [{ id: '1', s: 660, e: 1080 }, { id: '2', s: 1080, e: 1500 }, { id: '3', s: 1080, e: 1500 }];
eq(D.judge(dupN, 1500, R).overlaps.length, 1, '夜にふたり');
R.overlapWarn = false;
eq(D.judge(dupN, 1500, R).overlaps, [], '設定で夜の重なりチェックを切れる');
eq(D.judge(dup, 1500, R).lunchOver.length, 1, '昼の2人は設定で切れない');
// 了承は、確定内容が同じときだけ有効
eq(D.signature(ov), D.signature(ov.slice().reverse()), '並び順が違っても同じ内容');
eq(D.signature(ov) === D.signature(ov.slice(0, 2)), false, '内容が変わったら別物');
// --- 空き時間(開店11:00〜閉店)---
R = JSON.parse(JSON.stringify(D.DEFAULT_RULES));
var full=[{id:'1',s:660,e:1080},{id:'2',s:1080,e:1320},{id:'3',s:1320,e:1500}];
eq(D.judge(full,1500,R).gaps,[],'隙間なし');
var hole=[{id:'1',s:660,e:1080},{id:'2',s:1140,e:1500}];
eq(D.judge(hole,1500,R).gaps,[{s:1080,e:1140}],'18:00〜19:00が空く');
eq(D.judge([{id:'1',s:720,e:1500}],1500,R).gaps,[{s:660,e:720}],'開店直後が空く');
eq(D.judge([{id:'1',s:660,e:1320}],1500,R).gaps,[{s:1320,e:1500}],'終わりが空く');
eq(D.judge([],1500,R).gaps,[],'確定なしの日は見ない');
eq(D.judge(hole,1500,R).ok,true,'空きだけならNGではない');
R.gapWarn=false; eq(D.judge(hole,1500,R).gaps,[],'設定で切れる');
// --- 希望が全部シフトに載る / 再提出で置き換わる / 手直しの区別 ---
var subs={'1':{at:100,days:{'3':[{s:660,e:1080}],'4':[{s:660,e:1080}]}},'2':{at:100,days:{'3':[{s:1080,e:1500}]}}};
var st=D.syncShift(null,subs);
eq(st.days['3'].length,2,'希望が全部載る'); eq(st.days['4'].length,1);
eq(st.days['3'].map(D.entryStatus),['wish','wish'],'最初は全部 希望どおり');
st.days['3'][0].e=1020; eq(D.entryStatus(st.days['3'][0]),'chg','時刻を変えた');
st.days['3'][1].x=true; eq(D.entryStatus(st.days['3'][1]),'off','外した'); eq(D.active(st.days['3']).length,1,'外したものは判定に入らない');
st.days['3'].push({id:'6',s:1080,e:1320,x:false}); eq(D.entryStatus(st.days['3'][2]),'add','希望のない追加');
D.syncShift(st,subs); eq(st.days['3'][0].e,1020,'再提出がなければ手直しは残る');
var subs2={'1':{at:200,days:{'3':[{s:720,e:1200}]}},'2':subs['2']};
D.syncShift(st,subs2);
eq(st.days['3'].filter(function(x){return x.id==='1'}).map(function(x){return x.s+'-'+x.e+D.entryStatus(x)}),['720-1200wish'],'再提出で新しい希望に置き換え');
eq(st.days['4']===undefined,true,'再提出で消えた日はなくなる');
eq(st.days['3'].filter(function(x){return x.id==='6'}).length,1,'希望のない他の人の追加は残る');
eq(st.days['3'].filter(function(x){return x.id==='2'})[0].x,true,'再提出していない人の手直しは残る');
// --- 昼の自動補充(main不在の日だけ sub が昼に入る)---
var rb={main:'2',sub:'1'};
var sA={days:{'3':[{id:'2',s:660,e:1080,ws:660,we:1080,x:false}],'4':[{id:'5',s:1080,e:1320,ws:1080,we:1320,x:false}]},synced:{}};
D.applyBackup(sA,3,5,rb,660,1080);
eq(sA.days['3'].length,1,'main がいる日は補充しない');
eq(sA.days['4'].filter(function(x){return x.id==='1'}).map(function(x){return D.entryStatus(x)+x.s+'-'+x.e}),['auto660-1080'],'main がいない日は自動で昼に入る');
eq(sA.days['5'].length,1,'誰も希望がない日も昼は自動');
eq(D.judge(D.active(sA.days['5']),1500,D.DEFAULT_RULES).bad,['閉店(25:00)まで届かない'],'昼担当ありになる');
D.applyBackup(sA,3,5,rb,660,1080); eq(sA.days['4'].length,2,'二重に入らない');
sA.days['4'][1].x=true; D.applyBackup(sA,3,5,rb,660,1080); eq(sA.days['4'].length,2,'外したら再追加しない');
sA.days['5'].push({id:'2',s:660,e:1080,ws:660,we:1080,x:false}); D.applyBackup(sA,3,5,rb,660,1080);
eq(sA.days['5'].map(function(x){return x.id}),['2'],'main が入ったら自動分は消える');
var sB={days:{'6':[{id:'7',s:600,e:1080,ws:600,we:1080,x:false}],'7':[{id:'7',s:1080,e:1500,ws:1080,we:1500,x:false}]},synced:{}};
D.applyBackup(sB,6,7,rb,660,1080);
eq(sB.days['6'].length,1,'主担当以外でも昼に入っていれば補充しない');
eq(sB.days['7'].length,2,'夜だけの人がいても昼は誰もいないので補充');
D.applyBackup(sB,6,7,rb,660,1080);
sB.days['6'].push({id:'1',s:660,e:1080,ws:660,we:1080,x:false,auto:true}); D.applyBackup(sB,6,7,rb,660,1080);
eq(sB.days['6'].length,1,'昼に別の人がいれば、手を付けていない自動分は消える');
console.log('OK ' + n + ' 件');
