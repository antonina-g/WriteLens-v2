"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Arrow } from "@/components/bits";
import { EmptyState, Loading } from "@/components/page-head";
import ui from "@/components/ui.module.css";
import s from "@/components/vocab/vocab.module.css";
import { cx, plural } from "@/lib/cefr";
import {
  checkAnswer,
  highlightTerm,
  isDue,
  shuffle,
  vocabApi,
  type VocabWord,
} from "@/lib/vocab";

type Mode = "cards" | "quiz" | "write";
type Result = { word: VocabWord; known: boolean };

const SESSION_SIZE = 20;

const MODES: { key: Mode; title: string; text: string; icon: string }[] = [
  { key: "cards", title: "Карточки", text: "Переворачивайте и отмечайте: знаю или ещё учу.", icon: "⟲" },
  { key: "quiz", title: "Тест", text: "Выберите правильный перевод из четырёх.", icon: "◉" },
  { key: "write", title: "Письмо", text: "Напишите слово по переводу — самый честный режим.", icon: "✎" },
];

export default function StudyPage() {
  const [words, setWords] = useState<VocabWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<Mode | null>(null);
  const [queue, setQueue] = useState<VocabWord[]>([]);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Result[]>([]);
  const requeued = useRef<Set<number>>(new Set());

  useEffect(() => {
    vocabApi
      .list()
      .then(setWords)
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Не удалось загрузить слова."))
      .finally(() => setLoading(false));
  }, []);

  const withTranslation = useMemo(() => words.filter((w) => w.translation.trim()), [words]);
  const due = words.filter(isDue);

  function start(next: Mode, scope: "due" | "all") {
    const source = next === "cards" ? words : withTranslation;
    const pool = scope === "due" ? source.filter(isDue) : source;
    // сначала те, что пора повторять, затем остальные
    const ordered = [...shuffle(pool.filter(isDue)), ...shuffle(pool.filter((w) => !isDue(w)))];
    setQueue(ordered.slice(0, SESSION_SIZE));
    setIndex(0);
    setResults([]);
    requeued.current = new Set();
    setMode(next);
  }

  const answer = useCallback(
    (known: boolean) => {
      const word = queue[index];
      if (!word) return;
      // результат сохраняем на сервере, не дожидаясь ответа
      vocabApi
        .review(word.id, known)
        .then((updated) => setWords((list) => list.map((w) => (w.id === updated.id ? updated : w))))
        .catch(() => null);

      setResults((list) => [...list, { word, known }]);
      // незнакомое слово один раз возвращаем в конец сессии
      if (!known && !requeued.current.has(word.id)) {
        requeued.current.add(word.id);
        setQueue((q) => [...q, word]);
      }
      setIndex((i) => i + 1);
    },
    [queue, index],
  );

  if (loading) return <Loading label="Достаём карточки…" />;
  if (error) return <p className={ui.error}>{error}</p>;

  if (words.length === 0) {
    return (
      <div className={s.page}>
        <EmptyState
          title="Нечего учить"
          text="Сначала добавьте слова в словарь — из эссе или вручную."
          action={
            <Link href="/vocab" className={ui.btnLime}>
              В словарь <Arrow />
            </Link>
          }
        />
      </div>
    );
  }

  /* ---------- выбор режима ---------- */
  if (!mode) {
    return (
      <div className={s.page}>
        <Link href="/vocab" className={s.back}>
          ← Словарь
        </Link>
        <header className={s.studyHead}>
          <p className={ui.eyebrow}>Тренировка</p>
          <h1 className={cx(ui.display, s.studyTitle)}>
            Как будем <span className={ui.lime}>учить?</span>
          </h1>
          <p className={s.muted}>
            {due.length
              ? `${due.length} ${plural(due.length, ["слово ждёт", "слова ждут", "слов ждут"])} повторения. Сессия — до ${SESSION_SIZE} слов.`
              : "Все слова повторены вовремя. Можно потренировать их ещё раз."}
          </p>
        </header>

        <div className={s.modes}>
          {MODES.map((item) => {
            const pool = item.key === "cards" ? words : withTranslation;
            const disabled = item.key === "quiz" ? withTranslation.length < 4 : pool.length === 0;
            const poolDue = pool.filter(isDue).length;
            return (
              <article key={item.key} className={cx(s.mode, disabled && s.modeDisabled)}>
                <span className={s.modeIcon} aria-hidden="true">
                  {item.icon}
                </span>
                <h2>{item.title}</h2>
                <p>{item.text}</p>
                {disabled ? (
                  <p className={s.modeNote}>Нужно минимум 4 слова с переводом</p>
                ) : (
                  <div className={s.modeButtons}>
                    {poolDue > 0 && (
                      <button type="button" className={ui.btnLime} onClick={() => start(item.key, "due")}>
                        Повторить {poolDue} <Arrow />
                      </button>
                    )}
                    <button
                      type="button"
                      className={poolDue > 0 ? ui.btnGhost : ui.btnLime}
                      onClick={() => start(item.key, "all")}
                    >
                      Все слова {poolDue === 0 && <Arrow />}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  /* ---------- итог ---------- */
  const current = queue[index];
  if (!current) {
    const firstTry = new Map<number, boolean>();
    for (const r of results) if (!firstTry.has(r.word.id)) firstTry.set(r.word.id, r.known);
    const knownCount = [...firstTry.values()].filter(Boolean).length;
    const total = firstTry.size;
    const missed = queue.filter((w, i) => queue.indexOf(w) === i && firstTry.get(w.id) === false);

    return (
      <div className={cx(s.page, s.done)}>
        <p className={ui.eyebrow}>Сессия завершена</p>
        <span className={s.doneScore}>
          {knownCount}
          <small>/{total}</small>
        </span>
        <h1 className={cx(ui.display, s.studyTitle)}>
          {knownCount === total ? (
            <>
              Чисто. <span className={ui.lime}>Без ошибок!</span>
            </>
          ) : (
            <>
              Хорошая <span className={ui.lime}>работа.</span>
            </>
          )}
        </h1>
        {missed.length > 0 && (
          <div className={s.missed}>
            <span className={ui.label}>Вернутся завтра</span>
            <div>
              {missed.map((w) => (
                <span key={w.id} className={s.missedChip} lang="en">
                  {w.term} <em>{w.translation}</em>
                </span>
              ))}
            </div>
          </div>
        )}
        <div className={s.modeButtons}>
          <button type="button" className={ui.btnLime} onClick={() => setMode(null)}>
            Ещё тренировка <Arrow />
          </button>
          <Link href="/vocab" className={ui.btnGhost}>
            В словарь
          </Link>
        </div>
      </div>
    );
  }

  /* ---------- сессия ---------- */
  const progress = Math.min(1, index / queue.length);

  return (
    <div className={cx(s.page, s.session)}>
      <div className={s.sessionBar}>
        <button type="button" className={s.back} onClick={() => setMode(null)}>
          ← Режимы
        </button>
        <span className={s.counter}>
          {index + 1} / {queue.length}
        </span>
      </div>
      <div className={s.progress} aria-hidden="true">
        <i style={{ width: `${progress * 100}%` }} />
      </div>

      {mode === "cards" && <Flashcard key={`${current.id}-${index}`} word={current} onAnswer={answer} />}
      {mode === "quiz" && (
        <Quiz key={`${current.id}-${index}`} word={current} pool={withTranslation} onAnswer={answer} />
      )}
      {mode === "write" && <Write key={`${current.id}-${index}`} word={current} onAnswer={answer} />}
    </div>
  );
}

/* ================= карточки ================= */

function Flashcard({ word, onAnswer }: { word: VocabWord; onAnswer: (known: boolean) => void }) {
  const [flipped, setFlipped] = useState(false);
  const [leaving, setLeaving] = useState<"left" | "right" | null>(null);

  const decide = useCallback(
    (known: boolean) => {
      if (leaving) return;
      setLeaving(known ? "right" : "left");
      window.setTimeout(() => onAnswer(known), 260);
    },
    [leaving, onAnswer],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement) return;
      const onButton = event.target instanceof HTMLButtonElement;
      if (event.code === "Space" || event.key === "Enter") {
        // на кнопке пробел и Enter и так нажимают её — не дублируем
        if (onButton) return;
        event.preventDefault();
        setFlipped((f) => !f);
      } else if (event.key === "ArrowLeft" || event.key === "1") {
        decide(false);
      } else if (event.key === "ArrowRight" || event.key === "2") {
        decide(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide]);

  return (
    <div className={s.cardStage}>
      <button
        type="button"
        className={cx(s.flip, flipped && s.flipped, leaving === "left" && s.leaveLeft, leaving === "right" && s.leaveRight)}
        onClick={() => setFlipped((f) => !f)}
        aria-label={flipped ? "Показать слово" : "Показать перевод"}
      >
        <span className={s.flipInner}>
          <span className={cx(s.face, s.faceFront)}>
            {word.part_of_speech && <span className={s.pos}>{word.part_of_speech}</span>}
            <strong lang="en">{word.term}</strong>
            <em>Нажмите или пробел — перевернуть</em>
          </span>
          <span className={cx(s.face, s.faceBack)}>
            <strong>{word.translation || "— без перевода —"}</strong>
            {word.definition && (
              <span className={s.definition} lang="en">
                {word.definition}
              </span>
            )}
            {word.example && (
              <span className={s.example} lang="en">
                {highlightTerm(word.example, word.term).map((part, i) =>
                  part.hit ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>,
                )}
              </span>
            )}
            {word.replaced && (
              <span className={s.replaced}>
                в эссе было: <s lang="en">{word.replaced}</s>
              </span>
            )}
          </span>
        </span>
      </button>

      <div className={s.answerRow}>
        <button type="button" className={cx(s.answer, s.answerNo)} onClick={() => decide(false)}>
          <kbd>←</kbd> Ещё учу
        </button>
        <button type="button" className={cx(s.answer, s.answerYes)} onClick={() => decide(true)}>
          Знаю <kbd>→</kbd>
        </button>
      </div>
    </div>
  );
}

/* ================= тест ================= */

function Quiz({
  word,
  pool,
  onAnswer,
}: {
  word: VocabWord;
  pool: VocabWord[];
  onAnswer: (known: boolean) => void;
}) {
  const options = useMemo(() => {
    const others = shuffle(
      pool.filter(
        (w) => w.id !== word.id && w.translation.trim().toLowerCase() !== word.translation.trim().toLowerCase(),
      ),
    ).slice(0, 3);
    return shuffle([word, ...others]);
  }, [word, pool]);
  const [picked, setPicked] = useState<number | null>(null);

  function pick(option: VocabWord) {
    if (picked !== null) return;
    setPicked(option.id);
    const correct = option.id === word.id;
    window.setTimeout(() => onAnswer(correct), correct ? 700 : 1500);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const n = Number(event.key);
      if (n >= 1 && n <= options.length) pick(options[n - 1]);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className={s.cardStage}>
      <div className={cx(s.questionCard)}>
        {word.part_of_speech && <span className={s.pos}>{word.part_of_speech}</span>}
        <strong lang="en">{word.term}</strong>
        <em>Выберите перевод</em>
      </div>
      <div className={s.options}>
        {options.map((option, i) => {
          const state =
            picked === null
              ? ""
              : option.id === word.id
                ? s.optionRight
                : option.id === picked
                  ? s.optionWrong
                  : s.optionDim;
          return (
            <button
              key={option.id}
              type="button"
              className={cx(s.option, state)}
              onClick={() => pick(option)}
              disabled={picked !== null}
            >
              <kbd>{i + 1}</kbd>
              {option.translation}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ================= письмо ================= */

function Write({ word, onAnswer }: { word: VocabWord; onAnswer: (known: boolean) => void }) {
  const [value, setValue] = useState("");
  const [verdict, setVerdict] = useState<"exact" | "close" | "wrong" | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (verdict) {
      onAnswer(verdict !== "wrong");
      return;
    }
    if (!value.trim()) return;
    setVerdict(checkAnswer(value, word.term));
  }

  return (
    <div className={s.cardStage}>
      <div className={s.questionCard}>
        <strong>{word.translation}</strong>
        {word.definition && (
          <span className={s.definition} lang="en">
            {word.definition}
          </span>
        )}
        <em>Напишите это слово по-английски</em>
      </div>

      <form className={s.writeForm} onSubmit={submit}>
        <input
          ref={inputRef}
          className={cx(
            ui.input,
            s.writeInput,
            verdict === "exact" && s.writeRight,
            verdict === "close" && s.writeClose,
            verdict === "wrong" && s.writeWrong,
          )}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          readOnly={verdict !== null}
          lang="en"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Ваш ответ"
        />
        <button type="submit" className={ui.btnLime}>
          {verdict ? "Дальше" : "Проверить"} <Arrow />
        </button>
      </form>

      {verdict && (
        <p
          className={cx(
            s.verdict,
            verdict === "exact" && s.verdictRight,
            verdict === "close" && s.verdictClose,
            verdict === "wrong" && s.verdictWrong,
          )}
          role="status"
        >
          {verdict === "exact" && "Верно!"}
          {verdict === "close" && (
            <>
              Почти — засчитано. Правильно: <b lang="en">{word.term}</b>
            </>
          )}
          {verdict === "wrong" && (
            <>
              Правильно: <b lang="en">{word.term}</b>
            </>
          )}
        </p>
      )}
    </div>
  );
}
