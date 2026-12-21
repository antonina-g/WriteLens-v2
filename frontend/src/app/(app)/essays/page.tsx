"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Arrow } from "@/components/bits";
import PageHead, { EmptyState, Loading } from "@/components/page-head";
import ui from "@/components/ui.module.css";
import s from "@/components/pages.module.css";
import { essaysApi } from "@/lib/api";
import {
  LEVEL_INFO,
  cx,
  essayTitle,
  formatDate,
  isLevel,
  plural,
  wordCount,
} from "@/lib/cefr";
import { useEssayData } from "@/lib/use-essay-data";

export default function EssaysPage() {
  const { items, loading, error, reload } = useEssayData();
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState("");

  // подтверждение удаления «сгорает» через 4 секунды
  useEffect(() => {
    if (confirmId === null) return;
    const timer = window.setTimeout(() => setConfirmId(null), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmId]);

  async function remove(id: number) {
    if (confirmId !== id) {
      setConfirmId(id);
      return;
    }
    setDeletingId(id);
    setDeleteError("");
    try {
      await essaysApi.remove(id);
      reload();
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Не удалось удалить эссе.");
    } finally {
      setDeletingId(null);
      setConfirmId(null);
    }
  }

  return (
    <div className={s.page}>
      <PageHead
        eyebrow="Архив проверок"
        title={
          <>
            Мои <span className={ui.lime}>эссе.</span>
          </>
        }
      >
        {!loading && (
          <span className={s.bigCount}>
            {items.length}
            <small>{plural(items.length, ["эссе", "эссе", "эссе"])}</small>
          </span>
        )}
        <Link href="/write" className={ui.btnLime}>
          Новое эссе <Arrow />
        </Link>
      </PageHead>

      {loading ? (
        <Loading />
      ) : error ? (
        <p className={ui.error}>{error}</p>
      ) : items.length === 0 ? (
        <EmptyState
          title="Пока пусто"
          text="Напишите первое эссе — здесь появится вся история проверок."
          action={
            <Link href="/write" className={ui.btnLime}>
              Написать эссе <Arrow />
            </Link>
          }
        />
      ) : (
        <>
          {deleteError && <p className={ui.error}>{deleteError}</p>}
          <ol className={s.list}>
            {items.map(({ essay, evaluations, latest }, index) => {
              const words = wordCount(essay.text);
              const level = latest && isLevel(latest.overall_level) ? latest.overall_level : null;

              return (
                <li key={essay.id} className={s.row}>
                  <span className={s.rowIndex}>{String(index + 1).padStart(2, "0")}</span>

                  <Link href={`/essays/${essay.id}`} className={s.rowMain}>
                    <span className={s.rowTitle}>{essayTitle(essay)}</span>
                    <span className={s.rowMeta}>
                      {formatDate(essay.created_at)} · {words}{" "}
                      {plural(words, ["слово", "слова", "слов"])} · {evaluations.length}{" "}
                      {plural(evaluations.length, ["проверка", "проверки", "проверок"])}
                    </span>
                  </Link>

                  <span className={s.rowLevel}>
                    {level ? (
                      <>
                        <span className={ui.levelChip}>{level}</span>
                        <small>{LEVEL_INFO[level].title}</small>
                      </>
                    ) : (
                      <span className={ui.chip}>Не оценено</span>
                    )}
                  </span>

                  <button
                    type="button"
                    className={cx(s.rowDelete, confirmId === essay.id && s.rowDeleteConfirm)}
                    onClick={() => void remove(essay.id)}
                    disabled={deletingId === essay.id}
                    aria-label={`Удалить эссе «${essayTitle(essay)}»`}
                  >
                    {deletingId === essay.id
                      ? "…"
                      : confirmId === essay.id
                        ? "Точно удалить?"
                        : "Удалить"}
                  </button>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}
