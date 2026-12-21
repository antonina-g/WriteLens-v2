"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ApiError, type CriterionName } from "@/lib/api";
import { CRITERIA, cx } from "@/lib/cefr";
import {
  buildSegments,
  locateAnnotations,
  type Annotation,
} from "@/lib/highlight";
import { vocabApi } from "@/lib/vocab";
import s from "./result.module.css";

type Props = {
  text: string;
  annotations: Annotation[];
  filter: CriterionName | "all";
  issuesOnly: boolean;
  essayId?: number;
};

// Короткое лексическое исправление можно сразу отправить в словарь
function canAddToVocab(a: Annotation) {
  return (
    a.kind === "issue" &&
    a.criterion === "lexical_resource" &&
    !!a.suggestion &&
    a.suggestion.length <= 60 &&
    a.suggestion.trim().split(/\s+/).length <= 6
  );
}

type Active = { index: number; rect: DOMRect; pinned: boolean };

export default function HighlightedText({
  text,
  annotations,
  filter,
  issuesOnly,
  essayId,
}: Props) {
  const [vocabState, setVocabState] = useState<Record<string, "busy" | "done">>({});

  async function addToVocab(a: Annotation) {
    if (!a.suggestion || vocabState[a.id]) return;
    setVocabState((prev) => ({ ...prev, [a.id]: "busy" }));
    try {
      await vocabApi.create({
        term: a.suggestion.replace(/[.!?]+$/, ""),
        replaced: a.quote.slice(0, 200),
        source_essay: essayId ?? null,
      });
      setVocabState((prev) => ({ ...prev, [a.id]: "done" }));
    } catch (cause) {
      // «уже есть в словаре» — тоже успех
      const done = cause instanceof ApiError && cause.status === 400;
      setVocabState((prev) => {
        const next = { ...prev };
        if (done) next[a.id] = "done";
        else delete next[a.id];
        return next;
      });
    }
  }

  const visible = useMemo(
    () =>
      annotations.filter(
        (a) =>
          (filter === "all" || a.criterion === filter) &&
          (!issuesOnly || a.kind === "issue"),
      ),
    [annotations, filter, issuesOnly],
  );

  const segments = useMemo(
    () => buildSegments(text, locateAnnotations(text, visible).ranges),
    [text, visible],
  );

  const [active, setActive] = useState<Active | null>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(
    null,
  );
  const popoverRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<number | undefined>(undefined);

  const close = useCallback(() => {
    window.clearTimeout(hideTimer.current);
    setActive(null);
    setPosition(null);
  }, []);

  // фильтр поменялся — старая подсказка уже не про то
  useEffect(close, [segments, close]);

  function open(index: number, element: HTMLElement, x?: number, y?: number, pinned = false) {
    window.clearTimeout(hideTimer.current);
    const rects = Array.from(element.getClientRects());
    const rect =
      (x !== undefined &&
        y !== undefined &&
        rects.find(
          (r) => x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2,
        )) ||
      rects[0] ||
      element.getBoundingClientRect();
    setActive({ index, rect, pinned });
  }

  function scheduleHide() {
    if (active?.pinned) return;
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(close, 140);
  }

  // ставим подсказку под (или над) выделенным фрагментом, не вылезая за экран
  useLayoutEffect(() => {
    if (!active || !popoverRef.current) return;
    const pop = popoverRef.current;
    const width = pop.offsetWidth;
    const height = pop.offsetHeight;
    const { rect } = active;
    const gap = 10;

    const fitsBelow = rect.bottom + gap + height < window.innerHeight - 8;
    const top = fitsBelow || rect.top - gap - height < 8
      ? rect.bottom + gap
      : rect.top - gap - height;

    const centered = rect.left + rect.width / 2 - width / 2;
    const left = Math.max(12, Math.min(centered, window.innerWidth - width - 12));

    setPosition({ top, left });
  }, [active]);

  useEffect(() => {
    if (!active) return;

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    function onPointer(event: MouseEvent) {
      const target = event.target as HTMLElement;
      if (popoverRef.current?.contains(target)) return;
      if (target.closest("[data-annotated]")) return;
      close();
    }

    window.addEventListener("scroll", close, { passive: true, capture: true });
    window.addEventListener("resize", close);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("resize", close);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [active, close]);

  useEffect(() => () => window.clearTimeout(hideTimer.current), []);

  const activeSegment = active ? segments[active.index] : null;

  return (
    <>
      <div className={s.essayText} lang="en">
        {segments.map((segment, index) => {
          if (!segment.annotations.length) {
            return <Fragment key={segment.start}>{segment.text}</Fragment>;
          }

          const main = segment.annotations[0];
          const label = segment.annotations
            .map(
              (a) =>
                `${a.kind === "issue" ? "Ошибка" : "Удачно"}: ${CRITERIA[a.criterion].label}`,
            )
            .join(", ");

          return (
            <mark
              key={segment.start}
              data-annotated=""
              tabIndex={0}
              aria-label={`${segment.text} — ${label}`}
              className={cx(
                s.mark,
                main.kind === "issue" ? s.markIssue : s.markGood,
                active?.index === index && s.markActive,
              )}
              onMouseEnter={(e) => {
                if (!active?.pinned) open(index, e.currentTarget, e.clientX, e.clientY);
              }}
              onMouseLeave={scheduleHide}
              onFocus={(e) => {
                if (!active?.pinned) open(index, e.currentTarget);
              }}
              onBlur={scheduleHide}
              onClick={(e) => open(index, e.currentTarget, e.clientX, e.clientY, true)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  open(index, e.currentTarget, undefined, undefined, true);
                }
              }}
            >
              {segment.text}
            </mark>
          );
        })}
      </div>

      {activeSegment && (
        <div
          ref={popoverRef}
          role="tooltip"
          className={s.popover}
          style={{
            top: position?.top ?? 0,
            left: position?.left ?? 0,
            visibility: position ? "visible" : "hidden",
          }}
          onMouseEnter={() => window.clearTimeout(hideTimer.current)}
          onMouseLeave={scheduleHide}
        >
          {activeSegment.annotations.map((a) => (
            <div key={a.id} className={s.popItem}>
              <div className={s.popHead}>
                <span className={cx(s.popKind, a.kind === "issue" ? s.popIssue : s.popGood)}>
                  {a.kind === "issue" ? "Ошибка" : "Удачно"}
                </span>
                <span className={s.popCriterion}>{CRITERIA[a.criterion].label}</span>
              </div>
              <p className={s.popAnalysis}>{a.analysis}</p>
              {a.suggestion && (
                <div className={s.popFix}>
                  <span>Как лучше</span>
                  <p lang="en">{a.suggestion}</p>
                </div>
              )}
              {canAddToVocab(a) && (
                <button
                  type="button"
                  className={s.popVocab}
                  disabled={!!vocabState[a.id]}
                  onClick={() => void addToVocab(a)}
                >
                  {vocabState[a.id] === "done"
                    ? "✓ В словаре"
                    : vocabState[a.id] === "busy"
                      ? "Добавляем…"
                      : "+ В словарь"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
