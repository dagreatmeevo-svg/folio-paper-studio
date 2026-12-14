// Short, local prompts for academic writing. Alternatives are sense-dependent.
const entries = [
  'show|indicate|demonstrate|reveal|illustrate',
  'suggest|indicate|imply|point to',
  'explain|clarify|describe|account for',
  'explore|examine|investigate|study',
  'consider|examine|address|assess',
  'assess|evaluate|measure|gauge',
  'analyze|examine|investigate|evaluate',
  'analyse|examine|investigate|evaluate',
  'compare|contrast|evaluate against',
  'use|employ|apply|utilize',
  'provide|offer|supply|present',
  'present|report|describe|outline',
  'report|describe|document|present',
  'identify|detect|recognize|pinpoint',
  'find|identify|observe|detect',
  'determine|establish|identify|assess',
  'improve|enhance|strengthen|refine',
  'increase|raise|boost|expand',
  'reduce|lower|decrease|limit',
  'affect|influence|alter|shape',
  'support|reinforce|back|substantiate',
  'develop|create|design|build',
  'obtain|acquire|derive|get',
  'include|contain|incorporate|cover',
  'require|need|call for',
  'help|assist|aid|support',
  'highlight|emphasize|underscore|stress',
  'focus on|examine|address|concentrate on',
  'important|key|notable|central|crucial',
  'significant|substantial|notable|meaningful',
  'major|main|principal|key',
  'common|frequent|widespread|typical',
  'main|primary|principal|central',
  'large|substantial|considerable|extensive',
  'small|limited|modest|minor',
  'different|distinct|varied|diverse',
  'similar|comparable|alike',
  'clear|evident|apparent|explicit',
  'effective|successful|useful',
  'useful|helpful|valuable|practical',
  'accurate|correct',
  'complex|intricate|complicated',
  'new|recent|novel|emerging',
  'previous|earlier|prior|preceding',
  'current|present|existing',
  'several|multiple|various',
  'many|numerous|several',
  'very|highly|particularly',
  'also|likewise|similarly',
  'however|nevertheless|yet|even so',
  'therefore|thus|consequently|as a result',
  'furthermore|moreover|in addition|also',
  'additionally|also|in addition',
  'although|though|even though',
  'because|since|as',
  'often|frequently|commonly',
  'mainly|primarily|largely|chiefly',
  'especially|particularly|notably',
  'typically|usually|generally',
  'approximately|roughly|about',
  'due to|because of|owing to',
  'such as|including|for instance',
  'in contrast|by comparison|conversely',
  'in addition|also|moreover',
  'study|investigation|analysis|research',
  'research|investigation|inquiry|study',
  'result|finding|outcome',
  'results|findings|outcomes',
  'findings|results|observations',
  'method|approach|procedure|technique',
  'methods|approaches|procedures|techniques',
  'approach|method|strategy|technique',
  'process|procedure|sequence',
  'effect|impact|influence',
  'effects|impacts|consequences',
  'impact|effect|influence',
  'factor|element|variable',
  'problem|issue|challenge|difficulty',
  'limitations|constraints|restrictions',
  'objective|aim|goal|purpose',
  'evidence|support|indications',
  'relationship|association|link|connection',
  'change|shift|variation|difference',
  'data|observations|records|measurements',
  'found|observed|identified|detected',
  'built|developed|created|constructed',
  'made|produced|created|formed',
  'مهم|أساسي|رئيسي|جوهري',
  'تشير|تدل|توضح|تبين',
  'أظهرت|بينت|أوضحت|كشفت',
  'يوضح|يبين|يفسر|يشرح',
  'الدراسة|البحث|التحليل',
  'النتائج|المخرجات|الحصيلة',
  'بسبب|نتيجة|بفعل',
  'لذلك|وعليه|وبالتالي',
  'استخدام|استعمال|توظيف',
  'تحسين|تطوير|تعزيز',
  'تأثير|أثر|انعكاس',
];
const dictionary = new Map<string, string[]>();
for (const entry of entries) {
  const [key, ...others] = entry.split('|');
  dictionary.set(key, others);
}
// Keep inflected forms explicit so that irregular verbs stay grammatical.
for (const row of [
  'shows|indicates|demonstrates|reveals',
  'showed|indicated|demonstrated|revealed',
  'shown|demonstrated|illustrated|revealed',
  'showing|indicating|demonstrating|revealing',
  'suggests|indicates|implies|points to',
  'suggested|indicated|implied',
  'uses|employs|applies|utilizes',
  'used|employed|applied|utilized',
  'using|employing|applying|utilizing',
  'provides|offers|supplies|presents',
  'provided|offered|supplied|presented',
  'examined|investigated|explored|studied',
  'measured|assessed|evaluated|quantified',
  'observed|detected|noted|recorded',
  'improved|enhanced|strengthened|refined',
  'increased|raised|boosted|expanded',
  'reduced|lowered|decreased|limited',
  'conducted|performed|carried out|undertaken',
  'obtained|acquired|derived',
  'plays|performs',
  'critical|essential|crucial|vital',
  'role|function|part',
  'important|key|notable|central|crucial',
  'study|investigation|analysis|research',
  'approach|strategy|method|technique',
  'effect|impact|influence',
  'results|findings|outcomes',
  'show|indicate|demonstrate|reveal',
  'use|employ|apply|utilize',
  'improve|enhance|strengthen|refine',
  'help|assist|aid|support',
  'significant|substantial|notable|meaningful',
]) {
  const words = row.split('|');
  for (const word of words)
    if (!dictionary.has(word))
      dictionary.set(
        word,
        words.filter((w) => w !== word),
      );
}
export const lookup = (text: string) => dictionary.get(text.toLowerCase().trim()) || [];
export function nearbyWord(content: string, start: number, end: number, forward: boolean) {
  const pattern = /[\p{L}][\p{L}\p{N}\p{M}]*(?:[-’'][\p{L}\p{N}\p{M}]+)*/gu;
  const range = forward ? content.slice(end) : content.slice(0, start);
  let match: RegExpMatchArray | undefined;
  for (const next of range.matchAll(pattern)) {
    match = next;
    if (forward) break;
  }
  if (!match) return;
  const pos = (forward ? end : 0) + match.index!;
  return { start: pos, end: pos + match[0].length, text: match[0] };
}
export function wordPreview(content: string, start: number, end: number) {
  const left =
    content
      .slice(0, start)
      .split(/[\n.!?؟]\s*/)
      .at(-1) || '';
  const right = content.slice(end).split(/[\n.!?؟]/)[0];
  return {
    before: left.length > 50 ? '…' + left.slice(-48).replace(/^\S*\s/, '') : left,
    after: right.length > 55 ? right.slice(0, 52).replace(/\s\S*$/, '') + '…' : right,
  };
}

export function matchesInPaper(content: string, word: string) {
  const matches: { start: number; end: number; text: string }[] = [];
  if (!word.trim()) return matches;
  const literal = Array.from(word, (c) => '\\u{' + c.codePointAt(0)!.toString(16) + '}').join('');
  const pattern = new RegExp(
    '(?<![\\p{L}\\p{M}\\p{N}])' + literal + '(?![\\p{L}\\p{M}\\p{N}])',
    'giu',
  );
  for (const match of content.matchAll(pattern)) {
    matches.push({ start: match.index!, end: match.index! + match[0].length, text: match[0] });
  }
  return matches;
}
export function readBank(): [string, string[]][] {
  try {
    const entries = JSON.parse(localStorage.getItem('folio_word_bank') || '[]');
    return Array.isArray(entries)
      ? entries.filter(
          (row) =>
            Array.isArray(row) &&
            typeof row[0] === 'string' &&
            Array.isArray(row[1]) &&
            row[1].every((s: unknown) => typeof s === 'string'),
        )
      : [];
  } catch {
    return [];
  }
}
export function writeBank(key: string, choices: string[]) {
  const rows = readBank().filter(([source]) => source !== key);
  if (choices.length) rows.unshift([key, choices]);
  localStorage.setItem('folio_word_bank', JSON.stringify(rows));
  window.dispatchEvent(new Event('folio-change'));
}
