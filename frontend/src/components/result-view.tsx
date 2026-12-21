"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import type { CriterionName, Evaluation } from "@/lib/api";
import {
  CRITERIA,
  LEVEL_INFO,
  LEVELS,
  RATINGS,
  cx,
  formatDate,
  isLevel,
  levelIndex,
  plural,
  sortCriteria,
  wordCount,
} from "@/lib/cefr";
import { collectAnnotations } from "@/lib/highlight";
import { CriterionIcon } from "./bits";
import HighlightedText from "./highlighted-text";
import VocabSuggestions from "./vocab/vocab-suggestions";
import ui from "./ui.module.css";
import s from "./result.module.css";

type Props = {
  essay: { text: string; prompt: string; id?: number };
  evaluation: Evaluation;
  actions?: ReactNode;
};

export default function ResultView({ essay, evaluation, actions }: Props) {
  const criteria = useMemo(() => sortCriteria(evaluation.criteria), [evaluation]);
  const annotations = useMemo(() => collectAnnotations(criteria), [criteria]);
  const [filter, setFilter] = useState<CriterionName | "all">("all");
  const [issuesOnly, setIssuesOnly] = useState(false);
  const textRef = useRef<HTMLElement>(null);

  const overall = isLevel(evaluation.overall_level) ? evaluation.overall_level : null;
  const overallIndex = levelIndex(overall ?? "");
  const issues = annotations.filter((a) => a.kind === "issue").length;
  const strengths = annotations.length - issues;
  const words = wordCount(essay.text);

  function showInText(name: CriterionName) {
    setFilter(name);
    setIssuesOnly(false);
    textRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className={s.result}>
      {/* ---------- фиолетовая полоса как «LINEUP» на референсе ---------- */}
      <section className={s.band} aria-label="Итоговый уровень">
        <div className={s.bandGlow} aria-hidden="true" />

        <div className={s.bandLeft}>
          <p className={s.bandEyebrow}>
            Результат проверки <span aria-hidden="true">↗</span>
          </p>

          <ul className={s.lineup}>
            {criteria.map((c) => (
              <li key={c.name}>
                <button type="button" onClick={() => showInText(c.name)}>
                  <span className={s.lineupName}>{CRITERIA[c.name].label}</span>
                  <span className={s.lineupTag}>
                    {c.level ?? (c.rating ? RATINGS[c.rating].label : "")}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <p className={s.bandMeta}>
            {formatDate(evaluation.completed_at ?? evaluation.created_at)} ·{" "}
            {words} {plural(words, ["слово", "слова", "слов"])}
          </p>
        </div>

        <div className={s.bandRight}>
          <span className={s.bigLevel}>{overall ?? "—"}</span>
          <div className={cx(ui.ticket, s.levelTicket)}>
            Общий
            <br />
            уровень
            <small>{overall ? `${LEVEL_INFO[overall].title} · CEFR` : "CEFR"}</small>
          </div>
        </div>

        <div className={s.scale} aria-label={`Шкала CEFR, текущий уровень ${overall ?? "не определён"}`}>
          {LEVELS.map((level, i) => (
            <div
              key={level}
              className={cx(
                s.scaleStep,
                i <= overallIndex && s.scaleFilled,
                i === overallIndex && s.scaleCurrent,
              )}
            >
              <span>{level}</span>
              <small>{LEVEL_INFO[level].title}</small>
            </div>
          ))}
        </div>

        <div className={s.sideTab} aria-hidden="true">
          <span>CEFR</span>
          <span>•</span>
          <span>A1 — C2</span>
          <span>•</span>
          <span>WriteLens</span>
        </div>
      </section>

      {/* ---------- карточки критериев ---------- */}
      <div className={s.sectionHead}>
        <p className={ui.eyebrow}>Разбор по критериям</p>
        <span>Нажмите на критерий, чтобы увидеть его в тексте</span>
      </div>

      <div className={cx(s.cards, criteria.length === 4 && s.cardsFour)}>
        {criteria.map((c) => {
          const idx = levelIndex(c.level);
          const cIssues = c.evidence.filter((e) => e.suggestion).length;
          const cGood = c.evidence.length - cIssues;

          return (
            <article key={c.name} className={cx(ui.card, s.criterion)}>
              <div className={s.criterionTop}>
                <span className={s.criterionIcon}>
                  <CriterionIcon name={c.name} />
                </span>
                {c.level ? (
                  <span className={ui.levelChip}>{c.level}</span>
                ) : c.rating ? (
                  <span className={cx(ui.chip, s.ratingChip)}>{RATINGS[c.rating].label}</span>
                ) : null}
              </div>

              <h3 className={s.criterionTitle}>{CRITERIA[c.name].label}</h3>
              <p className={s.criterionSub}>{CRITERIA[c.name].description}</p>

              {c.level ? (
                <div className={s.meter} aria-hidden="true">
                  {LEVELS.map((level, i) => (
                    <span key={level} className={cx(i <= idx && s.meterOn)} />
                  ))}
                </div>
              ) : c.rating ? (
                <div className={s.meter} aria-hidden="true">
                  {[1, 2, 3, 4].map((n) => (
                    <span
                      key={n}
                      className={cx(n <= RATINGS[c.rating!].score && s.meterOn)}
                    />
                  ))}
                </div>
              ) : null}

              <p className={s.rationale}>{c.rationale}</p>

              <details className={s.details}>
                <summary>
                  Примеры из текста
                  <span>
                    {cIssues > 0 && (
                      <em className={s.countIssue}>
                        {cIssues} {plural(cIssues, ["ошибка", "ошибки", "ошибок"])}
                      </em>
                    )}
                    {cGood > 0 && <em className={s.countGood}>{cGood} удачно</em>}
                  </span>
                </summary>
                <ul>
                  {c.evidence.map((e, i) => (
                    <li key={i}>
                      <q lang="en">{e.quote}</q>
                      <p>{e.analysis}</p>
                      {e.suggestion && (
                        <p className={s.fix} lang="en">
                          → {e.suggestion}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </details>

              <button
                type="button"
                className={s.showButton}
                onClick={() => showInText(c.name)}
              >
                Показать в тексте ↓
              </button>
            </article>
          );
        })}
      </div>

      {/* ---------- текст с подсветкой ---------- */}
      <section ref={textRef} className={s.textSection} aria-labelledby="text-title">
        <div className={s.textHead}>
          <div>
            <p className={ui.eyebrow}>Текст с подсветкой</p>
            <h2 id="text-title" className={cx(ui.display, s.textTitle)}>
              Наведите на <span className={ui.lime}>выделение</span>
            </h2>
          </div>

          <div className={s.legend}>
            <span>
              <i className={s.legendIssue} /> Ошибка · {issues}
            </span>
            <span>
              <i className={s.legendGood} /> Удачно · {strengths}
            </span>
          </div>
        </div>

        <div className={s.filters} role="group" aria-label="Фильтр подсветки">
          <button
            type="button"
            className={cx(s.filter, filter === "all" && s.filterOn)}
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
          >
            Все
          </button>
          {criteria.map((c) => (
            <button
              key={c.name}
              type="button"
              className={cx(s.filter, filter === c.name && s.filterOn)}
              aria-pressed={filter === c.name}
              onClick={() => setFilter(c.name)}
            >
              {CRITERIA[c.name].label}
            </button>
          ))}
          <label className={s.toggle}>
            <input
              type="checkbox"
              checked={issuesOnly}
              onChange={(e) => setIssuesOnly(e.target.checked)}
            />
            <span aria-hidden="true" />
            Только ошибки
          </label>
        </div>

        <div className={cx(ui.card, s.textCard)}>
          {essay.prompt.trim() && (
            <p className={s.prompt}>
              <span>Задание</span>
              {essay.prompt}
            </p>
          )}
          <HighlightedText
            text={essay.text}
            annotations={annotations}
            filter={filter}
            issuesOnly={issuesOnly}
            essayId={essay.id}
          />
        </div>
      </section>

      {/* ---------- отзыв и следующий шаг ---------- */}
      <section className={s.bottom}>
        <div className={s.feedback}>
          <p className={ui.eyebrow}>Общий отзыв</p>
          <h2 className={cx(ui.display, s.feedbackTitle)}>
            Всё, что нужно
            <br />
            знать о тексте
          </h2>
          <div className={s.feedbackText}>
            {evaluation.feedback
              .split(/\n+/)
              .filter(Boolean)
              .map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
          </div>

          <div className={s.stickers} aria-hidden="true">
            <span className={cx(s.sticker, s.stickerCoral)}>
              {issues} {plural(issues, ["ошибка", "ошибки", "ошибок"])}
            </span>
            <span className={cx(s.sticker, s.stickerLime)}>{words} слов</span>
            <span className={cx(s.sticker, s.stickerViolet)}>{overall ?? "—"}</span>
          </div>
        </div>

        <aside className={s.next}>
          <h3>Следующий шаг</h3>
          <p>
            Исправьте отмеченные места и проверьте текст ещё раз — так прогресс
            будет виден в статистике.
          </p>
          <div className={s.nextActions}>{actions}</div>
        </aside>
      </section>

      {essay.id !== undefined && <VocabSuggestions key={evaluation.id} essayId={essay.id} />}
    </div>
  );
}
