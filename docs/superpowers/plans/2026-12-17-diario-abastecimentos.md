# Diário de abastecimentos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App web que registra abastecimentos e mostra quanto se gasta de verdade com combustível.

**Architecture:** Página estática. Cálculos em `calc.js` e armazenamento em `store.js`, ambos sem DOM; `app.js` só liga a tela a eles. Os scripts são clássicos (não módulos ES), para o `index.html` abrir com duplo clique; cada um define um global e também faz `module.exports` para os testes.

**Tech Stack:** HTML, CSS, JavaScript; testes com `node --test` (Node 26). Sem dependências.

**Spec:** `design-diario-abastecimentos.md`

## Global Constraints

- Interface em português do Brasil; datas `dd/mm/aaaa`, valores em R$, decimais com vírgula.
- Pensada primeiro para celular (largura de 360 px sem rolagem horizontal).
- Sem servidor, sem bibliotecas, sem requisições de rede.
- Um veículo só. Sem cadastro, sincronização, mapas ou preços da internet.
- Dados no `localStorage`, chave `diario-abastecimentos`.
- Texto digitado ou importado nunca entra na página via `innerHTML`.

## Review Focus

- Número digitado com vírgula ou ponto de milhar (`"5,89"`, `"1.234,50"`): deve ser lido corretamente (Tarefa 1).
- Abastecimento antigo lançado depois: a ordenação é por data e quilometragem, e o consumo é recalculado (Tarefa 1).
- Dois abastecimentos no mesmo dia: desempate pela quilometragem (Tarefa 1).
- Arquivo importado inválido ou de outro app: recusado, sem apagar os dados atuais (Tarefa 2).
- Dado salvo corrompido ou gravação recusada pelo navegador: a tela avisa e não sobrescreve em silêncio (Tarefa 2).

## Tipos comuns

`Fill = { id: string, date: "AAAA-MM-DD", odometer: number, fuel: "gasolina"|"etanol", liters: number, total: number, full: boolean }`

---

### Task 1: Cálculos (`calc.js`)

**Files:** Create `calc.js`, `tests/calc.test.js`, `.gitignore`

**Interfaces — Produces** (global `Calc` e `module.exports`):
- `parseNumber(text: string): number` (`NaN` se inválido)
- `sortFills(fills: Fill[]): Fill[]` (cópia, por data e quilometragem)
- `validateFill(fill: Fill, others: Fill[]): string[]` (mensagens; vazio = válido; ignora em `others` o mesmo `id`)
- `segments(fills): { km, liters, cost, fuel: "gasolina"|"etanol"|"misto" }[]`
- `summary(fills, todayISO): { monthSpend, kmPerLiter|null, costPerKm|null }`
- `monthlySpend(fills, todayISO): { month: "AAAA-MM", total }[]` (12 itens, do mais antigo ao atual)
- `fuelStats(fills): { gasolina: {kmPerLiter, costPerKm}|null, etanol: {…}|null }`
- `bestFuel(stats, precoGasolina, precoEtanol): { fuel, costGasolina, costEtanol }|null`
- `tripCost({ km, roundTrip, people, toll, kmPerLiter, price }): { liters, total, perPerson }|null`

Regras: um trecho vai de um tanque cheio ao próximo; `liters` e `cost` somam os abastecimentos depois do primeiro cheio, até o último inclusive. `fuel` é o do cheio inicial e dos parciais (o cheio final não conta); se divergirem, `misto`. `toll` é o valor total da viagem, já considerando a volta.

- [ ] **Step 1: `git init`, `.gitignore` com `node_modules/`, commit do design e do plano**
- [ ] **Step 2: Escrever os testes**

```js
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
test('12 meses', () => {
  const m = C.monthlySpend(base, '2026-12-17');
  assert.equal(m.length, 12);
  assert.deepEqual(m[0], { month: '2026-01', total: 0 });
  assert.deepEqual(m.slice(-2), [{ month: '2026-11', total: 300 }, { month: '2026-12', total: 240 }]);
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
```

- [ ] **Step 3: `node --test` — Expected: FAIL (`Cannot find module '../calc.js'`)**
- [ ] **Step 4: Implementar `calc.js`** com as assinaturas e regras acima
- [ ] **Step 5: `node --test` — Expected: PASS**
- [ ] **Step 6: Commit** `feat: cálculos de abastecimento`

---

### Task 2: Armazenamento e cópia de segurança (`store.js`)

**Files:** Create `store.js`, `tests/store.test.js`

**Interfaces — Consumes:** `Calc.validateFill`. **Produces** (global `Store`):
- `load(storage): { fills: Fill[], error: string|null }`
- `save(storage, fills): boolean`
- `exportJSON(fills): string` → `{"app":"diario-abastecimentos","version":1,"fills":[…]}`
- `importJSON(text): Fill[]` (lança `Error` com mensagem em português; valida cada item contra os demais)

- [ ] **Step 1: Escrever os testes**

```js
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
  const r = S.load(mem('{lixo'));
  assert.deepEqual(r.fills, []);
  assert.ok(r.error);
});
test('gravação recusada retorna false', () => {
  assert.equal(S.save({ setItem() { throw new Error('quota'); } }, [fill]), false);
});
test('exporta e importa', () => {
  assert.deepEqual(S.importJSON(S.exportJSON([fill])), [fill]);
});
test('recusa arquivo inválido', () => {
  for (const t of ['{lixo', '[]', '{"app":"outro","fills":[]}',
    S.exportJSON([{ ...fill, liters: -1 }]), S.exportJSON([{ ...fill, fuel: 'diesel' }])])
    assert.throws(() => S.importJSON(t));
});
```

- [ ] **Step 2: `node --test` — Expected: FAIL (`Cannot find module '../store.js'`)**
- [ ] **Step 3: Implementar `store.js`** (no Node, obter `Calc` com `require('./calc.js')`; no navegador, o global)
- [ ] **Step 4: `node --test` — Expected: PASS**
- [ ] **Step 5: Commit** `feat: armazenamento e cópia de segurança`

---

### Task 3: Tela (`index.html`, `styles.css`, `app.js`)

**Files:** Create `index.html`, `styles.css`, `app.js`

**Interfaces — Consumes:** `Calc`, `Store`; `index.html` carrega `calc.js`, `store.js`, `app.js`, nessa ordem.

Quatro abas: **Resumo** (cartões gasto do mês, km/l, R$/km; gráfico de barras em HTML/CSS; comparação etanol × gasolina com os dois preços do dia), **Abastecer** (formulário do `Fill`, preço por litro ao digitar, tanque cheio marcado por padrão, data de hoje local), **Viagem** (campos de `tripCost`; consumo preenchido com o medido e editável), **Histórico** (mais recente primeiro, editar, excluir com confirmação, exportar, importar com confirmação antes de substituir).

Avisos: sem dois tanques cheios, "Ainda não há consumo calculado: registre dois abastecimentos com o tanque cheio." Se `load` retornar erro, mostrar a mensagem e não gravar até o usuário importar uma cópia ou confirmar que quer começar do zero. Se `save` retornar `false`, avisar que o dado não foi salvo. Tema claro e escuro por `prefers-color-scheme`.

- [ ] **Step 1: Implementar os três arquivos**
- [ ] **Step 2: `node --test` — Expected: PASS**
- [ ] **Step 3: Conferir no navegador em 360 px e em desktop:** registrar os três abastecimentos de `base`; o Resumo mostra 10,0 km/l e R$ 0,60/km; editar, excluir, recarregar a página, exportar e importar funcionam; console sem erros
- [ ] **Step 4: Commit** `feat: interface do diário de abastecimentos`
