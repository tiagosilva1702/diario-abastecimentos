const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../calc.js');
const f = (date, odometer, liters, total, full = true, fuel = 'gasolina') =>
  ({ id: date + odometer, date, odometer, fuel, liters, total, full });
const base = [f('2026-11-01', 1000, 40, 240), f('2026-11-10', 1200, 10, 60, false),
  f('2026-12-05', 1500, 40, 240)];

test('lê números brasileiros', () => {
  assert.equal(C.parseNumber('5,89'), 5.89);
  assert.equal(C.parseNumber('1.234,50'), 1234.5);
  assert.equal(C.parseNumber('5.89'), 5.89);
  assert.ok(Number.isNaN(C.parseNumber('abc')));
  assert.ok(Number.isNaN(C.parseNumber('')));
});
test('ponto de milhar sem vírgula', () => {
  assert.equal(C.parseNumber('45.230'), 45230);
  assert.equal(C.parseNumber('1.234.567'), 1234567);
});
test('trecho soma parciais', () => {
  assert.deepEqual(C.segments(base), [{ km: 500, liters: 50, cost: 300, fuel: 'gasolina' }]);
});
test('ordem de lançamento não importa', () => {
  assert.deepEqual(C.segments([...base].reverse()), C.segments(base));
});
test('mesmo dia desempata pela quilometragem', () => {
  const s = C.sortFills([f('2026-11-01', 1100, 5, 30), f('2026-11-01', 1000, 5, 30)]);
  assert.deepEqual(s.map(x => x.odometer), [1000, 1100]);
});
test('resumo', () => {
  assert.deepEqual(C.summary(base, '2026-12-17'), { monthSpend: 240, kmPerLiter: 10, costPerKm: 0.6 });
  assert.deepEqual(C.summary([base[0]], '2026-12-17'), { monthSpend: 0, kmPerLiter: null, costPerKm: null });
});
test('6 meses', () => {
  const m = C.monthlySpend(base, '2026-12-17');
  assert.equal(m.length, 6);
  assert.deepEqual(m.slice(0, 2), [{ month: '2026-12', total: 240 }, { month: '2026-11', total: 300 }]);
  assert.deepEqual(m[5], { month: '2026-07', total: 0 });
  assert.deepEqual(C.monthlySpend([], '2027-02-01').map(x => x.month),
    ['2027-02', '2027-01', '2026-12', '2026-11', '2026-10', '2026-09']);
});
test('combustível é o que estava no tanque', () => {
  const mix = [f('2026-11-01', 1000, 40, 160, true, 'etanol'), f('2026-11-09', 1280, 40, 240)];
  assert.equal(C.segments(mix)[0].fuel, 'etanol');
  const misto = [mix[0], f('2026-11-05', 1100, 10, 60, false), mix[1]];
  assert.equal(C.segments(misto)[0].fuel, 'misto');
  assert.deepEqual(C.fuelStats(misto), { gasolina: null, etanol: null });
});
test('melhor combustível', () => {
  const stats = { gasolina: { kmPerLiter: 10 }, etanol: { kmPerLiter: 7 } };
  assert.equal(C.bestFuel(stats, 6, 4).fuel, 'etanol');
  assert.equal(C.bestFuel(stats, 6, 4.5).fuel, 'gasolina');
  assert.equal(C.bestFuel({ ...stats, etanol: null }, 6, 4), null);
});
test('viagem', () => {
  const t = { km: 100, roundTrip: true, people: 4, toll: 20, kmPerLiter: 10, price: 6 };
  assert.deepEqual(C.tripCost(t), { liters: 20, total: 140, perPerson: 35 });
  assert.equal(C.tripCost({ ...t, people: 0 }), null);
});
test('validação', () => {
  assert.deepEqual(C.validateFill(f('2026-12-10', 1600, 30, 180), base), []);
  assert.ok(C.validateFill(f('2026-12-10', 1400, 30, 180), base).length);
  assert.ok(C.validateFill(f('2026-10-01', 1100, 30, 180), base).length);
  assert.ok(C.validateFill(f('2026-12-10', 1600, 0, 180), base).length);
  assert.ok(C.validateFill(f('2026-12-10', 1600, 30, NaN), base).length);
  assert.ok(C.validateFill(f('', 1600, 30, 180), base).length);
  assert.deepEqual(C.validateFill(base[1], base), []);
});
test('recusa data no futuro quando o dia de hoje é informado', () => {
  const futuro = f('2030-01-01', 1600, 30, 180);
  assert.match(C.validateFill(futuro, base, '2026-12-17')[0], /futuro/);
  assert.deepEqual(C.validateFill(f('2026-12-17', 1600, 30, 180), base, '2026-12-17'), []);
  assert.deepEqual(C.validateFill(futuro, base), []);
});
test('litros a partir do valor pago e do preço do litro', () => {
  assert.equal(C.litersFrom(240, 6), 40);
  assert.equal(C.litersFrom(100, 5.89), 16.978);
  assert.equal(C.litersFrom(100, 0), null);
  assert.equal(C.litersFrom(NaN, 6), null);
});
test('preço do litro aceita ponto como decimal', () => {
  assert.equal(C.parsePrice('5,899'), 5.899);
  assert.equal(C.parsePrice('5.899'), 5.899);
  assert.ok(Number.isNaN(C.parsePrice('')));
});
test('vírgula automática: os dígitos entram pelos centavos', () => {
  assert.equal(C.maskMoney('1'), '0,01');
  assert.equal(C.maskMoney('589'), '5,89');
  assert.equal(C.maskMoney('0,589'), '5,89');
  assert.equal(C.maskMoney('18000'), '180,00');
  assert.equal(C.maskMoney('123450'), '1.234,50');
  assert.equal(C.maskMoney('0,0'), '');
  assert.equal(C.maskMoney('abc'), '');
  assert.equal(C.parseNumber(C.maskMoney('123450')), 1234.5);
});
