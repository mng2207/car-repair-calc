(() => {
  const key = 'car_calc_garage_v4';
  const limit = 3;
  const columns = ['Автомобиль', 'Цена авто', 'Ремонт', 'Год владения', 'Итого'];
  const count = document.getElementById('garageCount');
  const openButton = document.getElementById('openGarage');
  const saveButton = document.getElementById('saveEstimate');
  let entries = [];
  let revision;

  function node(tag, className = '', text = '') {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    return element;
  }

  function button(label, action, className) {
    const element = node('button', className, label);
    element.type = 'button';
    element.addEventListener('click', action);
    return element;
  }

  const dialog = node('dialog', 'garage');
  dialog.setAttribute('aria-labelledby', 'garageTitle');
  const header = node('div', 'garage-head');
  const title = node('h2', '', 'Мой гараж');
  title.id = 'garageTitle';
  const close = button('Закрыть', () => dialog.close());
  close.autofocus = true;
  const status = node('p', 'garage-status');
  status.id = 'garageStatus';
  status.setAttribute('role', 'status');
  dialog.setAttribute('aria-describedby', status.id);
  header.append(title, close, status);
  const content = node('div');
  dialog.append(header, content, node('p', 'garage-note',
    'В этом браузере можно сохранить до трёх расчётов. Фото и текст объявления в гараж не попадут.'));
  document.body.append(dialog);
  dialog.addEventListener('paste', event => event.stopPropagation());

  // Keep only the values needed for comparison, never the original item objects.
  function snapshot() {
    const car = [selectedMake, selectedModel, document.getElementById('carGen').value]
      .filter(Boolean).join(' ');
    return {
      name: car || 'Без названия',
      car,
      region: selectedRegion,
      price: parseCarPrice(),
      annual: includeOwnership ? Math.round(calculateAnnualOwnership().annualTotal) : null,
      items: stateItems.map(({ title, min, max }) => ({ title, min: Number(min), max: Number(max) }))
    };
  }

  function totals(entry) {
    const min = entry.items.reduce((sum, item) => sum + item.min, 0);
    const max = entry.items.reduce((sum, item) => sum + item.max, 0);
    const fixed = entry.price + (entry.annual ?? 0);
    return { min, max, low: min + fixed, high: max + fixed };
  }

  function valid(entry) {
    const amount = n => Number.isFinite(n) && n >= 0 && n <= Number.MAX_SAFE_INTEGER;
    return entry && [entry.name, entry.car, entry.region].every(s => typeof s === 'string') &&
      entry.name.trim() && amount(entry.price) && (entry.annual === null || amount(entry.annual)) &&
      Array.isArray(entry.items) && entry.items.every(item => item && typeof item.title === 'string' &&
        amount(item.min) && amount(item.max) && item.min <= item.max) && amount(totals(entry).high);
  }

  function signature({ car, region, price, annual, items }) {
    const rows = items.map(({ title, min, max }) => JSON.stringify([title, min, max])).sort();
    return JSON.stringify([car, region, price, annual, rows]);
  }

  function updateCount() {
    count.hidden = !entries.length;
    count.textContent = String(entries.length);
  }

  function read() {
    try {
      revision = localStorage.getItem(key);
      const saved = revision === null ? [] : JSON.parse(revision);
      if (!Array.isArray(saved) || saved.length > limit || !saved.every(valid)) throw new Error();
      entries = saved;
      updateCount();
      return true;
    } catch {
      count.hidden = true;
      content.replaceChildren();
      status.textContent = 'Не удалось прочитать гараж. Проверьте доступ к хранилищу браузера. Данные не изменены.';
      return false;
    }
  }

  function write(next, message) {
    try {
      if (localStorage.getItem(key) !== revision) {
        status.textContent = 'Гараж изменился в другой вкладке. Откройте его заново.';
        return;
      }
      const data = JSON.stringify(next);
      localStorage.setItem(key, data);
      revision = data;
      entries = next;
      updateCount();
      render();
      close.focus();
      status.textContent = message;
    } catch {
      status.textContent = 'Изменения не сохранены. Проверьте свободное место и настройки браузера.';
    }
  }

  function save() {
    const entry = snapshot();
    if (!valid(entry)) {
      status.textContent = 'Проверьте цену автомобиля и суммы работ.';
    } else if (!entry.items.length && !entry.annual) {
      status.textContent = 'Пока нечего сохранять. Добавьте работы или расходы на год.';
    } else if (entries.some(other => signature(other) === signature(entry))) {
      status.textContent = 'Этот расчёт уже в гараже.';
    } else if (entries.length >= limit) {
      status.textContent = 'Все три места заняты. Удалите один расчёт и сохраните новый.';
    } else {
      write([...entries, entry], 'Расчёт сохранён в гараже.');
    }
  }

  function rubles(value) {
    return formatRub(value).replace(' ₽', '\u00a0₽');
  }

  function range(min, max) {
    return min === max ? rubles(min) : `${rubles(min)}\u00a0– ${rubles(max)}`;
  }

  function line(label, value) {
    const row = node('div', 'garage-line');
    row.append(node('span', '', label), node('strong', '', value));
    return row;
  }

  function controls(entry, index) {
    const actions = node('div', 'garage-actions');
    const rename = button('Переименовать', () => {
      const form = node('form');
      const input = node('input');
      input.type = 'text';
      input.setAttribute('aria-label', 'Название расчёта');
      input.value = entry.name;
      input.required = true;
      input.pattern = '.*\\S.*';
      input.maxLength = Math.max(80, entry.name.length);
      input.addEventListener('invalid', () => input.setCustomValidity('Введите название расчёта.'));
      input.addEventListener('input', () => input.setCustomValidity(''));
      const submit = node('button', 'garage-primary', 'Сохранить');
      submit.type = 'submit';
      form.append(input, submit, button('Отмена', () => reset(rename)));
      form.addEventListener('submit', event => {
        event.preventDefault();
        const next = entries.slice();
        next[index] = { ...entry, name: input.value.trim() };
        write(next, 'Название изменено.');
      });
      actions.replaceChildren(form);
      input.focus();
      input.select();
    });
    const remove = button('Удалить', () => {
      const cancel = button('Отмена', () => reset(remove));
      actions.replaceChildren(node('strong', '', 'Удалить расчёт?'), cancel,
        button('Да, удалить', () => write(entries.filter(item => item !== entry), 'Расчёт удалён.'), 'garage-remove'));
      cancel.focus();
    }, 'garage-remove');
    function reset(target) {
      actions.replaceChildren(rename, remove);
      target?.focus();
    }
    reset();
    return actions;
  }

  function comparisonRows(entry, index) {
    const group = node('tbody');
    const row = group.insertRow();
    const car = node('th');
    car.scope = 'rowgroup';
    car.id = `garageCar${index}`;
    car.append(node('h3', '', entry.name));
    if (entry.car && entry.car !== entry.name) car.append(node('small', '', entry.car));
    if (entry.region) car.append(node('small', '', entry.region));
    row.append(car);

    function addCost(value, note) {
      const cell = row.insertCell();
      const sum = node('strong', '', value);
      if (note) {
        cell.className = 'garage-total';
        sum.append(node('small', '', note));
      }
      cell.append(node('span', 'garage-label', columns[cell.cellIndex]), sum);
    }

    const { min, max, low, high } = totals(entry);
    addCost(entry.price ? rubles(entry.price) : 'Не указана');
    addCost(range(min, max));
    addCost(entry.annual === null ? 'Не учтён' : rubles(entry.annual));
    addCost(range(low, high), entry.price ? 'С покупкой' : 'Без цены авто');

    const tools = node('div', 'garage-tools');
    tools.setAttribute('role', 'group');
    tools.setAttribute('aria-labelledby', car.id);
    const details = node('details');
    details.append(node('summary', '', `Работы и детали (${entry.items.length})`));
    for (const item of entry.items) details.append(line(item.title, range(item.min, item.max)));
    if (!entry.items.length) details.append(node('p', '', 'В расчёте нет работ по ремонту.'));
    tools.append(details, controls(entry, index));
    const actions = group.insertRow().insertCell();
    actions.colSpan = columns.length;
    actions.append(tools);
    return group;
  }

  function render() {
    if (!entries.length) {
      const empty = node('div', 'garage-empty');
      empty.append(node('h3', '', 'Гараж пока пуст'),
        node('p', '', 'На шаге «Смета» нажмите «Сохранить в гараж». Здесь вы сможете сравнить цены автомобилей, стоимость ремонта и расходы за год.'));
      content.replaceChildren(empty);
      return;
    }

    const table = node('table');
    table.setAttribute('aria-label', 'Сравнение расчётов');
    const headerRow = table.createTHead().insertRow();
    for (const column of columns) {
      const heading = node('th', '', column);
      heading.scope = 'col';
      headerRow.append(heading);
    }
    table.append(...entries.map(comparisonRows));
    content.replaceChildren(table);
  }

  function show() {
    status.textContent = '';
    const ready = read();
    if (ready) render();
    dialog.showModal();
    dialog.scrollTop = 0;
    return ready;
  }

  openButton.addEventListener('click', show);
  saveButton.addEventListener('click', () => { if (show()) save(); });
  window.addEventListener('storage', event => {
    if (!dialog.open && (event.key === key || event.key === null)) read();
  });
  read();
})();
