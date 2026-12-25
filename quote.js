// The visitor reviews the request before copying or sharing. No automatic submission.
(() => {
  const box = el('quoteDialog');
  const message = el('quoteMessage');
  const status = el('quoteStatus');
  const share = el('shareQuote');
  const copy = el('copyQuote');
  const refresh = () => {
    copy.disabled = share.disabled = !message.value.trim();
    status.textContent = '';
  };
  message.addEventListener('input',refresh);
  el('prepareQuote').addEventListener('click', () => {
    const vehicle = [selectedMake, selectedModel, el('carGen').value].filter(Boolean).join(' ');
    const rows = stateItems.map((item, index) => {
      const job = item.title.replace(/ × \d+$/, '');
      const qty = item.quantity > 1 ? ' × ' + item.quantity : '';
      return (index + 1) + '. ' + job + qty + (item.laborOnly ? ' (деталь есть)' : '');
    });
    message.value = [
      'Здравствуйте! Сколько будет стоить ремонт' + (vehicle ? ' ' + vehicle : '') + '?',
      '', ...rows, '', 'Укажите, пожалуйста, отдельно цены деталей и работ, сроки и гарантию.'
    ].join('\n');
    share.hidden = typeof navigator.share !== 'function';
    copy.classList.toggle('btn-primary',share.hidden);
    copy.classList.toggle('btn-secondary',!share.hidden);
    el('shopLink').href = 'https://yandex.ru/maps/?text=' + encodeURIComponent('Автосервис ' + selectedRegion);
    el('shopPlace').textContent = selectedRegion ? 'Поиск по региону · ' + selectedRegion : 'Выберите город на карте';
    refresh();
    box.showModal();
  });
  copy.addEventListener('click',async () => {
    try {
      await navigator.clipboard.writeText(message.value);
      status.textContent = 'Скопировано. Вставьте текст в чат с мастерской.';
    } catch {
      message.focus();
      message.select();
      message.setSelectionRange(0,message.value.length);
      status.textContent = 'Текст выделен. Выберите «Скопировать» в меню устройства.';
    }
  });
  share.addEventListener('click',async () => {
    try { await navigator.share({text:message.value}); }
    catch (error) {
      if (error.name !== 'AbortError') status.textContent = 'Попробуйте скопировать текст вручную.';
    }
  });
  box.addEventListener('close', () => { message.value = ''; });
})();
