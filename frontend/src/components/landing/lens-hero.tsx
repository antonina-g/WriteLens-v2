"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef } from "react";
import { cx } from "@/lib/cefr";
import { Arrow } from "../bits";
import ui from "../ui.module.css";
import s from "./landing.module.css";

// Текст на фоне. err — ошибка и исправление, good — удачное место.
type Token = string | { err: string; fix: string } | { good: string };

const ESSAY: Token[] = [
  "Nowadays ",
  { err: "technology change", fix: "technology changes" },
  " our life very fast. Many people ",
  { err: "thinks", fix: "think" },
  " that smartphones make us ",
  { err: "more lonely", fix: "lonelier" },
  ", but ",
  { err: "I am not agree", fix: "I disagree" },
  ". ",
  { good: "On the one hand," },
  " social media ",
  { err: "help", fix: "helps" },
  " us stay in touch with friends who ",
  { err: "lives", fix: "live" },
  " far away. ",
  { good: "Moreover," },
  " online courses give ",
  { err: "a possibility", fix: "an opportunity" },
  " to learn ",
  { err: "everything what", fix: "whatever" },
  " you want. ",
  { good: "On the other hand," },
  " we spend ",
  { err: "too much hours", fix: "too many hours" },
  " looking at screens and ",
  { err: "forget to talk", fix: "forget how to talk" },
  " face to face. ",
  { good: "In conclusion," },
  " technology is ",
  { err: "nor good nor bad", fix: "neither good nor bad" },
  " — it ",
  { err: "depends from", fix: "depends on" },
  " how we use it. ",
];

const MAGNIFY = 1.22;

function EssayLayer({ lens }: { lens: boolean }) {
  return (
    <div className={cx(s.essayLayer, lens && s.essayLens)} aria-hidden="true">
      {[0, 1, 2].map((copy) => (
        <p key={copy}>
          {ESSAY.map((token, i) => {
            if (typeof token === "string") return <Fragment key={i}>{token}</Fragment>;
            if ("good" in token) {
              return (
                <span key={i} className={s.good}>
                  {token.good}
                </span>
              );
            }
            return (
              <span key={i} className={s.err}>
                {token.err}
                <span className={s.fix}>{token.fix}</span>
              </span>
            );
          })}
        </p>
      ))}
    </div>
  );
}

export default function LensHero({ loggedIn }: { loggedIn: boolean }) {
  const heroRef = useRef<HTMLElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const hero = heroRef.current;
    const field = fieldRef.current;
    const ring = ringRef.current;
    if (!hero || !field || !ring) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pos = { x: 0, y: 0, tx: 0, ty: 0, r: 0, tr: 0 };
    let lastInput = -Infinity;
    let frame = 0;
    let visible = true;
    let started = performance.now();

    const baseRadius = () => Math.max(90, Math.min(160, window.innerWidth * 0.12));

    function size() {
      const rect = field!.getBoundingClientRect();
      return { w: rect.width, h: rect.height };
    }

    // стартуем справа по центру, чтобы линза сразу была видна
    {
      const { w, h } = size();
      pos.x = pos.tx = w * 0.68;
      pos.y = pos.ty = h * 0.4;
      pos.r = pos.tr = baseRadius();
    }

    function onMove(event: PointerEvent) {
      const rect = field!.getBoundingClientRect();
      pos.tx = event.clientX - rect.left;
      pos.ty = event.clientY - rect.top;
      lastInput = performance.now();
    }
    function onDown() {
      pos.tr = baseRadius() * 1.35;
    }
    function onUp() {
      pos.tr = baseRadius();
    }

    function tick(now: number) {
      frame = 0;
      if (!visible) return;

      const { w, h } = size();

      // без мыши линза сама «читает» текст по плавной траектории
      if (!reduced && now - lastInput > 2600) {
        const t = (now - started) / 1000;
        pos.tx = w * (0.55 + 0.3 * Math.sin(t * 0.42));
        pos.ty = h * (0.36 + 0.2 * Math.sin(t * 0.83 + 1.2));
      }

      const ease = reduced ? 1 : 0.11;
      pos.x += (pos.tx - pos.x) * ease;
      pos.y += (pos.ty - pos.y) * ease;
      pos.r += (pos.tr - pos.r) * 0.18;

      field!.style.setProperty("--x", `${pos.x.toFixed(1)}px`);
      field!.style.setProperty("--y", `${pos.y.toFixed(1)}px`);
      field!.style.setProperty("--r", `${(pos.r / MAGNIFY).toFixed(1)}px`);
      ring!.style.transform = `translate3d(${(pos.x - pos.r).toFixed(1)}px, ${(pos.y - pos.r).toFixed(1)}px, 0)`;
      ring!.style.width = ring!.style.height = `${(pos.r * 2).toFixed(1)}px`;

      frame = requestAnimationFrame(tick);
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !frame) {
        started = performance.now() - 1;
        frame = requestAnimationFrame(tick);
      }
    });
    observer.observe(hero);

    function onResize() {
      pos.tr = baseRadius();
    }

    hero.addEventListener("pointermove", onMove);
    hero.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("resize", onResize);
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      hero.removeEventListener("pointermove", onMove);
      hero.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <section ref={heroRef} className={s.hero} aria-labelledby="hero-title">
      <div ref={fieldRef} className={s.field}>
        <EssayLayer lens={false} />
        <EssayLayer lens />
        <div ref={ringRef} className={s.ring} aria-hidden="true">
          <span className={s.ringGlare} />
          <span className={s.ringTag}>WriteLens ×{MAGNIFY}</span>
        </div>
      </div>

      <div className={s.heroShade} aria-hidden="true" />

      <div className={s.heroContent}>
        <div className={s.heroLeft}>
          <p className={ui.eyebrow}>ИИ-оценка письменного английского · CEFR</p>
          <h1 id="hero-title" className={cx(ui.display, s.heroTitle)}>
            Ваш английский.
            <br />
            <span className={ui.lime}>Между строк.</span>
          </h1>
        </div>

        <div className={s.heroRight}>
          <p>
            Вставьте эссе — WriteLens определит уровень от A1 до C2, найдёт
            ошибки прямо в тексте и объяснит, как писать сильнее.
          </p>
          <div className={s.heroButtons}>
            <Link href={loggedIn ? "/write" : "/register"} className={ui.btnLime}>
              {loggedIn ? "Проверить эссе" : "Начать бесплатно"} <Arrow />
            </Link>
            <a href="#how" className={ui.btnGhost}>
              Как это работает
            </a>
          </div>
          <p className={s.hint}>
            <span aria-hidden="true">◎</span> Поводите курсором по тексту — это линза
          </p>
        </div>
      </div>

      <a href="#how" className={s.scrollCue} aria-label="Листайте вниз">
        <span />
      </a>
    </section>
  );
}
