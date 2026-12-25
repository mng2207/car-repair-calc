(() => {
  'use strict';

  // Последнее поле каждой проверки — готовая фраза для repair-estimate.js.
  const groups = [
    { title: 'Кузов', items: [
      ['bumper', 'Бамперы', 'Осмотрите углы и нижнюю кромку. Проверьте, нет ли трещин и оторванных креплений.',
        'Попросите снять бампер в сервисе. За трещиной могут скрываться повреждения усилителя.', 'Повреждён бампер'],
      ['fender', 'Крылья', 'Посмотрите вдоль борта под углом. Ищите вмятины и заломы у арок.',
        'Покажите залом кузовщику. Если краска цела, иногда достаточно выправить металл без окраски.', 'Повреждено крыло'],
      ['door_body', 'Двери', 'Поочерёдно откройте и закройте двери. Проверьте зазоры, кромки и петли.',
        'Проверьте петли и геометрию проёма. Перекос после удара может потребовать ремонта стойки.', 'Повреждена дверь'],
      ['welding_sills_arches', 'Пороги', 'Осмотрите нижний шов и места под домкрат. Отметьте сквозную коррозию или разрушение металла.',
        'Не поднимайте авто за повреждённый порог. Проверьте усилители в сервисе — ржавчина может ослабить опору.', 'Повреждены пороги']
    ] },
    { title: 'Стёкла и свет', items: [
      ['windshield', 'Лобовое стекло', 'Посмотрите из салона и снаружи. Проверьте, нет ли трещин у кромок и в поле зрения.',
        'Покажите трещину специалисту по автостеклу. Она может увеличиться при перепаде температуры.', 'Трещина лобового стекла'],
      ['side_mirrors', 'Боковые зеркала', 'Осмотрите стекло и корпус каждого зеркала, проверьте фиксацию.',
        'Уточните, можно ли заменить только элемент. Если корпус и привод целы, менять зеркало в сборе обычно дороже.', 'Повреждено боковое зеркало'],
      ['headlights', 'Передние фары', 'Проверьте рассеиватели, крепления и наличие воды внутри корпуса.',
        'Проверьте герметичность и направление света. Через трещину вода попадает на разъёмы и вызывает коррозию.', 'Повреждена фара'],
      ['taillights', 'Задние фонари', 'Осмотрите корпуса и попросите помощника включить габариты и стоп-сигналы на стоящей машине.',
        'Проверьте лампу и контакты до покупки фонаря. С неработающими стоп-сигналами выезжать опасно.', 'Повреждён задний фонарь']
    ] },
    { title: 'Колёса и тормоза', items: [
      ['tires', 'Шины', 'Сравните протектор с индикаторами износа. Ищите вздутия и глубокие порезы боковин.',
        'При вздутии или видимом корде не выезжайте. Повреждённая шина может разрушиться на ходу.', 'Шины под замену'],
      ['brake_pads', 'Тормозные колодки', 'Сверьте остаток накладки с допуском производителя. Если колодки не видны, оставьте пункт открытым.',
        'До поездки проверьте обе стороны оси на СТО. Изношенная до металла накладка повреждает диск и ухудшает торможение.', 'Тормозные колодки под замену'],
      ['brake_calipers_hoses', 'Тормозные шланги', 'Через арку осмотрите доступные участки на трещины, вздутия и следы жидкости. Не залезайте под авто.',
        'Откажитесь от поездки и вызовите эвакуатор. При разрыве шланга тормозной контур потеряет давление.', 'Повреждён тормозной шланг'],
      ['shocks_springs', 'Амортизаторы', 'Осмотрите стойки через арки. Ищите свежие потёки масла, отличайте их от тонкого налёта.',
        'Проверьте обе стойки на одной оси. Течь может ухудшить сцепление колеса с дорогой на неровностях.', 'Течёт амортизатор']
    ] },
    { title: 'Под капотом', items: [
      ['drive_belt', 'Приводной ремень', 'На заглушённом холодном моторе осмотрите ремень без касания. Ищите надрывы и расслоения.',
        'Замените повреждённый ремень до запуска. При обрыве могут остановиться генератор и помпа.', 'Приводной ремень под замену'],
      ['radiator', 'Радиатор', 'На холодной машине ищите свежие потёки на радиаторе. Не открывайте крышку системы охлаждения.',
        'Не запускайте двигатель при утечке. Попросите опрессовать систему — потеря антифриза грозит перегревом.', 'Течёт радиатор'],
      ['battery', 'Аккумулятор', 'Проверьте корпус на вздутие и трещины. Если есть результат нагрузочного теста, сверьте его с нормой.',
        'При повреждении корпуса не запускайте машину — возможна утечка электролита. Для целой батареи подтвердите износ нагрузочным тестом.', 'Аккумулятор под замену'],
      ['engine_diagnostics', 'Работа двигателя', 'Если запуск безопасен, попросите продавца завести машину на открытом воздухе. Прислушайтесь к перебоям на холостом ходу.',
        'Заглушите мотор и проверьте ошибки зажигания. Несгоревшее топливо может повредить катализатор.', 'Мотор троит']
    ] },
    { title: 'Салон и электрика', items: [
      ['airbags_seatbelts', 'Ремни безопасности', 'Проверьте ленты, защёлки и блокировку ремней при резком вытягивании.',
        'Не используйте место с неисправным ремнём. После ДТП также проверьте преднатяжители, поскольку они одноразовые.', 'Не работает ремень безопасности'],
      ['abs_esp', 'Индикатор ABS', 'Проверьте, не остаётся ли лампа ABS включённой после самопроверки по инструкции автомобиля.',
        'До поездки прочитайте ошибки блока ABS. При неисправности колёса могут заблокироваться при резком торможении.', 'Горит АБС'],
      ['window_regulator', 'Стеклоподъёмники', 'По очереди опустите и поднимите стёкла с водительского пульта и с каждой двери.',
        'Сравните работу кнопок и проверьте блокировку. Если одна кнопка работает, привод может быть исправен.', 'Не работает стеклоподъёмник'],
      ['air_conditioning', 'Кондиционер', 'В тёплую погоду проверьте, становится ли воздух холоднее при включении кондиционера.',
        'Проверьте систему на утечки перед заправкой. Если контур негерметичен, хладагент снова уйдёт.', 'Не работает кондиционер']
    ] }
  ];
  const byId = id => document.getElementById(id);
  const items = groups.flatMap(group => group.items);
  const draftKey = 'av4_inspection_draft_v1';
  const records = {};
  let current = 0;

  try {
    const draft = JSON.parse(sessionStorage.getItem(draftKey));
    if (Number.isInteger(draft?.current) && groups[draft.current]) current = draft.current;
    for (const [id] of items) {
      const entry = draft?.records?.[id];
      if (entry && ['', 'ok', 'defect'].includes(entry.state) && typeof entry.note === 'string') {
        records[id] = { state: entry.state, note: entry.note.slice(0, 500) };
      }
    }
  } catch {
    byId('storageWarning').hidden = false;
  }
  for (const [id] of items) records[id] ??= { state: '', note: '' };

  function save() {
    const empty = !Object.values(records).some(entry => entry.state || entry.note);
    byId('reset').disabled = empty;
    try {
      if (empty && current === 0) sessionStorage.removeItem(draftKey);
      else sessionStorage.setItem(draftKey, JSON.stringify({ current, records }));
      byId('storageWarning').hidden = true;
    } catch {
      byId('storageWarning').hidden = false;
    }
  }

  const category = byId('category');
  const buttons = groups.map(({ title }, index) => {
    const button = document.createElement('button');
    button.append(title, document.createElement('span'));
    button.onclick = () => showGroup(index);
    byId('categories').append(button);
    category.add(new Option(title, index));
    return button;
  });
  category.onchange = () => showGroup(category.selectedIndex);

  const checked = ([id]) => records[id].state !== '';
  const phrases = () => items.filter(([id]) => records[id].state === 'defect').map(item => item[4]);

  function update() {
    const count = items.filter(checked).length;
    const defects = phrases();
    const progress = document.querySelector('progress');
    progress.max = items.length;
    progress.value = count;
    byId('checked').textContent = 'Проверено ' + count + ' из ' + items.length;
    byId('defects').textContent = 'Дефекты · ' + defects.length;
    groups.forEach((group, i) => {
      const score = group.items.filter(checked).length + ' / ' + group.items.length;
      buttons[i].lastChild.textContent = score;
      if (i === current) buttons[i].setAttribute('aria-current', 'step');
      else buttons[i].removeAttribute('aria-current');
      category.options[i].textContent = group.title + ' · ' + score;
    });
    byId('summary').textContent = (defects.length ? 'Замечания для сметы. ' : 'Дефектов не отмечено. ') +
      (count < items.length ? 'Осталось проверить ' + (items.length - count) + ' из ' + items.length + ' пунктов.' :
        'Все пункты пройдены. Перед покупкой подтвердите состояние машины на СТО.');
    byId('findings').replaceChildren(...defects.map(phrase => {
      const li = document.createElement('li');
      li.textContent = phrase;
      return li;
    }));
    byId('transfer').disabled = !defects.length;
    byId('error').hidden = true;
    save();
  }

  function buildRow([id, title, hint, advice]) {
    const row = byId('row').content.firstElementChild.cloneNode(true);
    const entry = records[id];
    const note = row.querySelector('textarea');
    const choices = row.querySelectorAll('button');
    row.querySelector('h3').textContent = title;
    row.querySelector('.hint').textContent = hint;
    row.querySelector('.advice').textContent = advice;
    row.querySelector('.choices').setAttribute('aria-label', title);
    note.setAttribute('aria-label', 'Заметка — ' + title);
    note.value = entry.note;
    function reflect() {
      for (const button of choices) button.setAttribute('aria-pressed', entry.state === button.dataset.state);
      row.querySelector('.advice').hidden = entry.state !== 'defect';
      row.querySelector('summary').textContent = entry.note ? 'Моя заметка' : 'Заметка';
    }
    for (const button of choices) {
      button.onclick = () => {
        entry.state = entry.state === button.dataset.state ? '' : button.dataset.state;
        reflect();
        update();
      };
    }
    note.oninput = () => {
      entry.note = note.value;
      reflect();
      save();
    };
    reflect();
    return row;
  }

  function showGroup(index, focus = true) {
    current = index;
    category.selectedIndex = index;
    const group = groups[index];
    const heading = byId('heading');
    const number = document.createElement('span');
    number.textContent = String(index + 1).padStart(2, '0');
    heading.replaceChildren(number, group.title);
    byId('rows').replaceChildren(...group.items.map(buildRow));
    byId('back').disabled = index === 0;
    byId('next').textContent = groups[index + 1] ? 'Далее · ' + groups[index + 1].title : 'К итогам';
    update();
    if (focus) {
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'nearest' });
    }
  }

  byId('back').onclick = () => showGroup(current - 1);
  byId('next').onclick = () => {
    if (groups[current + 1]) showGroup(current + 1);
    else byId('report').focus();
  };
  byId('reset').onclick = () => {
    if (!confirm('Удалить все отметки и заметки этого осмотра?')) return;
    for (const [id] of items) records[id] = { state: '', note: '' };
    showGroup(0);
    try {
      sessionStorage.removeItem('av4_inspection');
    } catch {
      byId('storageWarning').hidden = false;
    }
  };
  byId('transfer').onclick = () => {
    const text = phrases().join('. ');
    if (!text) return;
    try {
      sessionStorage.setItem('av4_inspection', text);
    } catch {
      byId('error').hidden = false;
      return;
    }
    location.assign('./?inspection=1');
  };

  document.querySelector('.workspace').hidden = false;
  showGroup(current, false);
})();
