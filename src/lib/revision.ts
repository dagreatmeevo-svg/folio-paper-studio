import { diffWordsWithSpace } from 'diff';
export function edits(before: string, after: string) {
  const changes: { start: number; end: number; before: string; after: string }[] = [];
  let cursor = 0;
  for (const part of diffWordsWithSpace(before, after)) {
    if (part.added || part.removed) {
      let last = changes.at(-1);
      if (!last || last.end !== cursor) {
        last = { start: cursor, end: cursor, before: '', after: '' };
        changes.push(last);
      }
      if (part.added) last.after += part.value;
      else {
        last.before += part.value;
        cursor += part.value.length;
        last.end = cursor;
      }
    } else cursor += part.value.length;
  }
  return changes;
}
export function protectedItems(text: string, terms: string) {
  const tokens: string[] =
    text.match(
      /\[[^\]\n]+\]|\([^()\n]*(?:\b(?:18|19|20)\d{2}[a-z]?\b|et al\.)[^()\n]*\)|\$\$?[^$\n]+\$\$?|\\\(.+?\\\)|\\\[[\s\S]*?\\\]|\\[A-Za-z]+(?:\{[^}]*\})*|(?:[\p{L}\d_]+\s*[=≈≤≥±]\s*[^,;\n]+)|[−+-]?\p{N}+(?:[.,:/–-]\p{N}+)*(?:[eE][+-]?\d+)?(?:\s?(?:%|°[CF]|k?Hz|[mkc]?m[²³]?|m?s|m?g|kg|[kMG]?Pa|[kM]?N|[μm]?L|[mk]?W)(?!\p{L}))?/gu,
    ) || [];
  for (const term of terms
    .split(/[,;\n]/)
    .map((t) => t.trim())
    .filter(Boolean)) {
    const count = text.split(term).length - 1;
    for (let i = 0; i < count; i++) tokens.push(term);
  }
  return tokens;
}
export function conflicts(a: string, b: string, terms: string) {
  const from = protectedItems(a, terms),
    to = protectedItems(b, terms);
  if (JSON.stringify(from) === JSON.stringify(to)) return [];
  return [
    ...new Set(
      [...from, ...to].filter((v, i) =>
        i < from.length ? v !== to[i] : v !== from[i - from.length],
      ),
    ),
  ];
}
export function guidance(text: string) {
  const hints: string[] = [];
  if (
    /\b(in order to|due to the fact that|it is important to note that|a large number of|at this point in time)\b/i.test(
      text,
    )
  )
    hints.push(
      'Try cutting the introductory phrase. Read the sentence without it and see if the meaning holds.',
    );
  if (/\b(is|are|was|were|been)\s+\w+ed\b/i.test(text))
    hints.push(
      'Who performed the action? Name the actor if it helps explain the method. Keep passive voice when the process matters more.',
    );
  if (text.split(/[.!?؟]\s/).some((s) => s.trim().split(/\s+/).length > 32))
    hints.push(
      'This passage has a long sentence. Try separating the finding from its explanation.',
    );
  if (/\b(may|might|suggest|could|likely|possibly)\b/i.test(text))
    hints.push(
      'Keep the original level of uncertainty. A possible effect is different from a confirmed one.',
    );
  return hints.length
    ? hints
    : [
        'Say the claim in your own words first. Compare it with the original for the same scope, evidence and level of certainty.',
      ];
}

const phrases = [
  ['in order to', 'to'],
  ['due to the fact that', 'because'],
  ['at this point in time', 'now'],
  ['a large number of', 'many'],
  ['in the event that', 'if'],
  ['in spite of the fact that', 'although'],
  ['for the purpose of', 'for'],
  ['prior to', 'before'],
  ['has the ability to', 'can'],
  ['is able to', 'can'],
  ['a small number of', 'a few'],
  ['in close proximity to', 'near'],
  ['من أجل أن', 'كي'],
  ['في الوقت الحاضر', 'حاليًا'],
];
export function localEdits(text: string) {
  return phrases.flatMap(([before, after]) => {
    const start = text.toLowerCase().indexOf(before);
    if (
      start < 0 ||
      /[\p{L}]/u.test(text[start - 1] || '') ||
      /[\p{L}]/u.test(text[start + before.length] || '')
    )
      return [];
    const original = text.slice(start, start + before.length);
    const replacement = /^[A-Z]/.test(original) ? after[0].toUpperCase() + after.slice(1) : after;
    return [
      {
        original,
        replacement,
        result: text.slice(0, start) + replacement + text.slice(start + before.length),
      },
    ];
  });
}
