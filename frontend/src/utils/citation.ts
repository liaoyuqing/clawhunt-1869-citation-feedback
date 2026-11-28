/**
 * Turn an answer body into renderable segments.
 *
 * Citation marks in the answer are plain bracketed numbers: `[1]`, `[2,3]`, `[1-3]`.
 * Everything else stays text. The mark is kept out of the prose so the reader does
 * not see the raw token twice, and the caller renders a button for each number.
 *
 * Markers must be preceded by a non-digit or the start of the string, so a literal
 * like `2024[1]` still parses but `[[1]]` is treated as an ordinary bracket pair.
 */
export interface TextSegment {
  kind: "text";
  text: string;
}

export interface MarkSegment {
  kind: "mark";
  refNos: number[];
  raw: string;
}

export type CitationSegment = TextSegment | MarkSegment;

const MARK_PATTERN = /\[(\d+(?:\s*[,，、-]\s*\d+)*)\]/g;

export function parseMarkNumbers(inner: string): number[] {
  const numbers: number[] = [];
  for (const chunk of inner.split(/[,，、]/)) {
    const piece = chunk.trim();
    if (!piece) continue;
    const range = piece.split("-");
    if (range.length === 2) {
      const from = Number.parseInt(range[0] ?? "", 10);
      const to = Number.parseInt(range[1] ?? "", 10);
      if (!Number.isFinite(from) || !Number.isFinite(to)) continue;
      if (to < from) continue;
      for (let value = from; value <= to; value += 1) {
        if (!numbers.includes(value)) numbers.push(value);
      }
      continue;
    }
    const value = Number.parseInt(piece, 10);
    if (!Number.isFinite(value)) continue;
    if (!numbers.includes(value)) numbers.push(value);
  }
  return numbers;
}

export function parseCitationMarks(text: string): CitationSegment[] {
  const segments: CitationSegment[] = [];
  let cursor = 0;
  const pattern = new RegExp(MARK_PATTERN.source, "g");
  let match = pattern.exec(text);
  while (match !== null) {
    const start = match.index;
    const end = start + match[0].length;
    const refNos = parseMarkNumbers(match[1] ?? "");
    if (refNos.length === 0) {
      match = pattern.exec(text);
      continue;
    }
    if (start > cursor) {
      segments.push({ kind: "text", text: text.slice(cursor, start) });
    }
    segments.push({ kind: "mark", refNos, raw: match[0] });
    cursor = end;
    match = pattern.exec(text);
  }
  if (cursor < text.length) {
    segments.push({ kind: "text", text: text.slice(cursor) });
  }
  return segments;
}

export function collectRefNos(segments: CitationSegment[]): number[] {
  const numbers: number[] = [];
  for (const segment of segments) {
    if (segment.kind !== "mark") continue;
    for (const value of segment.refNos) {
      if (!numbers.includes(value)) numbers.push(value);
    }
  }
  return numbers;
}
