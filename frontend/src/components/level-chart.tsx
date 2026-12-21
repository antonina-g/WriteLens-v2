"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { LEVELS, essayTitle, formatDate, formatShortDate } from "@/lib/cefr";
import type { Point } from "@/lib/stats";
import s from "./pages.module.css";

const HEIGHT = 300;
const PAD = { top: 18, right: 20, bottom: 36, left: 44 };

// Линия уровня по проверкам: одна серия, поэтому без легенды,
// подписи осей приглушённые, при наведении — перекрестие и подсказка.
export default function LevelChart({ points }: { points: Point[] }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(280, Math.round(entry.contentRect.width)));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const n = points.length;

  const x = (i: number) => PAD.left + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (level: number) => PAD.top + ((5 - level) / 5) * plotH;

  const line = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.index).toFixed(1)}`)
    .join(" ");
  const area =
    n > 1
      ? `${line} L${x(n - 1).toFixed(1)},${PAD.top + plotH} L${x(0).toFixed(1)},${PAD.top + plotH} Z`
      : "";

  // не больше ~6 подписей дат, чтобы не слипались
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 110))));

  function onMove(event: MouseEvent<SVGRectElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left + PAD.left;
    let nearest = 0;
    let best = Infinity;
    points.forEach((_, i) => {
      const d = Math.abs(x(i) - px);
      if (d < best) {
        best = d;
        nearest = i;
      }
    });
    setHover(nearest);
  }

  const active = hover !== null ? points[hover] : null;

  return (
    <div ref={wrapRef} className={s.chartWrap}>
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={`Динамика уровня: ${points.map((p) => p.level).join(", ")}`}
      >
        <defs>
          <linearGradient id="wl-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#d6ff3d" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#d6ff3d" stopOpacity="0" />
          </linearGradient>
        </defs>

        {LEVELS.map((level, i) => (
          <g key={level}>
            <line
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(i)}
              y2={y(i)}
              stroke="rgba(255,255,255,0.07)"
              strokeDasharray={i === 0 ? undefined : "3 5"}
            />
            <text
              x={PAD.left - 12}
              y={y(i) + 4}
              textAnchor="end"
              fill="#6d6880"
              fontSize="12"
              fontWeight="700"
            >
              {level}
            </text>
          </g>
        ))}

        {points.map((p, i) =>
          i % labelEvery === 0 || i === n - 1 ? (
            <text
              key={p.evaluation.id}
              x={x(i)}
              y={HEIGHT - 10}
              textAnchor={n === 1 ? "middle" : i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
              fill="#6d6880"
              fontSize="11"
              fontWeight="600"
            >
              {formatShortDate(p.evaluation.created_at)}
            </text>
          ) : null,
        )}

        {area && <path d={area} fill="url(#wl-area)" />}
        {n > 1 && (
          <path
            d={line}
            fill="none"
            stroke="#d6ff3d"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            style={{ filter: "drop-shadow(0 0 6px rgba(214,255,61,0.5))" }}
          />
        )}

        {active && hover !== null && (
          <line
            x1={x(hover)}
            x2={x(hover)}
            y1={PAD.top}
            y2={PAD.top + plotH}
            stroke="rgba(255,255,255,0.25)"
          />
        )}

        {points.map((p, i) => (
          <circle
            key={p.evaluation.id}
            cx={x(i)}
            cy={y(p.index)}
            r={hover === i ? 7 : 5}
            fill={hover === i ? "#d6ff3d" : "#07060b"}
            stroke="#d6ff3d"
            strokeWidth="2"
          />
        ))}

        <rect
          x={PAD.left - 10}
          y={PAD.top}
          width={plotW + 20}
          height={plotH}
          fill="transparent"
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
        />
      </svg>

      {active && hover !== null && (
        <div
          className={s.chartTip}
          style={{
            left: Math.min(Math.max(x(hover), 90), width - 90),
            top: y(active.index) - 14,
          }}
        >
          <strong>{active.level}</strong>
          <span>{essayTitle(active.essay)}</span>
          <small>{formatDate(active.evaluation.created_at)}</small>
        </div>
      )}
    </div>
  );
}
