import { request, unwrapList } from "./api";

export type VocabWord = {
  id: number;
  term: string;
  translation: string;
  definition: string;
  example: string;
  part_of_speech: string;
  replaced: string;
  source_essay: number | null;
  source_essay_title: string;
  box: number; // 0..5, коробка Лейтнера
  learned: boolean;
  due_at: string;
  reviews: number;
  correct: number;
  created_at: string;
};

export type Suggestion = {
  term: string;
  translation: string;
  definition: string;
  example: string;
  part_of_speech: string;
  replaced: string;
  in_vocab: boolean;
};

export type NewWord = {
  term: string;
  translation?: string;
  definition?: string;
  example?: string;
  part_of_speech?: string;
  replaced?: string;
  source_essay?: number | null;
};

export const vocabApi = {
  async list(signal?: AbortSignal) {
    return unwrapList<VocabWord>(await request("/backend/vocab/words", { signal }));
  },

  // пустые перевод/пример бэк заполнит через ИИ — это пара секунд
  create(word: NewWord) {
    return request<VocabWord>("/backend/vocab/words", {
      method: "POST",
      body: word,
      timeoutMs: 60000,
    });
  },

  remove(id: number) {
    return request<null>(`/backend/vocab/words/${id}`, { method: "DELETE" });
  },

  review(id: number, known: boolean) {
    return request<VocabWord>(`/backend/vocab/words/${id}/review`, {
      method: "POST",
      body: { known },
    });
  },

  bulk(essay: number | null, words: Omit<Suggestion, "in_vocab">[]) {
    return request<VocabWord[]>("/backend/vocab/words/bulk", {
      method: "POST",
      body: { essay, words },
    });
  },

  async suggest(essay: number) {
    const data = await request<{ words: Suggestion[] }>("/backend/vocab/suggest", {
      method: "POST",
      body: { essay },
      timeoutMs: 90000,
    });
    return data.words ?? [];
  },
};

export const MAX_BOX = 5;

export function isDue(word: VocabWord) {
  return new Date(word.due_at).getTime() <= Date.now();
}

export function shuffle<T>(items: T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// «to thrive», «The Opportunity!» и «opportunity» считаем одним ответом
export function normalizeAnswer(value: string) {
  return value
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9' -]/g, " ")
    .replace(/^\s*(to|a|an|the)\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshtein(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const current = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        previous + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      previous = current;
    }
  }
  return row[b.length];
}

/** exact — точно; close — опечатка в одну букву; wrong — нет */
export function checkAnswer(input: string, term: string): "exact" | "close" | "wrong" {
  const a = normalizeAnswer(input);
  const b = normalizeAnswer(term);
  if (!a) return "wrong";
  if (a === b) return "exact";
  if (b.length > 4 && levenshtein(a, b) <= 1) return "close";
  return "wrong";
}

// Разбиваем пример, чтобы подсветить в нём изучаемое слово или выражение.
// Первое слово может стоять в другой форме: take -> took/taking, thrive -> thrives.
export function highlightTerm(example: string, term: string) {
  const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\'-]/g, "\\$&");
  const words = term.trim().split(/\s+/).map((w) => w.replace(/[^A-Za-z'-]/g, "")).filter(Boolean);
  if (!words.length || words[0].length < 2) return [{ text: example, hit: false }];

  const first = words[0];
  const root = escape(first.length > 5 ? first.slice(0, -2) : first.length > 3 ? first.slice(0, -1) : first);
  const rest = words.slice(1).map(escape);
  const candidates = [
    `\\b${root}[A-Za-z'-]*${rest.map((w) => `\\s+${w}`).join("")}\\b`, // всё выражение
    `\\b${root}[A-Za-z'-]*`, // хотя бы первое слово
  ];

  for (const source of candidates) {
    const pattern = new RegExp(source, "i");
    const match = example.match(pattern);
    if (match && match.index !== undefined) {
      const start = match.index;
      const end = start + match[0].length;
      return [
        { text: example.slice(0, start), hit: false },
        { text: example.slice(start, end), hit: true },
        { text: example.slice(end), hit: false },
      ].filter((part) => part.text);
    }
  }
  return [{ text: example, hit: false }];
}
