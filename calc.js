/* ドリンク還元の計算(画面と試験で共通)。金額はすべて整数円、率は「0.1%単位の整数」で扱い、浮動小数の誤差を避ける。 */
(function (root) {
  var STAFF_DRINK_PRICE = 600;   // スタッフドリンク(D) 1杯
  var STAFF_SHOT_PRICE = 1650;   // スタッフショット(S) 1杯
  var DRINK_RATE_PCT = 50;       // D・Sは単価の50%
  var CHAMPAGNE_TOTAL_TENTHS = 100; // シャンパンは売上の10% = 100(0.1%単位)

  // D・S: 杯数 × 単価 × 50%(円未満切り捨て)
  function drinkPayout(cupsD, cupsS) {
    var d = Math.floor(cupsD * STAFF_DRINK_PRICE * DRINK_RATE_PCT / 100);
    var s = Math.floor(cupsS * STAFF_SHOT_PRICE * DRINK_RATE_PCT / 100);
    return { d: d, s: s };
  }

  // シャンパン: 10%を人数で割り、率は小数第1位まで切り捨て(3人→3.3%)
  function champagneRateTenths(people) {
    if (!people || people < 1) return 0;
    return Math.floor(CHAMPAGNE_TOTAL_TENTHS / people);
  }
  function champagnePerPerson(price, people) {
    var t = champagneRateTenths(people);
    return Math.floor(price * t / 1000); // 円未満切り捨て
  }
  function rateLabel(people) {
    var t = champagneRateTenths(people);
    return (t / 10).toFixed(1) + '%';
  }

  var api = {
    STAFF_DRINK_PRICE: STAFF_DRINK_PRICE, STAFF_SHOT_PRICE: STAFF_SHOT_PRICE,
    drinkPayout: drinkPayout, champagneRateTenths: champagneRateTenths,
    champagnePerPerson: champagnePerPerson, rateLabel: rateLabel
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DrinkCalc = api;
})(this);
