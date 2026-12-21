"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Arrow } from "@/components/bits";
import PageHead, { Loading } from "@/components/page-head";
import ResultView from "@/components/result-view";
import ui from "@/components/ui.module.css";
import s from "@/components/pages.module.css";
import { essaysApi, type Essay, type Evaluation } from "@/lib/api";
import {
  cx,
  essayTitle,
  formatDate,
  formatShortDate,
  isCompleted,
  plural,
  wordCount,
} from "@/lib/cefr";

export default function EssayDetail() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";
  const router = useRouter();

  const [essay, setEssay] = useState<Essay | null>(null);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [evaluating, setEvaluating] = useState(false);
  const [actionError, setActionError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();

    Promise.all([
      essaysApi.get(id, controller.signal),
      essaysApi.evaluations(id, controller.signal),
    ])
      .then(([loadedEssay, list]) => {
        if (controller.signal.aborted) return;
        const sorted = [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
        setEssay(loadedEssay);
        setEvaluations(sorted);
        setSelectedId(sorted.find(isCompleted)?.id ?? null);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : "Не удалось загрузить эссе.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    if (!confirmDelete) return;
    const timer = window.setTimeout(() => setConfirmDelete(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmDelete]);

  const selected = useMemo(
    () => evaluations.find((e) => e.id === selectedId) ?? null,
    [evaluations, selectedId],
  );
  const completed = evaluations.filter(isCompleted);

  async function evaluateAgain() {
    if (!essay || evaluating) return;
    setEvaluating(true);
    setActionError("");
    try {
      const evaluation = await essaysApi.evaluate(essay.id);
      setEvaluations((list) => [evaluation, ...list]);
      setSelectedId(evaluation.id);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Не удалось проверить эссе.");
    } finally {
      setEvaluating(false);
    }
  }

  async function remove() {
    if (!essay) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    try {
      await essaysApi.remove(essay.id);
      router.push("/essays");
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Не удалось удалить эссе.");
    }
  }

  if (loading) return <Loading />;

  if (error || !essay) {
    return (
      <div className={s.page}>
        <p className={ui.error}>{error || "Эссе не найдено."}</p>
        <Link href="/essays" className={ui.btnGhost}>
          ← Все эссе
        </Link>
      </div>
    );
  }

  const words = wordCount(essay.text);

  const evaluateButton = (
    <button type="button" className={ui.btnLime} onClick={evaluateAgain} disabled={evaluating}>
      {evaluating ? "Проверяем… до 1,5 мин" : completed.length ? "Проверить снова" : "Оценить эссе"}
      {evaluating ? <span className={ui.spinner} aria-hidden="true" /> : <Arrow />}
    </button>
  );

  return (
    <div className={s.page}>
      <Link href="/essays" className={s.back}>
        ← Мои эссе
      </Link>

      <PageHead eyebrow={`Эссе · ${formatDate(essay.created_at)}`} title={essayTitle(essay)}>
        <span className={s.headMeta}>
          {words} {plural(words, ["слово", "слова", "слов"])} · {evaluations.length}{" "}
          {plural(evaluations.length, ["проверка", "проверки", "проверок"])}
        </span>
        {evaluateButton}
        <button type="button" className={ui.btnDanger} onClick={remove}>
          {confirmDelete ? "Точно удалить?" : "Удалить"}
        </button>
      </PageHead>

      {actionError && <p className={ui.error}>{actionError}</p>}

      {evaluations.length > 1 && (
        <div className={s.history} role="group" aria-label="История проверок">
          <span className={ui.label}>История</span>
          {evaluations.map((evaluation) =>
            isCompleted(evaluation) ? (
              <button
                key={evaluation.id}
                type="button"
                className={cx(s.historyItem, evaluation.id === selectedId && s.historyOn)}
                aria-pressed={evaluation.id === selectedId}
                onClick={() => setSelectedId(evaluation.id)}
              >
                <strong>{evaluation.overall_level}</strong>
                {formatShortDate(evaluation.created_at)}
              </button>
            ) : (
              <span key={evaluation.id} className={cx(s.historyItem, s.historyFailed)}>
                <strong>×</strong>
                {formatShortDate(evaluation.created_at)}
              </span>
            ),
          )}
        </div>
      )}

      {selected ? (
        <ResultView
          key={selected.id}
          essay={essay}
          evaluation={selected}
          actions={
            <>
              {evaluateButton}
              <Link href="/write" className={ui.btnGhost}>
                Новое эссе
              </Link>
            </>
          }
        />
      ) : (
        <div className={cx(ui.card, s.plainText)}>
          {essay.prompt && (
            <p className={s.plainPrompt}>
              <span>Задание</span>
              {essay.prompt}
            </p>
          )}
          <p lang="en">{essay.text}</p>
          <p className={s.plainNote}>
            У этого эссе ещё нет успешной оценки. Нажмите «Оценить эссе».
          </p>
        </div>
      )}
    </div>
  );
}
