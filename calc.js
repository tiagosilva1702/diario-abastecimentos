(function () {
  const FUELS = ['gasolina', 'etanol'];

  function parseNumber(text) {
    let s = String(text).trim().replace(/\s/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  }

  // Preço por litro não tem milhar: o ponto é sempre decimal ("5.899").
  function parsePrice(text) {
    const s = String(text);
    return parseNumber(s.includes(',') ? s : s.replace('.', ','));
  }

  // Os dígitos entram pelos centavos: "589" vira "5,89".
  function maskMoney(text) {
    const cents = Number(String(text).replace(/\D/g, ''));
    return cents ? (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
  }

  function sortFills(fills) {
    return [...fills].sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer);
  }

  function isRealDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const d = new Date(iso + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
  }

  const positive = n => Number.isFinite(n) && n > 0;

  function validateFill(fill, others, todayISO) {
    const errors = [];
    if (!isRealDate(fill.date)) errors.push('Informe uma data válida.');
    else if (todayISO && fill.date > todayISO) errors.push('A data não pode estar no futuro.');
    if (!positive(fill.odometer)) errors.push('A quilometragem deve ser maior que zero.');
    if (!FUELS.includes(fill.fuel)) errors.push('Escolha gasolina ou etanol.');
    if (!positive(fill.liters)) errors.push('Os litros devem ser maiores que zero.');
    if (!positive(fill.total)) errors.push('O valor total deve ser maior que zero.');
    if (errors.length) return errors;

    for (const o of others) {
      if (o.id === fill.id) continue;
      if (o.odometer === fill.odometer) {
        errors.push('Já existe um abastecimento com essa quilometragem.');
      } else if ((o.date < fill.date && o.odometer > fill.odometer) ||
                 (o.date > fill.date && o.odometer < fill.odometer)) {
        errors.push('A quilometragem não combina com a data: compare com os outros abastecimentos no histórico.');
      }
      if (errors.length) break;
    }
    return errors;
  }

  function segments(fills) {
    const result = [];
    let open = null;
    for (const fill of sortFills(fills)) {
      if (open) {
        open.liters += fill.liters;
        open.cost += fill.total;
      }
      if (fill.full) {
        if (open) {
          result.push({
            km: fill.odometer - open.start,
            liters: open.liters,
            cost: open.cost,
            fuel: open.fuels.size === 1 ? [...open.fuels][0] : 'misto',
          });
        }
        open = { start: fill.odometer, liters: 0, cost: 0, fuels: new Set([fill.fuel]) };
      } else if (open) {
        open.fuels.add(fill.fuel);
      }
    }
    return result;
  }

  function averages(list) {
    if (!list.length) return null;
    const sum = key => list.reduce((acc, s) => acc + s[key], 0);
    return { kmPerLiter: sum('km') / sum('liters'), costPerKm: sum('cost') / sum('km') };
  }

  const spendIn = (fills, month) =>
    fills.reduce((acc, f) => (f.date.startsWith(month) ? acc + f.total : acc), 0);

  function summary(fills, todayISO) {
    const avg = averages(segments(fills));
    return {
      monthSpend: spendIn(fills, todayISO.slice(0, 7)),
      kmPerLiter: avg && avg.kmPerLiter,
      costPerKm: avg && avg.costPerKm,
    };
  }

  function monthlySpend(fills, todayISO) {
    const [year, month] = todayISO.split('-').map(Number);
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(Date.UTC(year, month - 12 + i, 1));
      const key = d.toISOString().slice(0, 7);
      return { month: key, total: spendIn(fills, key) };
    });
  }

  function fuelStats(fills) {
    const all = segments(fills);
    return {
      gasolina: averages(all.filter(s => s.fuel === 'gasolina')),
      etanol: averages(all.filter(s => s.fuel === 'etanol')),
    };
  }

  function bestFuel(stats, precoGasolina, precoEtanol) {
    if (!stats.gasolina || !stats.etanol || !positive(precoGasolina) || !positive(precoEtanol)) return null;
    const costGasolina = precoGasolina / stats.gasolina.kmPerLiter;
    const costEtanol = precoEtanol / stats.etanol.kmPerLiter;
    return { fuel: costEtanol < costGasolina ? 'etanol' : 'gasolina', costGasolina, costEtanol };
  }

  function litersFrom(total, price) {
    return positive(total) && positive(price) ? Math.round((total / price) * 1000) / 1000 : null;
  }

  function tripCost({ km, roundTrip, people, toll, kmPerLiter, price }) {
    if (!positive(km) || !positive(kmPerLiter) || !positive(price) ||
        !Number.isInteger(people) || people < 1 || !Number.isFinite(toll) || toll < 0) return null;
    const liters = (roundTrip ? 2 * km : km) / kmPerLiter;
    const total = liters * price + toll;
    return { liters, total, perPerson: total / people };
  }

  const Calc = { maskMoney, parseNumber, parsePrice, litersFrom, sortFills, validateFill, segments, summary, monthlySpend, fuelStats, bestFuel, tripCost };
  globalThis.Calc = Calc;
  if (typeof module !== 'undefined') module.exports = Calc;
})();
