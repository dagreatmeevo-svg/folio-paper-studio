import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conflicts, edits, localEdits, protectedItems } from '../src/lib/revision.ts';
test('recognizes academic notation and user-protected names', () => {
  const source = 'In 2024, Group A reached 12.4% (Lee et al., 2022) [4–6]. $E=mc^2$';
  assert.deepEqual(protectedItems(source, 'Group A'), [
    '2024',
    '12.4%',
    '(Lee et al., 2022)',
    '[4–6]',
    '$E=mc^2$',
    'Group A',
  ]);
  for (const value of ['12.4%', '[4–6]', 'Group A', '(Lee et al., 2022)', '$E=mc^2$']) {
    assert(conflicts(source, source.replace(value, ''), 'Group A').length);
  }
  assert.deepEqual(conflicts(source, source.replace('reached', 'recorded'), 'Group A'), []);
});
test('detects reordered or duplicated citations and altered units', () => {
  for (const [a, b] of [
    ['[2] [3]', '[3] [2]'],
    ['[3] [3]', '[3]'],
    ['12 kg', '12 g'],
    ['٢.٥', '٢.٧'],
  ])
    assert(conflicts(a, b, '').length);
});
test('offline wording choices preserve casing and boundaries', () => {
  assert.equal(localEdits('In order to measure it.')[0].result, 'To measure it.');
  assert.equal(localEdits('We did it in order together.').length, 0);
  assert.equal(localEdits('من أجل أن ندرس')[0].result, 'كي ندرس');
});
test('individual changes reconstruct the alternative with spacing intact', () => {
  for (const [a, b] of [
    ['One test ran.', 'A short trial ran twice.'],
    ['123 and 456', '123'],
    ['النتيجة', 'في النتيجة'],
    ['a b', 'a  b'],
  ]) {
    let draft = a;
    for (const item of edits(a, b).reverse())
      draft = draft.slice(0, item.start) + item.after + draft.slice(item.end);
    assert.equal(draft, b);
  }
});
