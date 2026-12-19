global.localStorage={_d:{},getItem(k){return this._d[k]??null},setItem(k,v){this._d[k]=v},removeItem(k){delete this._d[k]}};
const D=require('./shift/shiftdata.js');
D.ids={toGas:x=>'S'+('000'+x).slice(-3),fromGas:x=>String(parseInt(x.slice(1),10))};
D.importPeriod('2026-12','2',{subs:{S002:{name:'スタッフA',at:111,days:{20:[{s:660,e:1080}]}},S003:{name:'さくら',at:222,days:{20:[{s:1080,e:1500}],21:[{s:1080,e:1320}]}}},shift:null,ack:{},rules:{closeNormal:1500}});
const rb={main:'2',sub:'1'};
let st=D.getShift('2026-12','2',rb);
console.log(Object.keys(st.days).length, JSON.stringify(st.synced), st.days[20].map(x=>x.id+(x.auto?'a':'')).join());
st.days[20][0].s=700; D.saveShift('2026-12','2',st);
const ex=D.exportPeriod('2026-12','2');
console.log(ex.shift.days[20].map(x=>x.id).join(), JSON.stringify(ex.shift.synced));
// サーバーからそのまま戻ってきたものを読み直しても同じになる
D.importPeriod('2026-12','2',{subs:{S002:{name:'スタッフA',at:111,days:{20:[{s:660,e:1080}]}},S003:{name:'さくら',at:222,days:{20:[{s:1080,e:1500}],21:[{s:1080,e:1320}]}}},shift:ex.shift,ack:{20:'sig'},rules:null});
const st2=D.getShift('2026-12','2',rb);
console.log(st2.days[20].find(x=>x.id==='2').s, st2.synced['2'], D.getAck('2026-12','2')[20]);
D.clearLocal(); console.log(Object.keys(localStorage._d).length);
