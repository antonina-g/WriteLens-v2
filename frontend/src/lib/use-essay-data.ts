"use client";

import { useCallback, useEffect, useState } from "react";
import { essaysApi, type Essay, type Evaluation } from "./api";
import { isCompleted } from "./cefr";

export type EssayWithEvaluations = {
  essay: Essay;
  evaluations: Evaluation[]; // новые сверху
  latest: Evaluation | null; // последняя успешная оценка
};

// Грузит все эссе пользователя и их оценки.
// Для диплома ок; если эссе станет много — попросить у бэка
// один эндпоинт со статистикой.
export function useEssayData() {
  const [items, setItems] = useState<EssayWithEvaluations[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError("");
      try {
        const essays = await essaysApi.list(controller.signal);
        const result = await Promise.all(
          essays.map(async (essay) => {
            const evaluations = (
              await essaysApi.evaluations(essay.id, controller.signal)
            ).sort((a, b) => b.created_at.localeCompare(a.created_at));
            return {
              essay,
              evaluations,
              latest: evaluations.find(isCompleted) ?? null,
            };
          }),
        );
        if (!controller.signal.aborted) setItems(result);
      } catch (cause) {
        if (controller.signal.aborted) return;
        setError(
          cause instanceof Error ? cause.message : "Не удалось загрузить данные.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [version]);

  return { items, loading, error, reload };
}
