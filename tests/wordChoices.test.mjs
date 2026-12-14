import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookup, matchesInPaper, nearbyWord, wordPreview } from '../src/lib/wordChoices.ts';
test('finds the selected occurrence, ignoring longer words and preserving case', () => {
  const text = 'Show the showcase. Show? show!';
  const hits = matchesInPaper(text, 'show');
  assert.deepEqual(
    hits.map((h) => h.start),
    [0, 19, 25],
  );
  for (const h of hits) assert.equal(text.slice(h.start, h.end), h.text);
  assert.equal(matchesInPaper('a+b and aab', 'a+b').length, 1);
  assert.equal(matchesInPaper('تشير وتشير تشير', 'تشير').length, 2);
});
test('navigation preserves Arabic marks, punctuation, and hyphenated words', () => {
  const s = 'DNA 32, عِلْم. Well-known';
  const next = nearbyWord(s, 0, 3, true);
  assert.equal(next.text, 'عِلْم');
  assert.equal(nearbyWord(s, next.start, next.end, true).text, 'Well-known');
  assert.equal(nearbyWord(s, next.start, next.end, false).text, 'DNA');
  assert.equal(nearbyWord(s, 0, 3, false), undefined);
});
test('local options preserve inflection and preview uses the selected offsets', () => {
  assert(lookup('Shows').includes('indicates'));
  assert(lookup('تشير').includes('تدل'));
  assert.deepEqual(lookup('nonsuch'), []);
  assert.deepEqual(wordPreview('A study and a study.', 14, 19), {
    before: 'A study and a ',
    after: '',
  });
});
