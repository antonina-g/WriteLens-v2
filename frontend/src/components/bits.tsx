import Link from "next/link";
import type { CSSProperties } from "react";
import type { CriterionName } from "@/lib/api";
import ui from "./ui.module.css";

export function Orb({
  size,
  className,
  style,
}: {
  size: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      className={`${ui.orb} ${className ?? ""}`}
      style={{ width: size, ...style }}
      aria-hidden="true"
    >
      <div className={ui.orbGlow} />
      <div className={ui.orbRing} />
      <div className={ui.orbRing} />
    </div>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={className}
      aria-label="WriteLens — на главную"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        color: "var(--wl-text)",
        textDecoration: "none",
        fontFamily: "var(--wl-display)",
        fontStyle: "italic",
        fontWeight: 900,
        fontSize: 24,
        letterSpacing: "0.01em",
        textTransform: "uppercase",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          display: "grid",
          placeItems: "center",
          width: 30,
          height: 30,
          borderRadius: 7,
          background: "var(--wl-lime)",
          color: "var(--wl-ink)",
          fontSize: 18,
        }}
      >
        w.
      </span>
      WriteLens
      <sup style={{ fontSize: 10, marginLeft: -6, fontStyle: "normal" }}>®</sup>
    </Link>
  );
}

export function Arrow() {
  return (
    <span className={ui.arrow} aria-hidden="true">
      ↗
    </span>
  );
}

// Иконки критериев — тонкие линии, как в блоке «The Experience»
export function CriterionIcon({
  name,
  size = 34,
}: {
  name: CriterionName;
  size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 40 40",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (name) {
    case "grammar":
      return (
        <svg {...common}>
          <path d="M13 8c-4 0-5 2-5 5v4c0 2-1 3-3 3 2 0 3 1 3 3v4c0 3 1 5 5 5" />
          <path d="M27 8c4 0 5 2 5 5v4c0 2 1 3 3 3-2 0-3 1-3 3v4c0 3-1 5-5 5" />
          <path d="M20 13v14M14 20h12M15.8 15.8l8.4 8.4M24.2 15.8l-8.4 8.4" />
        </svg>
      );
    case "lexical_resource":
      return (
        <svg {...common}>
          <ellipse cx="20" cy="10" rx="12" ry="4" />
          <path d="M8 10v7c0 2.2 5.4 4 12 4s12-1.8 12-4v-7" />
          <path d="M8 17v7c0 2.2 5.4 4 12 4s12-1.8 12-4v-7" />
          <path d="M8 24v6c0 2.2 5.4 4 12 4s12-1.8 12-4v-6" />
        </svg>
      );
    case "coherence_cohesion":
      return (
        <svg {...common}>
          <path d="M17 23l6-6" />
          <path d="M19 13l3-3a6 6 0 0 1 8.5 8.5l-3 3" />
          <path d="M21 27l-3 3a6 6 0 0 1-8.5-8.5l3-3" />
          <circle cx="32" cy="32" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
        </svg>
      );
    case "task_response":
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="13" />
          <circle cx="20" cy="20" r="8" />
          <circle cx="20" cy="20" r="3" />
          <path d="M20 3v5M20 32v5M3 20h5M32 20h5" />
        </svg>
      );
  }
}
