const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../store.js');
const fill = { id: 'a', date: '2026-12-01', odometer: 1000, fuel: 'etanol', liters: 30, total: 120, full: true };
const mem = v => ({ v, getItem() { return this.v; }, setItem(_, x) { this.v = x; } });

test('salva e carrega', () => {
  const m = mem(null);
  assert.deepEqual(S.load(m), { fills: [], error: null });
  assert.equal(S.save(m, [fill]), true);
  assert.deepEqual(S.load(m), { fills: [fill], error: null });
});
test('dado corrompido é avisado', () => {
  for (const v of ['{lixo', '{"a":1}', 'null']) {
    const r = S.load(mem(v));
    assert.deepEqual(r.fills, []);
    assert.ok(r.error);
  }
});
test('leitura bloqueada pelo navegador é avisada', () => {
  assert.ok(S.load({ getItem() { throw new Error('denied'); } }).error);
});
test('gravação recusada retorna false', () => {
  assert.equal(S.save({ setItem() { throw new Error('quota'); } }, [fill]), false);
});
test('exporta e importa', () => {
  assert.deepEqual(S.importJSON(S.exportJSON([fill])), [fill]);
});
test('recusa arquivo inválido', () => {
  for (const t of ['{lixo', '[]', 'null', '{"app":"outro","fills":[]}',
    S.exportJSON([{ ...fill, liters: -1 }]), S.exportJSON([{ ...fill, fuel: 'diesel' }]),
    S.exportJSON([null]), S.exportJSON([fill, { ...fill, odometer: 2000 }]),
    S.exportJSON([{ ...fill, full: 'sim' }])])
    assert.throws(() => S.importJSON(t), /Arquivo/);
});
test('detecta gravação feita por outra aba', () => {
  const m = mem(null);
  const antes = S.readRaw(m);
  assert.equal(S.isStale(m, antes), false);
  S.save(m, [fill]);
  assert.equal(S.isStale(m, antes), true);
  assert.equal(S.isStale(m, S.readRaw(m)), false);
});
test('armazenamento bloqueado não conta como outra aba', () => {
  const blocked = { getItem() { throw new Error('denied'); } };
  assert.equal(S.readRaw(blocked), null);
  assert.equal(S.isStale(blocked, null), false);
});
