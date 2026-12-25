// Run with node tests/glass.test.cjs
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const window = {};
for (const file of ['parts_db.js', 'parser_dicts.js']) runInNewContext(read(file), { window });
const run = runInNewContext(read('repair-estimate.js') + '\nRepairEstimate.runPrioritizedRules', { window });
const estimate = (comment, listing) => run(null, comment, listing, 'Ford', 'Focus', '').items;

const cases = [
  ['Трещина на лобовом стекле.', ['windshield']],
  ['Скол на ветровом стекле', ['windshield']],
  ['На переднем стекле появилась трещина', ['windshield']],
  ['На заднем стекле скол', ['rear_trunk_glass']],
  ['Трещина на стекле багажника', ['rear_trunk_glass']],
  ['Трещина на стекле пятой двери', ['rear_trunk_glass']],
  ['Разбито заднее боковое стекло', ['side_glass']],
  ['Царапины на боковых стёклах', ['side_glass']],
  ['Трещина на стекле двери', ['side_glass']],
  ['Треснуло стекло задней двери', ['side_glass']],
  ['Боковое стекло в крошку', ['side_glass']],
  ['Скол на лобовом стекле и трещина на боковом стекле', ['windshield', 'side_glass']],
  ['Трещина на лобовом стекле, заднее стекло целое', ['windshield']],
  ['Боковые стёкла целы и трещина на лобовом стекле', ['windshield']],
  ['Лобовое стекло без трещин и разбито заднее стекло', ['rear_trunk_glass']],
  ['Заднего стекла вообще нет', ['rear_trunk_glass']],
  ['Отсутствует лобовое стекло', ['windshield']],
  ['Отсутствуют боковые окна', ['side_glass']],
  ['Боковое окно закрыто плёнкой', ['side_glass']],
  ['Нет трещин на лобовом стекле', []],
  ['Нет сколов и трещин на лобовом стекле', []],
  ['Нет трещин на лобовом стекле, а заднее стекло разбито', ['rear_trunk_glass']],
  ['Трещин на лобовом стекле вообще нет', []],
  ['На заднем стекле трещины отсутствуют', []],
  ['На боковом стекле нет сколов и трещин', []],
  ['На лобовом стекле сколов не обнаружено', []],
  ['На лобовом стекле нет тонировки', []],
  ['Лобовое стекло не разбито. Заднее стекло не треснуло', []],
  ['Лобовое стекло целое. Заднее и боковые стёкла целы', []],
  ['Боковые стёкла в защитной плёнке', []],
  ['Трещина на лобовом стекле устранена', []],
  ['Скол на стекле', ['generic_glass']],
  ['Не работает обогрев заднего стекла', ['seat_glass_heating']],
  ['Не работает дворник заднего стекла', ['wiper_blades']],
  ['Разбито переднее стекло фары', ['headlights']],
  ['Треснуло стекло бокового зеркала', ['side_mirrors']],
  ['Сломан задний стеклоподъёмник', ['window_regulator']]
];

for (const [text, expected] of cases) {
  for (const items of [estimate(text, ''), estimate('', text)]) {
    assert.deepEqual(Array.from(items, item => item.id), expected, text);
  }
}
const [side] = estimate('Разбиты два боковых стекла', '');
assert.equal(side.id, 'side_glass');
assert.equal(side.quantity, 2);
assert.equal(estimate(cases[0][0], '')[0].displayPhrase, 'Трещина на лобовом стекле');
console.log('Verified glass categories, quantities and negations in comments and listings');
