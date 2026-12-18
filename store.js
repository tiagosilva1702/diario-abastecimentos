(function () {
  const Calc = typeof module !== 'undefined' ? require('./calc.js') : globalThis.Calc;
  const KEY = 'diario-abastecimentos';

  // Devolve só os campos conhecidos; lança se a lista tiver qualquer item inválido.
  function checkFills(list) {
    if (!Array.isArray(list)) throw new Error('lista ausente');
    const fills = [];
    const ids = new Set();
    for (const item of list) {
      if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id) ||
          typeof item.date !== 'string' || typeof item.full !== 'boolean') {
        throw new Error('item inválido');
      }
      const { id, date, odometer, fuel, liters, total, full } = item;
      const fill = { id, date, odometer, fuel, liters, total, full };
      const errors = Calc.validateFill(fill, fills);
      if (errors.length) throw new Error(errors[0]);
      ids.add(id);
      fills.push(fill);
    }
    return fills;
  }

  function readRaw(storage) {
    try {
      return storage.getItem(KEY);
    } catch {
      return null;
    }
  }

  // Verdadeiro se o que está salvo mudou desde a última leitura (outra aba gravou).
  const isStale = (storage, snapshot) => readRaw(storage) !== snapshot;

  function load(storage) {
    try {
      const text = storage.getItem(KEY);
      if (text === null) return { fills: [], error: null };
      return { fills: checkFills(JSON.parse(text)), error: null };
    } catch {
      return { fills: [], error: 'Não foi possível ler os dados salvos neste navegador.' };
    }
  }

  function save(storage, fills) {
    try {
      storage.setItem(KEY, JSON.stringify(fills));
      return true;
    } catch {
      return false;
    }
  }

  function exportJSON(fills) {
    return JSON.stringify({ app: KEY, version: 1, fills }, null, 2);
  }

  function importJSON(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Arquivo inválido: não é uma cópia de segurança.');
    }
    if (!data || data.app !== KEY || data.version !== 1) {
      throw new Error('Arquivo inválido: não é uma cópia deste app.');
    }
    try {
      return checkFills(data.fills);
    } catch (e) {
      throw new Error('Arquivo com dados inválidos: ' + e.message);
    }
  }

  const Store = { KEY, readRaw, isStale, load, save, exportJSON, importJSON };
  globalThis.Store = Store;
  if (typeof module !== 'undefined') module.exports = Store;
})();
