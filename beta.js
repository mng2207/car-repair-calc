(() => {
  const cases = {
    glass: 'Разбиты два боковых стекла.',
    body: 'Нужна локальная покраска.',
    buying: 'Тормозные колодки под замену. Аккумулятор под замену.'
  };
  const button = el('loadExample');
  const dialog = el('replaceDialog');
  const partPrice = el('partPrice');
  const parts = [...document.querySelectorAll('.scene button')];


  function openPart(part) {
    for (const mark of parts) mark.setAttribute('aria-expanded', String(mark === part));
    partPrice.hidden = !part;
    if (!part) return;
    const entry = window.PARTS_DB.find(item => item.id === part.dataset.part);
    const title = document.createElement('strong');
    title.textContent = part.getAttribute('aria-label');
    const exampleLabel = document.createElement('small');
    exampleLabel.textContent = 'Пример · средний класс';
    partPrice.replaceChildren(title,exampleLabel, formatRub(entry.min) + ' – ' + formatRub(entry.max));
  }
  for (const mark of parts) {
    mark.setAttribute('aria-controls', partPrice.id);
    mark.addEventListener('click', () => openPart(mark.getAttribute('aria-expanded') === 'true' ? null : mark));
    mark.addEventListener('blur', () => openPart(null));
    mark.addEventListener('keydown', event => { if (event.key === 'Escape') openPart(null); });
  }

  document.addEventListener('pointerdown', e => { if (!e.target.closest('.scene button')) openPart(null); });
  const toggleMenu = open => {
    el('mobileLinks').hidden = !open;
    el('openMenu').setAttribute('aria-expanded',String(open));
  };
  for (const link of document.querySelectorAll('a.brand')) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      toggleMenu(false);
      if (!preparingPhotos) showStep(1);
      window.scrollTo(0, 0);
    });
  }
  el('openMenu').onclick = () => toggleMenu(el('mobileLinks').hidden);
  el('mobileLinks').addEventListener('click', () => toggleMenu(false));
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && !el('mobileLinks').hidden) {
      toggleMenu(false);
      el('openMenu').focus();
    }
  });
  for (const link of document.querySelectorAll('a[href="prices.html"]')) {
    link.addEventListener('click', event => {
      if (!attachedPhotos.length || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      el('browsePrices').click();
    });
  }
  el('heroUpload').onclick = () => el('photoFilesInput').click();
  el('photoFilesInput').addEventListener('change', () => el('calculator').scrollIntoView());
  for (const link of document.querySelectorAll('.how-link')) {
    link.addEventListener('click', () => {
      const dialog = el('method');
      dialog.showModal();
      dialog.scrollTop = link.id === 'basisLink' ? el('costMethod').offsetTop - 20 : 0;
    });
  }
  for (const box of document.querySelectorAll('#method, #replaceDialog, #catalogDialog, #quoteDialog')) {
    box.addEventListener('click', event => {
      if (event.target !== box) return;
      const r = box.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) box.close('cancel');
    });
  }
  el('printEstimate').addEventListener('click', () => window.print());
  // Protect an existing draft even when arriving via an article link.
  const occupied = () => attachedPhotos.length || selectedMake || selectedRegion || parseCarPrice() ||
    el('listingText').value.trim() || el('userComment').value.trim() || stateItems.length || includeOwnership;
  function allowExample() {
    if (!occupied()) return true;
    return new Promise(resolve => {
      dialog.returnValue = 'cancel';
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'replace'), {once:true});
      dialog.showModal();
    });
  }

  async function example(key) {
    if (preparingPhotos || !(await allowExample())) return;
    clearCalculation();
    fillListingFields({make:'Ford', model:'Focus', description:cases[key]});
    paintEnabled = key === 'body';
    await goToStep(3);
    return;
  }
  // Only the marketplace destination is encoded in the demo advertising link.
  document.addEventListener('calculator-step',event => {
    const partsOffer = event.detail === 3;
    el('sponsor').href = partsOffer ? 'https://baza.drom.ru/' : 'https://www.avito.ru/all/avtomobili';
    el('sponsorTitle').textContent = partsOffer ? 'Найдите запчасти для ремонта' : 'Сравните цены на авто с пробегом';
    el('sponsorCta').textContent = partsOffer ? 'Дром База' : 'Авито Авто';
    el('sponsorPic').src = partsOffer ? 'assets/parts.jpg' : 'assets/market.jpg';
  });

  // Каталог использует те же цены и поправку на сегмент, что и автоматический расчёт.
  function displayPrices() {
    const search = el('partSearch').value.toLowerCase().replace(/ё/g,'е').trim();
    const available = [...stateItems, ...coveredByWelding];
    const rows = document.createDocumentFragment();
    for (const entry of window.PARTS_DB) {
      if (entry.isPaint) continue;
      const terms = [entry.title, entry.querySuffix, ...(entry.words || []), ...(entry.phrases || [])]
        .join(' ').toLowerCase().replace(/ё/g,'е');
      if (!search.split(/\s+/).every(word => terms.includes(word))) continue;
      const item = RepairEstimate.runPrioritizedRules({ids:[entry.id]}, '', '', selectedMake, selectedModel, el('carGen').value).items[0];
      if (!item) continue;
      const present = available.some(i=> (i.catalogId || i.id) === entry.id);
      const welded = weldEnabled && isOverlappingWeldItem(item);
      const row = document.createElement('button');
      row.type = 'button';
      row.disabled = present || welded;
      const price = document.createElement('span');
      price.textContent = present ? 'В смете' : welded ? 'Учтено сваркой' : formatRub(item.min) + ' – ' + formatRub(item.max);
      const name = document.createElement('span');
      name.className = 'catalog-name';
      const scope = document.createElement('small');
      scope.textContent = item.scope;
      name.append(item.title,scope);
      row.append(name,price);
      row.addEventListener('click', () => {
        Object.assign(item,{id:'manual_catalog_' + entry.id, catalogId:entry.id, reason:'Добавлено из справочника.',sourceType:'user'});
        stateItems.push(item);
        saveState();
        render();
        el('catalogDialog').close();
        if (currentStep !== 3) goToStep(3);
        else el('itemsList').lastElementChild?.scrollIntoView({block:'center'});
      });
      rows.append(row);
    }
    if (!rows.childElementCount) rows.append('Совпадений нет. Измените запрос или укажите свою позицию под сметой.');
    el('priceResults').replaceChildren(rows);
    el('priceResults').scrollTop = 0;
  }
  el('partSearch').addEventListener('input', displayPrices);
  el('browsePrices').addEventListener('click', () => {
    el('partSearch').value = '';
    displayPrices();
    el('catalogDialog').showModal();
  });
  button.addEventListener('click', () => example('buying'));
  const url = new URL(location.href);
  const requested = window.PARTS_DB.find(p => p.id === url.searchParams.get('part') && !p.isPaint);
  if (requested) {
    url.searchParams.delete('part');
    history.replaceState(null,'',url);
    // Keep an existing estimate intact until the visitor chooses the item.
    showStep(3);
    el('partSearch').value = requested.title;
    displayPrices();
    el('catalogDialog').showModal();
  }
  const key = url.searchParams.get('case');
  if (Object.hasOwn(cases,key)) {
    url.searchParams.delete('case');
    history.replaceState(null,'',url);
    example(key);
  }
})();
