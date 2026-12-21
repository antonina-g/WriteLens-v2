import type { Criterion, CriterionName } from "./api";

// Одна пометка в тексте: цитата из evidence + разбор от модели.
export type Annotation = {
  id: string;
  criterion: CriterionName;
  kind: "issue" | "strength"; // issue — есть исправление, strength — удачный пример
  quote: string;
  analysis: string;
  suggestion: string | null;
};

export type Segment = {
  start: number;
  text: string;
  annotations: Annotation[];
};

export function collectAnnotations(criteria: Criterion[]): Annotation[] {
  const result: Annotation[] = [];
  for (const criterion of criteria) {
    criterion.evidence.forEach((evidence, index) => {
      const suggestion = evidence.suggestion?.trim() || null;
      result.push({
        id: `${criterion.name}-${index}`,
        criterion: criterion.name,
        kind: suggestion ? "issue" : "strength",
        quote: evidence.quote,
        analysis: evidence.analysis,
        suggestion,
      });
    });
  }
  return result;
}

// Бэкенд сравнивает цитаты без учёта регистра и с схлопнутыми пробелами.
// Делаем то же самое, но запоминаем, где каждый символ стоял в оригинале.
function normalizeWithMap(text: string) {
  let normalized = "";
  const map: number[] = [];
  let previousSpace = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (/\s/.test(char)) {
      if (!previousSpace) {
        normalized += " ";
        map.push(i);
      }
      previousSpace = true;
    } else {
      const lower = char.toLowerCase();
      for (let k = 0; k < lower.length; k += 1) map.push(i);
      normalized += lower;
      previousSpace = false;
    }
  }

  return { normalized, map };
}

function normalizeQuote(quote: string) {
  return quote.replace(/\s+/g, " ").trim().toLowerCase();
}

type Range = { start: number; end: number; annotation: Annotation };

export function locateAnnotations(text: string, annotations: Annotation[]) {
  const { normalized, map } = normalizeWithMap(text);
  const ranges: Range[] = [];
  const missing: Annotation[] = [];

  for (const annotation of annotations) {
    const needle = normalizeQuote(annotation.quote);
    const index = needle ? normalized.indexOf(needle) : -1;

    if (index === -1) {
      missing.push(annotation);
      continue;
    }

    const start = map[index];
    const end = map[index + needle.length - 1] + 1;
    ranges.push({ start, end, annotation });
  }

  return { ranges, missing };
}

// Режем текст на куски по границам всех пометок.
// Если пометки пересекаются, кусок получает обе.
export function buildSegments(text: string, ranges: Range[]): Segment[] {
  const points = new Set<number>([0, text.length]);
  for (const range of ranges) {
    points.add(range.start);
    points.add(range.end);
  }

  const sorted = Array.from(points).sort((a, b) => a - b);
  const segments: Segment[] = [];

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (end <= start) continue;

    const annotations = ranges
      .filter((range) => range.start <= start && range.end >= end)
      .map((range) => range.annotation)
      // ошибки важнее удачных примеров
      .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "issue" ? -1 : 1));

    segments.push({ start, text: text.slice(start, end), annotations });
  }

  return segments;
}
