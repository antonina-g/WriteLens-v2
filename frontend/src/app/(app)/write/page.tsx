"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "@/components/app-shell";
import { Arrow, Orb } from "@/components/bits";
import ResultView from "@/components/result-view";
import ui from "@/components/ui.module.css";
import { essaysApi, type Essay, type Evaluation } from "@/lib/api";
import { cx, plural, wordCount } from "@/lib/cefr";
import s from "./write.module.css";

const DRAFT_KEY = "writelens.draft";

const SAMPLE = {
  title: "Social media: harm or good?",
  prompt:
    "Some people think that social media does more harm than good. To what extent do you agree or disagree?",
  text: `Nowadays social media is a big part of our life. Almost every person have an account in Instagram or TikTok, and many people spend there several hours every day. In this essay I will discuss if social media does more harm than good.

On the one hand, social media helps people to stay in touch with friends and family who lives far away. It is also a good place for finding information and learning new things. For example, I learned a lot about programming from short videos.

On the other hand, social media can be very addictive. People compare their life with the perfect pictures of others and they feel themselves unhappy. Moreover, there is a lot of fake news which spreads very fast.

In conclusion, I think that social media is not harmful by itself, but people should use it more careful and control the time they spend online.`,
};

const STAGES = [
  "Читаем текст целиком",
  "Проверяем грамматику",
  "Оцениваем словарный запас",
  "Смотрим на структуру и связки",
  "Сверяем с уровнями CEFR",
  "Подбираем исправления",
  "Собираем отзыв",
];

type Phase = "idle" | "saving" | "evaluating" | "done" | "error";

