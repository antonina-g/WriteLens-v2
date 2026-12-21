"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Arrow } from "@/components/bits";
import PageHead, { EmptyState, Loading } from "@/components/page-head";
import ui from "@/components/ui.module.css";
import s from "@/components/vocab/vocab.module.css";
import { cx, plural } from "@/lib/cefr";
import { MAX_BOX, highlightTerm, isDue, vocabApi, type VocabWord } from "@/lib/vocab";

type Filter = "all" | "due" | "learning" | "learned";

export default function VocabPage() {
  const [words, setWords] = useState<VocabWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  const [translation, setTranslation] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [justAdded, setJustAdded] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    vocabApi
      .list(controller.signal)
      .then((list) => !controller.signal.aborted && setWords(list))
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "Не удалось загрузить словарь.");
        }
      })
      .finally(() => !controller.signal.aborted && setLoading(false));
    return () => controller.abort();
  }, []);

  const due = words.filter(isDue).length;
  const learned = words.filter((w) => w.learned).length;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return words.filter((w) => {
      if (filter === "due" && !isDue(w)) return false;
      if (filter === "learning" && w.learned) return false;
      if (filter === "learned" && !w.learned) return false;
      if (!q) return true;
      return w.term.toLowerCase().includes(q) || w.translation.toLowerCase().includes(q);
    });
  }, [words, filter, query]);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!term.trim() || adding) return;
    setAdding(true);
    setAddError("");
    try {
      const word = await vocabApi.create({ term: term.trim(), translation: translation.trim() });
      setWords((list) => [word, ...list]);
      setJustAdded(word.id);
      setTerm("");
      setTranslation("");
    } catch (cause) {
      setAddError(cause instanceof Error ? cause.message : "Не удалось добавить слово.");
    } finally {
      setAdding(false);
    }
  }

  async function remove(id: number) {
    const before = words;
    setWords((list) => list.filter((w) => w.id !== id));
    try {
      await vocabApi.remove(id);
    } catch {
      setWords(before);
    }
  }

  return (
    <div className={s.page}>
      <PageHead
        eyebrow="Слова из ваших эссе и ваши собственные"
        title={
          <>
            Мой <span className={ui.lime}>словарь.</span>
          </>
        }
      >
        <Link
          href="/vocab/study"
          className={cx(ui.btnLime, s.studyCta)}
          aria-disabled={words.length === 0}
          onClick={(e) => words.length === 0 && e.preventDefault()}
        >
          {due > 0 ? `Повторить ${due}` : "Учить слова"} <Arrow />
        </Link>
      </PageHead>

      <div className={s.tiles}>
        <div className={cx(s.tile, s.tileHero)}>
          <span>На сегодня</span>
          <strong>{due}</strong>
          <em>{plural(due, ["слово ждёт", "слова ждут", "слов ждут"])} повторения</em>
        </div>
        <div className={s.tile}>
          <span>Всего</span>
          <strong>{words.length}</strong>
          <em>{plural(words.length, ["слово", "слова", "слов"])} в словаре</em>
        </div>
        <div className={s.tile}>
          <span>Выучено</span>
          <strong>{learned}</strong>
          <em>прошли 4+ повторения</em>
        </div>
      </div>

      <form className={cx(ui.card, s.addForm)} onSubmit={add}>
        <label className={ui.field}>
          <span className={ui.label}>Новое слово</span>
          <input
            className={ui.input}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="например, thrive или take into account"
            lang="en"
            maxLength={120}
            disabled={adding}
          />
        </label>
        <label className={ui.field}>
          <span className={ui.label}>Перевод</span>
          <input
            className={ui.input}
            value={translation}
            onChange={(e) => setTranslation(e.target.value)}
            placeholder="необязательно — подставит ИИ"
            maxLength={200}
            disabled={adding}
          />
        </label>
        <button type="submit" className={cx(ui.btnLime, s.addSubmit)} disabled={adding || !term.trim()}>
          {adding ? "Заполняем…" : "Добавить"}
          {adding ? <span className={ui.spinner} aria-hidden="true" /> : <Arrow />}
        </button>
        {addError && <p className={cx(ui.error, s.addError)}>{addError}</p>}
      </form>

      {loading ? (
        <Loading label="Открываем словарь…" />
      ) : error ? (
        <p className={ui.error}>{error}</p>
      ) : words.length === 0 ? (
        <EmptyState
          title="Словарь пуст"
          text="Проверьте эссе и нажмите «Подобрать слова» под результатом — или добавьте своё слово выше."
          action={
            <Link href="/write" className={ui.btnLime}>
              Написать эссе <Arrow />
            </Link>
          }
        />
      ) : (
        <>
          <div className={s.toolbar}>
            <div className={s.filters} role="group" aria-label="Фильтр слов">
              {(
                [
                  ["all", `Все · ${words.length}`],
                  ["due", `На повторение · ${due}`],
                  ["learning", "Учу"],
                  ["learned", `Выучено · ${learned}`],
                ] as [Filter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={cx(s.filter, filter === key && s.filterOn)}
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <input
              className={cx(ui.input, s.search)}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по словам"
              aria-label="Поиск по словам"
            />
          </div>

          {visible.length === 0 ? (
            <p className={s.muted}>Ничего не нашлось.</p>
          ) : (
            <div className={s.grid}>
              {visible.map((word) => (
                <article
                  key={word.id}
                  className={cx(ui.card, s.word, word.id === justAdded && s.wordNew)}
                >
                  <div className={s.cardTop}>
                    {word.part_of_speech && <span className={s.pos}>{word.part_of_speech}</span>}
                    {word.learned ? (
                      <span className={s.badgeLearned}>Выучено</span>
                    ) : isDue(word) ? (
                      <span className={s.badgeDue}>Пора повторить</span>
                    ) : null}
                    <button
                      type="button"
                      className={s.remove}
                      onClick={() => void remove(word.id)}
                      aria-label={`Удалить «${word.term}»`}
                    >
                      ✕
                    </button>
                  </div>

                  <h3 lang="en">{word.term}</h3>
                  <p className={s.translation}>{word.translation || "— без перевода —"}</p>
                  {word.definition && (
                    <p className={s.definition} lang="en">
                      {word.definition}
                    </p>
                  )}
                  {word.example && (
                    <p className={s.example} lang="en">
                      {highlightTerm(word.example, word.term).map((part, i) =>
                        part.hit ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>,
                      )}
                    </p>
                  )}

                  <div className={s.wordFoot}>
                    <span className={s.boxes} aria-label={`Прогресс ${word.box} из ${MAX_BOX}`}>
                      {Array.from({ length: MAX_BOX }, (_, i) => (
                        <i key={i} className={cx(i < word.box && s.boxOn)} />
                      ))}
                    </span>
                    {word.source_essay ? (
                      <Link href={`/essays/${word.source_essay}`} className={s.source}>
                        из «{word.source_essay_title}»
                      </Link>
                    ) : (
                      <span className={s.sourceManual}>добавлено вручную</span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
