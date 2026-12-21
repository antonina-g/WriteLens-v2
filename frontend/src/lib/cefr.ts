import type {
  CefrLevel,
  Criterion,
  CriterionName,
  Evaluation,
  TaskRating,
} from "./api";

export const LEVELS: CefrLevel[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export const LEVEL_INFO: Record<CefrLevel, { title: string; hint: string }> =
  {
    A1: { title: "Начальный", hint: "Простые фразы и базовые конструкции" },
    A2: { title: "Элементарный", hint: "Простые предложения на знакомые темы" },
    B1: { title: "Средний", hint: "Связный текст на знакомые темы" },
    B2: { title: "Выше среднего", hint: "Ясный, развёрнутый текст" },
    C1: { title: "Продвинутый", hint: "Сложные идеи и точная лексика" },
    C2: { title: "Профессиональный", hint: "Свободно, точно и гибко" },
  };

export const CRITERIA: Record<
  CriterionName,
  { label: string; short: string; description: string }
> = {
  grammar: {
    label: "Грамматика",
    short: "Грамм.",
    description: "Диапазон и точность грамматики",
  },
  lexical_resource: {
    label: "Лексика",
    short: "Лексика",
    description: "Словарный запас, точность, сочетаемость",
  },
  coherence_cohesion: {
    label: "Связность",
    short: "Связн.",
    description: "Структура, логика, связки",
  },
  task_response: {
    label: "Задание",
    short: "Задание",
    description: "Насколько раскрыта тема",
  },
};

export const CRITERIA_ORDER: CriterionName[] = [
  "grammar",
  "lexical_resource",
  "coherence_cohesion",
  "task_response",
];

export const RATINGS: Record<TaskRating, { label: string; score: number }> = {
  fully_addressed: { label: "Раскрыто полностью", score: 4 },
  mostly_addressed: { label: "В основном раскрыто", score: 3 },
  partly_addressed: { label: "Раскрыто частично", score: 2 },
  not_addressed: { label: "Не раскрыто", score: 1 },
};

export function levelIndex(level: CefrLevel | "" | undefined) {
  return level ? LEVELS.indexOf(level) : -1;
}

export function isLevel(value: unknown): value is CefrLevel {
  return typeof value === "string" && LEVELS.includes(value as CefrLevel);
}

export function sortCriteria(criteria: Criterion[]) {
  return [...criteria].sort(
    (a, b) => CRITERIA_ORDER.indexOf(a.name) - CRITERIA_ORDER.indexOf(b.name),
  );
}

export function isCompleted(evaluation: Evaluation) {
  return evaluation.status === "completed" && isLevel(evaluation.overall_level);
}

export function issueCount(evaluation: Evaluation) {
  return evaluation.criteria.reduce(
    (sum, c) => sum + c.evidence.filter((e) => e.suggestion).length,
    0,
  );
}

export function wordCount(text: string) {
  const words = text.trim().match(/[A-Za-zÀ-ÿА-Яа-яЁё0-9'’-]+/g);
  return words ? words.length : 0;
}

const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const shortDateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
});

export function formatDate(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
}

export function formatShortDate(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : shortDateFormat.format(date);
}

// plural(5, ["эссе", "эссе", "эссе"]), plural(3, ["слово", "слова", "слов"])
export function plural(n: number, forms: [string, string, string]) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20))
    return forms[1];
  return forms[2];
}

export function essayTitle(essay: { title: string; text: string }) {
  if (essay.title.trim()) return essay.title.trim();
  const words = essay.text.trim().split(/\s+/).slice(0, 6).join(" ");
  return words ? `${words}…` : "Без названия";
}

export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}
