// Run with node tests/parts-db.test.cjs
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

const path = name => join(__dirname, '..', name);
const read = name => readFileSync(path(name), 'utf8');
const window = {};
for (const filename of ['parts_db.js', 'parser_dicts.js']) {
  runInNewContext(read(filename), { window }, { filename });
}

const parts = new Map();
for (const part of window.PARTS_DB) {
  const { id, min, max } = part;
  assert(typeof id === 'string' && id.trim(), 'Missing category ID');
  assert(!parts.has(id), `Duplicate category: ${id}`);
  assert(Number.isFinite(min) && Number.isFinite(max) && min > 0 && min <= max,
    `Invalid prices for ${id}: ${min}–${max}`);
  parts.set(id, part);
}

function checkReferences(source, ids) {
  for (const id of ids) assert(parts.has(id), `${source}: unknown category ${id}`);
}
for (const { id, overrides = [] } of parts.values()) checkReferences(id, overrides);
checkReferences('symptoms', Object.keys(window.PARSER_DICTS.symptoms));
checkReferences('recent additions', ['hood_trunk_struts', 'fuel_flap', 'power_steering_hose', 'air_suspension']);

// Inspect the static model mapping and fallback IDs without loading ONNX.
const literals = text => Array.from(text.matchAll(/['"]([^'"]+)['"]/g), m => m[1]);
const worker = read('vision-worker.js');
const mapping = worker.match(/const\s+parts\s*=\s*\[([^\]]+)\]/);
assert(mapping, 'Missing worker part mapping');
checkReferences('worker parts', literals(mapping[1]));
const fallbacks = worker.match(/ids\.add\([^)]+\)/g);
assert(fallbacks, 'Missing worker fallback rules');
checkReferences('worker fallbacks', fallbacks.flatMap(literals));
checkReferences('worker lamp selection', literals(worker.match(/return front\s*\?[^;]+/)?.[0] || ''));

const parser = read('repair-estimate.js');
const comparisons = parser.match(/(?:cat|item)\.id\s*===\s*['"]\w+['"]/g);
const lookups = parser.match(/(?:seenIds\.has|overriddenIds\.add)\(['"]\w+['"]\)/g);
const groups = parser.match(/\[[\s\w,'"]+\](?=\.includes\((?:cat|item)\.id\)|\.(?:some|forEach)\([^;\n]*?(?:seenIds\.has|overriddenIds\.add))/g);
assert(comparisons && lookups, 'Missing parser category rules');
checkReferences('parser', comparisons.flatMap(literals).filter(id => id !== 'manual_weld_job'));
checkReferences('parser priorities', [...lookups, ...(groups || [])].flatMap(literals));

assert(parts.get('generic_glass').canDouble);
assert(parts.get('generic_glass').words.includes('стекол'));
assert(parts.get('side_glass').phrases.includes('боковые стекла'));
assert(parts.get('battery').words.includes('акум'));
console.log(`Validated ${parts.size} repair categories`);

// Run actual pricing rules without a browser or model downloads.
const run = runInNewContext(parser + '\nRepairEstimate.runPrioritizedRules', { window });
const estimate = (listing, comment = '', photo = null) =>
  Array.from(run(photo, comment, listing, 'Mitsubishi', 'Outlander', '').items);
for (const [text, expected] of [
  ['Сломан лючок бензобака', ['fuel_flap']],
  ['Не держат упоры капота', ['hood_trunk_struts']],
  ['Течёт шланг высокого давления ГУР', ['power_steering_hose']],
  ['Пневма спускает', ['air_suspension']],
  ['Пневма не спускает. Шланг ГУР не течёт.', []],
  ['Мотор троит', ['engine_diagnostics']],
  ['Боковые стёкла в защитной плёнке', []],
  ['Стёкла целые. АКБ новая.', []]
]) {
  assert.deepEqual(estimate(text).map(item => item.id), expected, text);
}

const mixed = estimate(
  'Кузoв мecтaми попинaн. Стeклa побиты. Cалон чaстично pacкурочен. AKБ HET.',
  'Заднего стекла вообще нет. Два боковых стекла закрыты плёнкой.',
  { ids: ['windshield', 'headlights'] }
);
assert.deepEqual(mixed.map(item => item.id).sort(), [
  'battery', 'body_repair', 'headlights', 'interior_trim_ceiling', 'rear_trunk_glass', 'side_glass', 'windshield'
]);
for (const [item, id, count] of [
  [mixed.find(i => i.id === 'side_glass'), 'side_glass', 2],
  [estimate('Разбиты три стекла')[0], 'generic_glass', 3]
]) {
  assert.equal(item.id, id);
  assert.equal(item.min, parts.get(id).min * count);
  assert.equal(item.max, parts.get(id).max * count);
}
console.log('Verified pricing, negation, quantities and overlapping sources');
