// Run with node tests/ownership.test.cjs
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const window = {};
runInNewContext(read('regions_db.js'), { window });
const { locations, avitoSlugs } = window.REGIONS_DB;
const { resolveTaxRegion, calculate } = runInNewContext(read('ownership.js') + '\nOwnership', { window });

// The catalogue lists regions followed by their cities. Cities in the Moscow and
// Leningrad regions appear in two separate groups at the end.
const districtNames = new Map([
  ['Еврейская автономная область', 'Еврейская АО'],
  ['Ненецкий автономный округ', 'Ненецкий АО'],
  ['Ханты-Мансийский автономный округ', 'Ханты-Мансийский АО-Югра'],
  ['Чукотский автономный округ', 'Чукотский АО'],
  ['Ямало-Ненецкий автономный округ', 'Ямало-Ненецкий АО']
]);
const expected = new Map();
let region;
for (const name of locations) {
  if (districtNames.has(name)) region = districtNames.get(name);
  else if (/Республика| область$| край$|^(Москва|Санкт-Петербург|Севастополь)$/.test(name)) region = name;
  else if (name === 'Балашиха') region = 'Московская область';
  else if (name === 'Выборг') region = 'Ленинградская область';
  expected.set(name, region);
}
assert.equal(locations.length, 290);
assert.equal(expected.size, 290);
assert.equal(new Set(expected.values()).size, 89);

const car = { hp: 140, insuranceYear: 9000, mileage: 10000, fuelPrice: 65, fuelPer100: 8 };
const regionBySlug = new Map();
for (const [name, target] of expected) {
  regionBySlug.set(avitoSlugs[name.toLowerCase()], target);
  assert.equal(resolveTaxRegion(name), target, name);
  assert.equal(resolveTaxRegion('  ' + name.toUpperCase().replace(/Ё/g, 'Е') + '  '), target, name);
  const result = calculate({ ...car, region: name });
  assert.ok(result.taxNote.startsWith(target + ', '), name);
  assert.deepEqual(result, calculate({ ...car, region: target }), name);
}

// All alternate spellings of a catalogue entry should resolve identically.
for (const [alias, slug] of Object.entries(avitoSlugs)) {
  assert.equal(resolveTaxRegion(alias), regionBySlug.get(slug), alias);
}

for (const [input, target] of [
  ['г. Томск', 'Томская область'], ['Омск', 'Омская область'],
  ['Южно-Сахалинск', 'Сахалинская область'], ['Саха', 'Республика Саха (Якутия)'],
  ['Магнитогорск', 'Челябинская область'], ['Орск', 'Оренбургская область'],
  ['Железногорск', 'Курская область'], ['Северодонецк', 'Луганская Народная Республика'],
  ['Орехово-Зуево', 'Московская область'], ['Ишим', 'Тюменская область'],
  ['Сосновый   Бор', 'Ленинградская область'], ['ЯНАО', 'Ямало-Ненецкий АО'],
  ['ХМАО', 'Ханты-Мансийский АО-Югра'], ['СПб', 'Санкт-Петербург'],
  ['Подмосковье', 'Московская область'], ['Екатеринбург, Свердловская обл.', 'Свердловская область']
]) {
  assert.equal(resolveTaxRegion(input), target, input);
}
for (const value of [undefined, null, '', 'РФ', 'Россия', 'Вся Россия', 'Неизвестный город', 'Ишимбай', 'Зеленогорск']) {
  assert.equal(resolveTaxRegion(value), '', String(value));
}
const tomsk = calculate({ ...car, region: 'Томск' });
assert.equal(tomsk.taxRate, 25);
assert.equal(tomsk.annualTax, 3500);
assert.equal(tomsk.annualFuel, 52000);
assert.equal(tomsk.annualTotal, 64500);
assert.equal(calculate({ ...car, region: 'Россия' }).taxRate, 3.5);
console.log('Verified 290 locations, 89 tax regions, aliases and ownership calculations');
