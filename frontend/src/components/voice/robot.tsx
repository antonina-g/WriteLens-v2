"use client";

import { useId } from "react";
import { cx } from "@/lib/cefr";
import s from "./voice.module.css";

export type RobotMood = "idle" | "listening" | "hearing" | "thinking" | "speaking";

const MOUTH = [0.55, 0.85, 1, 0.8, 0.5];

// Робот Lens — оригинальный персонаж WriteLens.
// variant="full" — с телом и реактивной струёй (летающая кнопка),
// variant="head" — только голова (в голосовой панели).
export default function Robot({
  variant = "full",
  mood = "idle",
  level = 0,
  look = { x: 0, y: 0 },
  size = 84,
}: {
  variant?: "full" | "head";
  mood?: RobotMood;
  level?: number;
  look?: { x: number; y: number };
  size?: number;
}) {
  const full = variant === "full";
  const viewBox = full ? "0 0 120 156" : "0 0 120 100";
  const height = full ? (size * 156) / 120 : (size * 100) / 120;
  const eyeX = look.x * 5;
  const eyeY = look.y * 3.5;
  const talking = mood === "speaking" || mood === "hearing";
  // уникальные id градиентов, чтобы два робота на странице не мешали друг другу
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = (name: string) => `${name}-${uid}`;

  return (
    <svg
      viewBox={viewBox}
      width={size}
      height={height}
      className={cx(s.robotSvg, s[`mood_${mood}`])}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id("lens-shell")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a678ff" />
          <stop offset="55%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#e64bf5" />
        </linearGradient>
        <linearGradient id={id("lens-body")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6d35e8" />
          <stop offset="100%" stopColor="#3b1590" />
        </linearGradient>
        <linearGradient id={id("lens-flame")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d6ff3d" />
          <stop offset="60%" stopColor="#d6ff3d" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#d6ff3d" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={id("lens-visor")} cx="50%" cy="35%" r="75%">
          <stop offset="0%" stopColor="#1d1530" />
          <stop offset="100%" stopColor="#07060b" />
        </radialGradient>
      </defs>

      {full && (
        <>
          {/* реактивная струя */}
          <path className={s.flame} d="M50 128 Q60 158 70 128 Z" fill={`url(#${id("lens-flame")})`} />
          {/* руки */}
          <rect className={s.armLeft} x="17" y="100" width="12" height="24" rx="6" fill="#5b21d6" />
          <rect className={s.armRight} x="91" y="100" width="12" height="24" rx="6" fill="#5b21d6" />
          {/* тело */}
          <rect x="50" y="88" width="20" height="8" rx="3" fill="#2a1060" />
          <rect x="30" y="94" width="60" height="36" rx="16" fill={`url(#${id("lens-body")})`} />
          <circle className={s.chest} cx="60" cy="112" r="6" fill="#d6ff3d" />
        </>
      )}

      {/* антенна */}
      <line x1="60" y1="22" x2="60" y2="9" stroke="#a678ff" strokeWidth="3" strokeLinecap="round" />
      <circle className={s.antenna} cx="60" cy="7" r="5" fill="#d6ff3d" />

      {/* уши */}
      <rect x="5" y="42" width="11" height="26" rx="5.5" fill="#5b21d6" />
      <rect x="104" y="42" width="11" height="26" rx="5.5" fill="#5b21d6" />

      {/* голова */}
      <rect x="13" y="20" width="94" height="70" rx="27" fill={`url(#${id("lens-shell")})`} />
      <ellipse cx="38" cy="30" rx="16" ry="5" fill="#fff" opacity="0.22" />

      {/* визор */}
      <rect x="23" y="32" width="74" height="48" rx="19" fill={`url(#${id("lens-visor")})`} />
      <rect
        x="23"
        y="32"
        width="74"
        height="48"
        rx="19"
        fill="none"
        stroke="rgba(214,255,61,0.18)"
        strokeWidth="1.5"
      />

      {/* глаза */}
      <g className={s.eyes} style={{ transform: `translate(${eyeX}px, ${eyeY}px)` }}>
        {mood === "thinking" ? (
          <>
            <path d="M36 54 Q43 47 50 54" stroke="#d6ff3d" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M70 54 Q77 47 84 54" stroke="#d6ff3d" strokeWidth="4" fill="none" strokeLinecap="round" />
          </>
        ) : (
          <g className={s.blink}>
            <rect x="37" y="43" width="12" height={mood === "hearing" ? 18 : 16} rx="6" fill="#d6ff3d" />
            <rect x="71" y="43" width="12" height={mood === "hearing" ? 18 : 16} rx="6" fill="#d6ff3d" />
            <circle cx="46" cy="47" r="2" fill="#fff" opacity="0.8" />
            <circle cx="80" cy="47" r="2" fill="#fff" opacity="0.8" />
          </g>
        )}
      </g>

      {/* рот: полоски прыгают от громкости голоса */}
      <g>
        {MOUTH.map((weight, i) => {
          const h = talking ? 3 + Math.min(1, level * 1.4) * 13 * weight : mood === "thinking" ? 3 : 3;
          return (
            <rect
              key={i}
              x={46 + i * 6}
              y={71 - h / 2}
              width="4"
              height={h}
              rx="2"
              fill={talking ? "#d6ff3d" : "rgba(214,255,61,0.55)"}
              className={mood === "thinking" ? s.mouthThink : undefined}
              style={mood === "thinking" ? { animationDelay: `${i * 0.12}s` } : undefined}
            />
          );
        })}
      </g>
    </svg>
  );
}
