// Автозаполнение из текста объявления и определение поколения по году выпуска.
const ListingImport = (() => {
  function normalize(value) {
    return String(value || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
  }

  function findCar(value) {
    const text = ' ' + normalize(value) + ' ';
    const makes = getAllMakes();
    const names = makes.map(make => [make.split(' (')[0], make]);
    for (const [name, make] of Object.entries(MAKE_ALIASES)) {
      if (makes.includes(make)) names.push([name, make]);
    }
    const match = names.find(([name]) => text.includes(' ' + normalize(name) + ' '));
    if (!match) return {};
    const [name, make] = match;
    const tail = text.split(' ' + normalize(name) + ' ')[1]?.replace(/^ваз /, '') || '';
    const models = getModelsForMake(make).sort((a, b) => b.length - a.length);
    const model = models.find(m => m.split(' / ').some(alias =>
      tail.startsWith(normalize(alias.split(' (')[0]) + ' ')
    ));
    return { make, model };
  }

  function fromText(text) {
    const header = text.slice(0, 700);
    const normalized = ' ' + normalize(header) + ' ';
    const city = RUSSIA_LOCATIONS.find(name => normalized.includes(' ' + normalize(name) + ' '));
    const years = header.match(/(?<!\d)(?:19[5-9]|20[0-2])\d(?!\d)/g);
    const year = years?.at(-1);
    const price = header.match(/(?:^|[^\d])(\d{1,3}(?:[ \u00a0\u202f]\d{3}){1,2}|\d{5,9})\s*(?:₽|руб)/i)?.[1]
      || header.match(/цена\s*[:–-]?\s*([\d \u00a0\u202f]{5,12})/i)?.[1];
    const hp = header.match(/(\d{2,4})\s*л\.?\s*с\.?/i)?.[1];
    return { ...findCar(header), year, city, price, hp };
  }

  function generation(make, model, year, description) {
    const options = CATALOG[make]?.[model] || [];
    const candidates = options.filter(label => {
      const years = label.match(/(\d{4})[–-](\d{4}|н\.в\.)/);
      return years && Number(years[1]) <= year && (years[2] === 'н.в.' || year <= Number(years[2]));
    });
    if (candidates.length === 1) return candidates[0];
    const text = ' ' + normalize(description) + ' ';
    const matching = candidates.filter(label => text.includes(' ' + normalize(label.split(' ')[0]) + ' '));
    return matching.length === 1 ? matching[0] : '';
  }

  return { fromText, generation };
})();
