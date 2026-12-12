import { diffWords } from 'diff';

export interface DiffSegment {
  value: string;
  added?: boolean;
  removed?: boolean;
}

export function computeWordDiff(original: string, updated: string): DiffSegment[] {
  return diffWords(original, updated);
}

export function hasArabicChars(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

export function isSingleWordSelection(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 40) return false;
  const tokens = trimmed.split(/\s+/);
  if (tokens.length > 2) return false;
  if (/[.!?;:\n]/.test(trimmed)) return false;
  return true;
}

/**
 * Finds the sentence surrounding character offsets [start, end] in `content`.
 */
export function extractContextSentence(
  content: string,
  start: number,
  end: number
): string {
  if (!content) return '';
  const safeStart = Math.max(0, Math.min(start, content.length));
  const safeEnd = Math.max(safeStart, Math.min(end, content.length));

  // Scan backward for sentence boundary
  let sentStart = safeStart;
  while (sentStart > 0) {
    const ch = content[sentStart - 1];
    if (ch === '\n') break;
    if ((ch === '.' || ch === '!' || ch === '?') && /\s/.test(content[sentStart] || '')) {
      break;
    }
    sentStart--;
  }

  // Scan forward for sentence boundary
  let sentEnd = safeEnd;
  while (sentEnd < content.length) {
    const ch = content[sentEnd];
    if (ch === '\n') break;
    if (ch === '.' || ch === '!' || ch === '?') {
      sentEnd++;
      break;
    }
    sentEnd++;
  }

  return content.slice(sentStart, sentEnd).trim().slice(0, 600);
}

/**
 * Matches leading/trailing whitespace and capitalization when replacing a word or span.
 */
export function smartMatchReplacement(original: string, replacement: string): string {
  const leadMatch = original.match(/^\s*/);
  const trailMatch = original.match(/\s*$/);
  const lead = leadMatch ? leadMatch[0] : '';
  const trail = trailMatch ? trailMatch[0] : '';

  const coreOrig = original.trim();
  let coreRepl = replacement.trim();

  if (coreOrig.length > 0 && coreRepl.length > 0 && !hasArabicChars(coreRepl)) {
    const isAllUpper =
      coreOrig.length > 1 &&
      coreOrig === coreOrig.toUpperCase() &&
      /[A-Z]/.test(coreOrig);
    const isCapitalized =
      coreOrig[0] === coreOrig[0].toUpperCase() &&
      coreOrig[0] !== coreOrig[0].toLowerCase();

    if (isAllUpper && coreRepl.split(/\s+/).length <= 2) {
      coreRepl = coreRepl.toUpperCase();
    } else if (isCapitalized && coreRepl[0] === coreRepl[0].toLowerCase()) {
      coreRepl = coreRepl[0].toUpperCase() + coreRepl.slice(1);
    } else if (
      !isCapitalized &&
      coreOrig.split(/\s+/).length === 1 &&
      coreRepl.split(/\s+/).length <= 2 &&
      coreRepl[0] === coreRepl[0].toUpperCase() &&
      coreRepl.slice(1) === coreRepl.slice(1).toLowerCase()
    ) {
      coreRepl = coreRepl[0].toLowerCase() + coreRepl.slice(1);
    }
  }

  return `${lead}${coreRepl}${trail}`;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function countSentences(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const matches = trimmed.match(/[^.!?\n]+[.!?]+/g);
  return matches ? matches.length : 1;
}
