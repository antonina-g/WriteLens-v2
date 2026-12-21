import type { CefrLevel, CriterionName, Essay, Evaluation } from "./api";
import { CRITERIA_ORDER, LEVELS, isCompleted, levelIndex } from "./cefr";
import type { EssayWithEvaluations } from "./use-essay-data";

export type Point = {
  evaluation: Evaluation;
  essay: Essay;
  level: CefrLevel;
  index: number; // 0..5
};

export function computeStats(items: EssayWithEvaluations[]) {
  // все успешные проверки по времени, от старых к новым
  const points: Point[] = items
    .flatMap(({ essay, evaluations }) =>
      evaluations.filter(isCompleted).map((evaluation) => ({
        evaluation,
        essay,
        level: evaluation.overall_level as CefrLevel,
        index: levelIndex(evaluation.overall_level),
      })),
    )
    .sort((a, b) => a.evaluation.created_at.localeCompare(b.evaluation.created_at));

  const current = points.at(-1)?.level ?? null;
  const best = points.length
    ? LEVELS[Math.max(...points.map((p) => p.index))]
    : null;
  const delta = points.length > 1 ? points.at(-1)!.index - points[0].index : 0;

  // средний уровень по каждому языковому критерию
  const criteria = (["grammar", "lexical_resource", "coherence_cohesion"] as CriterionName[]).map(
    (name) => {
      const values = points
        .map((p) => p.evaluation.criteria.find((c) => c.name === name))
        .map((c) => levelIndex(c?.level))
        .filter((v) => v >= 0);
      const average = values.length
        ? values.reduce((sum, v) => sum + v, 0) / values.length
        : null;
      const latest = values.length ? values[values.length - 1] : null;
      return { name, average, latest, count: values.length };
    },
  );

  // сколько ошибок нашли по каждому критерию за всё время
  const issues = CRITERIA_ORDER.map((name) => ({
    name,
    count: points.reduce((sum, p) => {
      const criterion = p.evaluation.criteria.find((c) => c.name === name);
      return sum + (criterion?.evidence.filter((e) => e.suggestion).length ?? 0);
    }, 0),
  })).filter((row) => row.name !== "task_response" || row.count > 0);

  return {
    essays: items.length,
    evaluations: points.length,
    current,
    best,
    delta,
    points,
    criteria,
    issues,
  };
}
