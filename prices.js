(() => {
  const input = document.getElementById('priceQuery');
  const normalize = value => value.toLowerCase().replace(/ё/g,'е').trim();
  const names = new Map(window.PARTS_DB.map(part => [
    part.id, normalize([part.title,part.querySuffix,...(part.words||[]),...(part.phrases||[])].join(' '))
  ]));
  const rows = [...document.querySelectorAll('tbody tr')];
  function filter() {
    const words = normalize(input.value).split(/\s+/);
    let count = 0;
    for (const row of rows) {
      const match = words.every(w => names.get(row.dataset.id)?.includes(w));
      row.hidden = !match;
      if (match) count++;
    }
    document.getElementById('found').textContent = count ? 'Найдено позиций: ' + count : 'Совпадений нет. Попробуйте другое название.';
  }
  input.addEventListener('input', filter);
  document.getElementById('searchBox').hidden = false;
  filter();
})();
