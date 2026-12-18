(function () {
  const $ = selector => document.querySelector(selector);
  const money = n => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const num = (n, digits = 1) => n.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const plain = n => String(n).replace('.', ',');
  const masked = n => Calc.maskMoney(String(Math.round(n * 100)));
  const brDate = iso => iso.split('-').reverse().join('/');
  const today = () => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // O acesso a localStorage pode lançar quando o navegador bloqueia o armazenamento.
  const storage = {
    getItem: key => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
  };

  let fills = [];
  let locked = false; // não grava por cima de dados que não conseguimos ler
  let snapshot = null; // texto salvo que a tela está mostrando
  let editing = null;
  let consumptionEdited = false;
  let dateEdited = false; // enquanto for falso, a data acompanha o dia de hoje

  const form = $('#fill-form');
  const trip = $('#trip-form');

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function say(message, bad = false) {
    $('#status').textContent = message;
    $('#status').classList.toggle('bad', bad);
  }

  function commit(next, message) {
    if (locked) {
      say('Nada foi salvo. Primeiro escolha "Começar do zero" ou importe uma cópia.', true);
      return false;
    }
    if (Store.isStale(storage, snapshot)) {
      sync();
      say('Os dados mudaram em outra aba. A tela foi atualizada: faça a alteração de novo.', true);
      return false;
    }
    fills = next;
    if (Store.save(storage, fills)) {
      snapshot = Store.readRaw(storage);
      say(message);
    } else say('O navegador recusou a gravação: a mudança NÃO foi salva. Exporte uma cópia no Histórico.', true);
    render();
    return true;
  }

  function refreshDate() {
    if (!editing && !dateEdited) form.elements.date.value = today();
  }

  function sync() {
    snapshot = Store.readRaw(storage);
    const loaded = Store.load(storage);
    fills = loaded.fills;
    locked = Boolean(loaded.error);
    $('#load-error p').textContent = loaded.error || '';
    $('#load-error').hidden = !loaded.error;
    if (editing && !fills.some(f => f.id === editing)) resetForm();
    render();
  }

  function show(tab) {
    if (tab === 'abastecer') refreshDate();
    document.querySelectorAll('main section').forEach(s => { s.hidden = s.id !== tab; });
    document.querySelectorAll('nav button').forEach(b => {
      if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
  }

  function renderSummary() {
    const s = Calc.summary(fills, today());
    $('#month-spend').textContent = money(s.monthSpend);
    $('#km-l').textContent = s.kmPerLiter ? num(s.kmPerLiter) + ' km/l' : '—';
    $('#cost-km').textContent = s.costPerKm ? money(s.costPerKm) : '—';
    $('#no-consumption').hidden = Boolean(s.kmPerLiter);

    const months = Calc.monthlySpend(fills, today());
    const max = Math.max(...months.map(m => m.total), 1);
    $('#chart').replaceChildren(...months.map(m => {
      const li = element('li');
      const bar = element('b');
      bar.style.width = (m.total / max) * 100 + '%';
      const track = element('span');
      track.append(bar);
      li.append(element('span', m.month.slice(5) + '/' + m.month.slice(2, 4)), track, element('span', money(m.total)));
      return li;
    }));
    renderFuel();
  }

  function renderFuel() {
    const stats = Calc.fuelStats(fills);
    const describe = (label, s) => label + ': ' + (s ? num(s.kmPerLiter) + ' km/l' : 'ainda sem medição');
    $('#fuel-stats').textContent = describe('Gasolina', stats.gasolina) + ' · ' + describe('Etanol', stats.etanol);
    const best = Calc.bestFuel(stats, Calc.parsePrice($('#price-gas').value), Calc.parsePrice($('#price-eth').value));
    let text = '';
    if (!stats.gasolina || !stats.etanol) {
      text = 'Para comparar, encha o tanque duas vezes seguidas com o mesmo combustível, para cada um dos dois.';
    } else if (best) {
      text = 'Hoje compensa ' + best.fuel + '. Custo por km: gasolina ' + money(best.costGasolina) +
        ', etanol ' + money(best.costEtanol) + '.';
    }
    $('#best-fuel').textContent = text;
  }

  function renderTrip() {
    const field = name => trip.elements[name];
    const measured = Calc.summary(fills, today()).kmPerLiter;
    if (!consumptionEdited) field('kmPerLiter').value = measured ? plain(Number(measured.toFixed(1))) : '';
    const result = Calc.tripCost({
      km: Calc.parseNumber(field('km').value),
      roundTrip: field('roundTrip').checked,
      people: Calc.parseNumber(field('people').value),
      toll: field('toll').value.trim() ? Calc.parseNumber(field('toll').value) : 0,
      kmPerLiter: Calc.parseNumber(field('kmPerLiter').value),
      price: Calc.parsePrice(field('price').value),
    });
    $('#trip-result').textContent = result
      ? 'Combustível: ' + num(result.liters) + ' litros\nTotal: ' + money(result.total) +
        '\nPor pessoa: ' + money(result.perPerson)
      : 'Preencha distância, pessoas, consumo e preço para ver o custo.';
  }

  function renderList() {
    const items = Calc.sortFills(fills).reverse().map(fill => {
      const li = element('li');
      const edit = element('button', 'Editar');
      const remove = element('button', 'Excluir');
      edit.type = remove.type = 'button';
      edit.addEventListener('click', () => startEdit(fill));
      remove.addEventListener('click', () => {
        if (!confirm('Excluir o abastecimento de ' + brDate(fill.date) + '?')) return;
        if (editing === fill.id) resetForm();
        commit(fills.filter(f => f.id !== fill.id), 'Abastecimento excluído.');
      });
      li.append(
        element('p', brDate(fill.date) + ' · ' + fill.odometer.toLocaleString('pt-BR') + ' km · ' + fill.fuel +
          (fill.full ? ' · tanque cheio' : ' · parcial')),
        element('p', num(fill.liters, 2) + ' l · ' + money(fill.total) + ' · ' + money(fill.total / fill.liters) + '/l'),
        edit, remove);
      return li;
    });
    $('#list').replaceChildren(...(items.length ? items : [element('li', 'Nenhum abastecimento registrado.')]));
  }

  function render() {
    renderSummary();
    renderTrip();
    renderList();
  }

  function fillLiters() {
    const liters = Calc.litersFrom(
      Calc.parseNumber(form.elements.total.value), Calc.parsePrice(form.elements.price.value));
    form.elements.liters.value = liters === null ? '' : plain(liters);
  }

  function resetForm() {
    editing = null;
    dateEdited = false;
    form.reset();
    form.elements.date.value = today();
    $('#form-title').textContent = 'Novo abastecimento';
    $('#cancel-edit').hidden = true;
    $('#form-errors').replaceChildren();
  }

  function startEdit(fill) {
    resetForm();
    editing = fill.id;
    for (const name of ['date', 'fuel']) form.elements[name].value = fill[name];
    for (const name of ['odometer', 'liters']) form.elements[name].value = plain(fill[name]);
    form.elements.total.value = masked(fill.total);
    form.elements.full.checked = fill.full;
    // O preço não é guardado: é recuperado do valor pago e dos litros.
    form.elements.price.value = masked(fill.total / fill.liters);
    $('#form-title').textContent = 'Editar abastecimento';
    $('#cancel-edit').hidden = false;
    say('');
    show('abastecer');
  }

  // Registrado antes dos demais ouvintes, para que os cálculos já leiam o valor com vírgula.
  for (const input of [form.elements.total, form.elements.price, trip.elements.price, $('#price-gas'), $('#price-eth')]) {
    input.addEventListener('input', () => { input.value = Calc.maskMoney(input.value); });
  }

  form.addEventListener('input', event => {
    const { name } = event.target;
    if (name === 'date') dateEdited = event.target.value !== '';
    if (name === 'total' || name === 'price') fillLiters();
  });
  // Página deixada aberta de um dia para o outro (comum no celular).
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDate(); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const value = name => form.elements[name].value;
    const fill = {
      id: editing || newId(),
      date: value('date'),
      odometer: Calc.parseNumber(value('odometer')),
      fuel: value('fuel'),
      liters: Calc.parseNumber(value('liters')),
      total: Calc.parseNumber(value('total')),
      full: form.elements.full.checked,
    };
    const errors = Calc.validateFill(fill, fills, today()).map(message =>
      // Litros é calculado: o que a pessoa precisa preencher é o preço.
      message.startsWith('Os litros') ? 'Informe o preço do litro para calcular os litros.' : message);
    $('#form-errors').replaceChildren(...errors.map(e => element('li', e)));
    if (errors.length) return;
    const next = [...fills.filter(f => f.id !== fill.id), fill];
    if (commit(next, 'Abastecimento salvo.')) {
      resetForm();
      show('resumo');
    }
  });
  $('#cancel-edit').addEventListener('click', () => { resetForm(); show('historico'); });

  trip.addEventListener('input', event => {
    if (event.target.name === 'kmPerLiter') consumptionEdited = event.target.value.trim() !== '';
    if (consumptionEdited || event.target.name !== 'kmPerLiter') renderTrip();
  });
  trip.addEventListener('submit', event => event.preventDefault());
  $('#price-gas').addEventListener('input', renderFuel);
  $('#price-eth').addEventListener('input', renderFuel);
  document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => { say(''); show(b.dataset.tab); }));

  $('#export').addEventListener('click', () => {
    // Sem conseguir ler os dados, exporta o texto bruto para permitir recuperação manual.
    const content = locked ? Store.readRaw(storage) : Store.exportJSON(fills);
    if (content === null) {
      say('Não há dados que possam ser exportados.', true);
      return;
    }
    const link = element('a');
    link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    link.download = 'abastecimentos-' + (locked ? 'dados-brutos-' : '') + today() + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  document.querySelectorAll('[data-import]').forEach(b => b.addEventListener('click', () => $('#file').click()));
  $('#file').addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      const imported = Store.importJSON(await file.text());
      if (!confirm('Substituir os ' + fills.length + ' abastecimentos atuais pelos ' + imported.length + ' do arquivo?')) return;
      unlock();
      resetForm();
      commit(imported, 'Cópia importada.');
    } catch (error) {
      say(error.message, true);
    }
  });

  function unlock() {
    locked = false;
    $('#load-error').hidden = true;
  }
  $('#start-over').addEventListener('click', () => {
    if (!confirm('Apagar os dados que não puderam ser lidos e começar do zero?')) return;
    unlock();
    commit([], 'Pronto, pode registrar.');
  });
  window.addEventListener('storage', event => {
    if (event.key === Store.KEY || event.key === null) sync();
  });

  resetForm();
  sync();
  show('resumo');
})();
