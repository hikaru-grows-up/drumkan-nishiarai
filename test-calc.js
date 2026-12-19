// 実行: node test-calc.js
var c = require('./calc.js');
var assert = require('assert');
var n = 0;
function eq(a, b, m) { assert.strictEqual(a, b, m); n++; }

// D・S
eq(c.drinkPayout(1, 0).d, 300, 'D 1杯=300');
eq(c.drinkPayout(0, 1).s, 825, 'S 1杯=825');
eq(c.drinkPayout(3, 2).d, 900);
eq(c.drinkPayout(3, 2).s, 1650);
eq(c.drinkPayout(0, 0).d, 0);

// シャンパン率(0.1%単位): 1人10.0 / 2人5.0 / 3人3.3 / 4人2.5 / 5人2.0 / 6人1.6
eq(c.rateLabel(1), '10.0%');
eq(c.rateLabel(2), '5.0%');
eq(c.rateLabel(3), '3.3%');
eq(c.rateLabel(4), '2.5%');
eq(c.rateLabel(5), '2.0%');
eq(c.rateLabel(6), '1.6%');
eq(c.rateLabel(0), '0.0%');

// 金額
eq(c.champagnePerPerson(50000, 1), 5000);
eq(c.champagnePerPerson(50000, 2), 2500);
eq(c.champagnePerPerson(50000, 3), 1650);
eq(c.champagnePerPerson(33333, 3), 1099, '円未満切り捨て: 33333*0.033=1099.989');
eq(c.champagnePerPerson(50000, 0), 0);

console.log('OK ' + n + ' 件');
