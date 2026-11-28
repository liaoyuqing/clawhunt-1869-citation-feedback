/**
 * Highlight only the phrases that appear in both the question and the snippet.
 *
 * Highlighting every long word of the snippet would decorate the whole passage and
 * tell the reader nothing, and matching whole question clauses never hits because a
 * clause is longer than any phrase the source repeats. The middle ground is the
 * longest phrases the two strings actually share: at least three characters, kept
 * only when no longer shared phrase already contains them, so "取消预订" is kept and
 * its fragment "预订" is dropped.
 */
export interface HighlightSpan {
  start: number;
  end: number;
  term: string;
}

export const MIN_TERM_LENGTH = 3;
export const MAX_TERMS = 6;

const STOP_WORDS = new Set(["这个", "那个", "以及", "是否", "需要", "可以"]);

function commonPhrases(question: string, snippet: string, minLength: number): string[] {
  const found = new Set<string>();
  for (let left = 0; left < question.length; left += 1) {
    for (let right = 0; right < snippet.length; right += 1) {
      if (question[left] !== snippet[right]) continue;
      let length = 0;
      while (
        left + length < question.length &&
        right + length < snippet.length &&
        question[left + length] === snippet[right + length]
      ) {
        length += 1;
      }
      if (length >= minLength) {
        found.add(question.slice(left, left + length));
      }
    }
  }
  return [...found];
}

export function pickTerms(question: string, snippet: string): string[] {
  const phrases = commonPhrases(question, snippet, MIN_TERM_LENGTH).filter(
    (phrase) => !STOP_WORDS.has(phrase),
  );
  // Longest first, and drop anything a longer phrase already covers.
  const ranked = phrases.sort((left, right) => right.length - left.length);
  const kept: string[] = [];
  for (const phrase of ranked) {
    const covered = kept.some((term) => term.includes(phrase));
    if (!covered) kept.push(phrase);
    if (kept.length >= MAX_TERMS) break;
  }
  return kept;
}

export function buildSpans(snippet: string, terms: string[]): HighlightSpan[] {
  const spans: HighlightSpan[] = [];
  for (const term of terms) {
    if (!term) continue;
    let from = snippet.indexOf(term);
    while (from >= 0) {
      const end = from + term.length;
      const overlaps = spans.some((span) => from < span.end && end > span.start);
      if (!overlaps) {
        spans.push({ start: from, end, term });
      }
      from = snippet.indexOf(term, end);
    }
  }
  return spans.sort((left, right) => left.start - right.start);
}

export interface SnippetPiece {
  text: string;
  highlighted: boolean;
}

export function splitSnippet(snippet: string, spans: HighlightSpan[]): SnippetPiece[] {
  if (spans.length === 0) return [{ text: snippet, highlighted: false }];
  const pieces: SnippetPiece[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start > cursor) {
      pieces.push({ text: snippet.slice(cursor, span.start), highlighted: false });
    }
    pieces.push({ text: snippet.slice(span.start, span.end), highlighted: true });
    cursor = span.end;
  }
  if (cursor < snippet.length) {
    pieces.push({ text: snippet.slice(cursor), highlighted: false });
  }
  return pieces;
}