export default function WritePage() {
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ essay: Essay; snapshot: string } | null>(null);
  const [result, setResult] = useState<{ essay: Essay; evaluation: Evaluation } | null>(
    null,
  );
  const resultRef = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  const words = wordCount(text);
  const busy = phase === "saving" || phase === "evaluating";

  // черновик: восстанавливаем и сохраняем
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as Partial<typeof SAMPLE>;
        setTitle(draft.title ?? "");
        setPrompt(draft.prompt ?? "");
        setText(draft.text ?? "");
      }
    } catch {
      /* нет доступа к хранилищу — работаем без черновика */
    }
    loaded.current = true;
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ title, prompt, text }));
      } catch {
        /* ничего страшного */
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [title, prompt, text]);

  useEffect(() => {
    if (phase === "done") {
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [phase]);

  async function handleSubmit(event?: FormEvent) {
    event?.preventDefault();
    if (busy || !text.trim()) return;

    setError("");
    const snapshot = JSON.stringify({ title, prompt, text });

    try {
      // если текст не меняли после прошлой попытки — не создаём эссе заново
      let essay = saved?.snapshot === snapshot ? saved.essay : null;
      if (!essay) {
        setPhase("saving");
        essay = await essaysApi.create({
          title: title.trim(),
          prompt: prompt.trim(),
          text,
        });
        setSaved({ essay, snapshot });
      }

      setPhase("evaluating");
      const evaluation = await essaysApi.evaluate(essay.id);
      setResult({ essay, evaluation });
      setPhase("done");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Не удалось проверить эссе.",
      );
      setPhase("error");
    }
  }

  function reset() {
    setTitle("");
    setPrompt("");
    setText("");
    setSaved(null);
    setResult(null);
    setError("");
    setPhase("idle");
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ок */
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className={s.page}>
      {/* ---------- хиро ---------- */}
      <section className={s.hero}>
        <Orb size={620} className={s.orb} />

        <div className={s.heroCopy}>
          <p className={ui.eyebrow}>
            {user.first_name ? `Привет, ${user.first_name}` : "Новое эссе"} · проверка
            текста
          </p>
          <h1 className={cx(ui.display, s.heroTitle)}>
            Пиши.
            <br />
            <span className={ui.lime}>Проверяй.</span>
            <br />
            Расти.
          </h1>
          <p className={s.heroText}>
            Вставьте эссе на английском — ИИ оценит его по CEFR, подсветит ошибки
            и объяснит каждую.
          </p>
        </div>

        <div className={cx(ui.ticket, s.heroTicket)} aria-hidden="true">
          A1 → C2
          <small>Грамматика · лексика · связность</small>
        </div>

        <div className={s.badge} aria-hidden="true">
          <svg viewBox="0 0 120 120">
            <defs>
              <path id="badge-circle" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" />
            </defs>
            <text>
              <textPath href="#badge-circle" textLength="284" lengthAdjust="spacing">
                WRITE • CHECK • GROW • REPEAT •
              </textPath>
            </text>
          </svg>
          <span>✦</span>
        </div>
      </section>

      {/* ---------- редактор ---------- */}
      <form className={cx(ui.card, s.editor)} onSubmit={handleSubmit}>
        <div className={s.editorMain}>
          <label className={ui.field}>
            <span className={s.editorLabel}>
              <span className={ui.label}>Текст эссе</span>
              <span className={s.counter}>
                {words} {plural(words, ["слово", "слова", "слов"])} · {text.length}{" "}
                {plural(text.length, ["символ", "символа", "символов"])}
              </span>
            </span>
            <textarea
              className={cx(ui.textarea, s.essayInput)}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Start writing your essay here…"
              lang="en"
              spellCheck={false}
              required
              disabled={busy}
            />
          </label>

          {words > 0 && words < 50 && (
            <p className={s.warn}>
              Коротковато: для надёжной оценки лучше от 120 слов.
            </p>
          )}
        </div>

        <aside className={s.editorSide}>
          <label className={ui.field}>
            <span className={ui.label}>Название</span>
            <input
              className={ui.input}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Необязательно"
              maxLength={200}
              disabled={busy}
            />
          </label>

          <label className={ui.field}>
            <span className={ui.label}>Задание</span>
            <textarea
              className={cx(ui.textarea, s.promptInput)}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Например: Some people think… To what extent do you agree?"
              lang="en"
              disabled={busy}
            />
            <span className={s.hint}>
              Если указать — дополнительно оценим, раскрыта ли тема.
            </span>
          </label>

          <ul className={s.tips}>
            <li>
              <strong>120–350</strong> слов — оптимальный объём
            </li>
            <li>
              <strong>3 критерия</strong> + задание, если оно есть
            </li>
            <li>
              <strong>~30–90 сек</strong> — столько думает модель
            </li>
          </ul>
        </aside>

        <div className={s.editorBar}>
          <div className={s.barLeft}>
            <button
              type="button"
              className={ui.btnGhost}
              disabled={busy}
              onClick={() => {
                setTitle(SAMPLE.title);
                setPrompt(SAMPLE.prompt);
                setText(SAMPLE.text);
              }}
            >
              Вставить пример
            </button>
            {(text || title || prompt) && (
              <button type="button" className={ui.btnGhost} disabled={busy} onClick={reset}>
                Очистить
              </button>
            )}
          </div>

          <button
            type="submit"
            className={cx(ui.btnLime, s.submit)}
            disabled={busy || !text.trim()}
          >
            {phase === "saving"
              ? "Сохраняем…"
              : phase === "evaluating"
                ? "Проверяем…"
                : result
                  ? "Проверить снова"
                  : "Проверить эссе"}
            {busy ? <span className={ui.spinner} aria-hidden="true" /> : <Arrow />}
          </button>
        </div>
      </form>

      {busy && <Evaluating />}

      {phase === "error" && (
        <div className={s.errorBox} role="alert">
          <p className={ui.error}>{error}</p>
          <button type="button" className={ui.btnGhost} onClick={() => void handleSubmit()}>
            Попробовать снова
          </button>
        </div>
      )}

      {result && phase !== "evaluating" && (
        <div ref={resultRef} className={s.resultWrap}>
          <ResultView
            essay={result.essay}
            evaluation={result.evaluation}
            actions={
              <>
                <button type="button" className={ui.btnLime} onClick={reset}>
                  Новое эссе <Arrow />
                </button>
                <Link href={`/essays/${result.essay.id}`} className={ui.btnGhost}>
                  Страница эссе
                </Link>
                <Link href="/stats" className={ui.btnGhost}>
                  Статистика
                </Link>
              </>
            }
          />
        </div>
      )}
    </div>
  );
}

function Evaluating() {
  const [step, setStep] = useState(0);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const tick = window.setInterval(() => setSeconds((n) => n + 1), 1000);
    const stage = window.setInterval(
      () => setStep((n) => Math.min(n + 1, STAGES.length - 1)),
      4500,
    );
    return () => {
      window.clearInterval(tick);
      window.clearInterval(stage);
    };
  }, []);

  return (
    <section className={s.evaluating} role="status" aria-live="polite">
      <Orb size={220} className={s.evalOrb} style={{ position: "relative" }} />
      <div className={s.evalCopy}>
        <p className={ui.eyebrow}>ИИ анализирует текст · {seconds} сек</p>
        <h2 className={cx(ui.display, s.evalTitle)} key={step}>
          {STAGES[step]}
          <span className={ui.lime}>…</span>
        </h2>
        <div className={s.evalSteps} aria-hidden="true">
          {STAGES.map((stage, i) => (
            <span key={stage} className={cx(i < step && s.stepDone, i === step && s.stepNow)} />
          ))}
        </div>
        <p className={s.evalNote}>
          Не закрывайте страницу — обычно это занимает до полутора минут.
        </p>
      </div>
    </section>
  );
}
