"use client";

import Link from "next/link";
import { useState } from "react";
import { cx } from "@/lib/cefr";
import { highlightTerm, vocabApi, type Suggestion } from "@/lib/vocab";
import { Arrow } from "../bits";
import ui from "../ui.module.css";
import s from "./vocab.module.css";

// Блок под результатом проверки: ИИ подбирает слова из этого эссе
export default function VocabSuggestions({ essayId }: { essayId: number }) {
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [words, setWords] = useState<Suggestion[]>([]);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function load() {
    setState("loading");
    setError("");
    try {
      const list = await vocabApi.suggest(essayId);
      setWords(list);
      setAdded(new Set(list.filter((w) => w.in_vocab).map((w) => w.term)));
      setState("ready");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось подобрать слова.");
      setState("error");
    }
  }

  async function add(list: Suggestion[]) {
    const fresh = list.filter((w) => !added.has(w.term));
    if (!fresh.length) return;
    setBusy(fresh.length > 1 ? "all" : fresh[0].term);
    setError("");
    try {
      await vocabApi.bulk(
        essayId,
        fresh.map(({ in_vocab: _skip, ...word }) => word),
      );
      setAdded((prev) => new Set([...prev, ...fresh.map((w) => w.term)]));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось добавить слова.");
    } finally {
      setBusy(null);
    }
  }

  const left = words.filter((w) => !added.has(w.term)).length;

  return (
    <section className={s.suggest} aria-labelledby="vocab-suggest-title">
      <div className={s.suggestHead}>
        <div>
          <p className={ui.eyebrow}>Словарь</p>
          <h2 id="vocab-suggest-title" className={cx(ui.display, s.suggestTitle)}>
            Слова, которые <span className={ui.lime}>прокачают</span> этот текст
          </h2>
        </div>
        {state === "ready" && (
          <div className={s.suggestActions}>
            <button
              type="button"
              className={ui.btnLime}
              disabled={!left || busy !== null}
              onClick={() => void add(words)}
            >
              {busy === "all" ? "Добавляем…" : left ? `Добавить все (${left})` : "Все в словаре"}
              {busy === "all" ? <span className={ui.spinner} aria-hidden="true" /> : <Arrow />}
            </button>
            <Link href="/vocab" className={ui.btnGhost}>
              Открыть словарь
            </Link>
          </div>
        )}
      </div>

      {state === "idle" && (
        <div className={cx(ui.card, s.suggestIdle)}>
          <p>
            DeepSeek подберёт 6–8 слов и выражений именно под это эссе: чем заменить
            простые слова, кальки и повторы. Добавьте их в словарь и выучите в режиме
            карточек.
          </p>
          <button type="button" className={ui.btnLime} onClick={() => void load()}>
            Подобрать слова <Arrow />
          </button>
        </div>
      )}

      {state === "loading" && (
        <div className={s.suggestGrid} aria-busy="true" aria-label="Подбираем слова">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={cx(s.suggestCard, s.skeleton)} />
          ))}
        </div>
      )}

      {state === "error" && (
        <div className={s.suggestIdle}>
          <p className={ui.error}>{error}</p>
          <button type="button" className={ui.btnGhost} onClick={() => void load()}>
            Попробовать снова
          </button>
        </div>
      )}

      {state === "ready" && (
        <>
          {error && <p className={ui.error}>{error}</p>}
          {words.length === 0 ? (
            <p className={s.muted}>ИИ не нашёл, что тут улучшить. Отличный словарный запас!</p>
          ) : (
            <div className={s.suggestGrid}>
              {words.map((word) => {
                const isAdded = added.has(word.term);
                return (
                  <article key={word.term} className={cx(s.suggestCard, isAdded && s.suggestAdded)}>
                    <div className={s.cardTop}>
                      {word.part_of_speech && <span className={s.pos}>{word.part_of_speech}</span>}
                      {word.replaced && (
                        <span className={s.replaced}>
                          вместо <s lang="en">{word.replaced}</s>
                        </span>
                      )}
                    </div>
                    <h3 lang="en">{word.term}</h3>
                    <p className={s.translation}>{word.translation}</p>
                    {word.example && (
                      <p className={s.example} lang="en">
                        {highlightTerm(word.example, word.term).map((part, i) =>
                          part.hit ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>,
                        )}
                      </p>
                    )}
                    <button
                      type="button"
                      className={cx(s.addButton, isAdded && s.addButtonDone)}
                      disabled={isAdded || busy !== null}
                      onClick={() => void add([word])}
                    >
                      {isAdded ? "✓ В словаре" : busy === word.term ? "Добавляем…" : "+ В словарь"}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
