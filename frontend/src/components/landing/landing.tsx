"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { getToken } from "@/lib/api";
import { CRITERIA, LEVEL_INFO, LEVELS, cx } from "@/lib/cefr";
import { Arrow, CriterionIcon, Logo, Orb } from "../bits";
import ui from "../ui.module.css";
import VoiceRobot from "../voice/voice-robot";
import LensHero from "./lens-hero";
import s from "./landing.module.css";

export default function Landing() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    setLoggedIn(Boolean(getToken()));
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className={s.landing}>
      <header className={cx(s.header, scrolled && s.headerScrolled)}>
        <Logo />
        <nav className={s.nav} aria-label="Разделы">
          <a href="#how">Как работает</a>
          <a href="#criteria">Критерии</a>
          <a href="#levels">Уровни</a>
        </nav>
        <div className={s.headerActions}>
          {loggedIn ? (
            <Link href="/write" className={ui.btnLime}>
              В кабинет <Arrow />
            </Link>
          ) : (
            <>
              <Link href="/login" className={cx(ui.btnGhost, s.loginBtn)}>
                Войти
              </Link>
              <Link href="/register" className={ui.btnLime}>
                Начать <Arrow />
              </Link>
            </>
          )}
        </div>
      </header>

      <main>
        <LensHero loggedIn={loggedIn} />
        <Marquees />
        <HowItWorks />
        <Criteria />
        <Levels />
        <FinalCta loggedIn={loggedIn} />
      </main>

      <footer className={s.footer}>
        <Logo />
        <span>Оценка письменного английского по шкале CEFR</span>
        <span>Дипломный проект · 2026</span>
      </footer>

      <VoiceRobot />
    </div>
  );
}

/* ---------------- бегущие ленты ---------------- */

const STRIP_A = ["Грамматика", "Лексика", "Связность", "Задание", "CEFR A1 — C2"];
const STRIP_B = ["Пиши", "Проверяй", "Исправляй", "Расти", "Повторяй"];

function Strip({ items, variant }: { items: string[]; variant: "lime" | "violet" }) {
  const row = [...items, ...items, ...items];
  return (
    <div className={cx(s.strip, variant === "lime" ? s.stripLime : s.stripViolet)}>
      <div className={s.track}>
        {[0, 1].map((half) => (
          <div key={half} className={s.trackHalf} aria-hidden={half === 1}>
            {row.map((item, i) => (
              <span key={i}>
                {item}
                <i aria-hidden="true">✦</i>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Marquees() {
  return (
    <div className={s.marquees}>
      <Strip items={STRIP_B} variant="violet" />
      <Strip items={STRIP_A} variant="lime" />
    </div>
  );
}

/* ---------------- как это работает: закреплённая секция ---------------- */

const STEPS = [
  { title: "Пишешь", text: "Вставляешь эссе на английском и, если хочешь, формулировку задания." },
  { title: "ИИ читает", text: "Модель разбирает текст по критериям: грамматика, лексика, связность и раскрытие темы." },
  { title: "Видишь ошибки", text: "Каждая ошибка подсвечена прямо в тексте — с объяснением на русском и исправлением." },
  { title: "Получаешь уровень", text: "Общий уровень по шкале CEFR, разбор по каждому критерию и статистика прогресса." },
];

type DemoToken = string | { err: string; fix: string; after?: string };

const DEMO: DemoToken[] = [
  "Last summer I travelled to Italy with my family. It was the best trip",
  { err: "in my life", fix: "of my life", after: "." },
  "We visited Rome and Florence, and we",
  { err: "eat", fix: "ate" },
  "a lot of real pizza. The people",
  { err: "was", fix: "were" },
  "incredibly friendly, and my English improved because everyone",
  { err: "speak", fix: "speaks" },
  "it there.",
];

// CSS-переменные в style без ругани TypeScript
const cssVars = (vars: Record<string, string | number>) => vars as CSSProperties;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function HowItWorks() {
  const sectionRef = useRef<HTMLElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [level, setLevel] = useState(-1);

  useEffect(() => {
    const section = sectionRef.current;
    const sticky = stickyRef.current;
    if (!section || !sticky) return;
    let frame = 0;

    function update() {
      frame = 0;
      const rect = section!.getBoundingClientRect();
      const total = rect.height - window.innerHeight;
      const p = clamp01(-rect.top / Math.max(1, total));

      const type = clamp01(p / 0.22);
      const scan = clamp01((p - 0.25) / 0.22);
      const mark = clamp01((p - 0.5) / 0.22);
      const result = clamp01((p - 0.75) / 0.2);

      const vars: Record<string, number> = {
        "--p": p,
        "--type": type,
        "--scan": scan,
        "--scanO": scan > 0 && scan < 1 ? 1 : 0,
        "--mark": mark,
        "--popO": clamp01((mark - 0.55) * 4) * (1 - clamp01(result * 3)),
        "--result": result,
      };
      for (const [key, value] of Object.entries(vars)) {
        sticky!.style.setProperty(key, value.toFixed(4));
      }

      setStep(Math.min(3, Math.floor(p * 4)));
      setLevel(result > 0 ? Math.min(3, Math.floor(result * 4)) : -1);
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  // раскладываем демо-текст на слова, чтобы «печатать» их по одному
  let wordIndex = 0;
  let errIndex = 0;
  const totalWords = DEMO.reduce(
    (n, t) => n + (typeof t === "string" ? t.split(" ").filter(Boolean).length : 1),
    0,
  );

  return (
    <section ref={sectionRef} id="how" className={s.how} aria-labelledby="how-title">
      <div ref={stickyRef} className={s.howSticky}>
        <div className={s.howLeft}>
          <p className={ui.eyebrow}>Как это работает</p>
          <div className={s.howStep} key={step}>
            <span className={s.howNumber}>0{step + 1}</span>
            <h2 id="how-title" className={cx(ui.display, s.howTitle)}>
              {STEPS[step].title}
            </h2>
            <p>{STEPS[step].text}</p>
          </div>
          <div className={s.howProgress} aria-hidden="true">
            {STEPS.map((item, k) => (
              <span key={item.title} style={cssVars({ "--k": k })}>
                <i />
                <em>{item.title}</em>
              </span>
            ))}
          </div>
        </div>

        <div className={s.window}>
          <div className={s.windowBar}>
            <span />
            <span />
            <span />
            <em>my-essay.txt</em>
            <b className={cx(s.windowStatus, step >= 1 && s.windowStatusOn)}>
              {step === 0 ? "Черновик" : step === 3 ? "Готово" : "Анализ…"}
            </b>
          </div>

          <div className={s.windowBody}>
            <div className={s.scan} aria-hidden="true" />
            <p className={s.demoText} lang="en" style={cssVars({ "--n": totalWords + 1 })}>
              {DEMO.map((token, i) => {
                if (typeof token === "string") {
                  return token
                    .split(" ")
                    .filter(Boolean)
                    .map((word, j) => (
                      <span key={`${i}-${j}`} className={s.w} style={cssVars({ "--i": wordIndex++ })}>
                        {word}{" "}
                      </span>
                    ));
                }
                const th = 0.08 + errIndex++ * 0.2;
                return (
                  <span key={i}>
                    <span
                      className={cx(s.w, s.dErr)}
                      style={cssVars({ "--i": wordIndex++, "--th": th })}
                    >
                      {token.err}
                      <span className={s.dFix}>{token.fix}</span>
                    </span>
                    {token.after ?? ""}{" "}
                  </span>
                );
              })}
            </p>

            <div className={s.demoPop} aria-hidden="true">
              <b>Ошибка · Грамматика</b>
              <span>После «the best» нужен предлог of.</span>
              <em>→ the best trip of my life</em>
            </div>
          </div>

          <div className={s.windowResult}>
            <div className={s.resultLevel}>
              <span>Уровень</span>
              <strong>{level >= 0 ? LEVELS[level] : "—"}</strong>
            </div>
            <div className={s.resultBars}>
              {(["grammar", "lexical_resource", "coherence_cohesion"] as const).map((name, k) => (
                <div key={name}>
                  <span>{CRITERIA[name].label}</span>
                  <i>
                    <b style={{ width: `calc(var(--result) * ${[50, 66, 66][k]}%)` }} />
                  </i>
                </div>
              ))}
            </div>
            <div className={s.resultScale}>
              {LEVELS.map((lvl, i) => (
                <span key={lvl} className={cx(i <= level && s.scaleOn, i === level && s.scaleNow)}>
                  {lvl}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- критерии: карточки с подсветкой за курсором ---------------- */

const CARDS = [
  { name: "grammar" as const, text: "Времена, согласование, артикли, порядок слов — и насколько разнообразны конструкции." },
  { name: "lexical_resource" as const, text: "Словарный запас, точность и сочетаемость слов, кальки с русского." },
  { name: "coherence_cohesion" as const, text: "Структура, абзацы, логика переходов и связки между идеями." },
  { name: "task_response" as const, text: "Если указать задание — насколько полно и по теме оно раскрыто." },
];

function Criteria() {
  function spotlight(event: PointerEvent<HTMLElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
  }

  return (
    <section id="criteria" className={s.section} aria-labelledby="criteria-title">
      <div className={s.sectionHead}>
        <div>
          <p className={ui.eyebrow}>Что мы оцениваем</p>
          <h2 id="criteria-title" className={cx(ui.display, s.sectionTitle)}>
            Четыре линзы
            <br />
            <span className={ui.lime}>на ваш текст.</span>
          </h2>
        </div>
        <p className={s.sectionLead}>
          Каждый критерий оценивается отдельно — с цитатами из вашего текста,
          а не общими словами.
        </p>
      </div>

      <div className={s.cards}>
        {CARDS.map((card, i) => (
          <article key={card.name} className={s.card} onPointerMove={spotlight}>
            <span className={s.cardIndex}>0{i + 1}</span>
            <span className={s.cardIcon}>
              <CriterionIcon name={card.name} size={42} />
            </span>
            <h3>{CRITERIA[card.name].label}</h3>
            <p>{card.text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ---------------- уровни CEFR: загораются по очереди ---------------- */

function Levels() {
  const ref = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState(false);
  const [active, setActive] = useState(3);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setLit(true);
          observer.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <section id="levels" className={s.section} aria-labelledby="levels-title">
      <div className={s.sectionHead}>
        <div>
          <p className={ui.eyebrow}>Шкала CEFR</p>
          <h2 id="levels-title" className={cx(ui.display, s.sectionTitle)}>
            От первых фраз
            <br />
            <span className={ui.lime}>до свободы.</span>
          </h2>
        </div>
        <p className={s.sectionLead}>
          Наведите на уровень, чтобы увидеть, каким бывает текст на этой ступени.
        </p>
      </div>

      <div ref={ref} className={cx(s.levels, lit && s.levelsLit)}>
        {LEVELS.map((level, i) => (
          <button
            key={level}
            type="button"
            className={cx(s.level, active === i && s.levelActive)}
            style={{ transitionDelay: lit ? `${i * 110}ms` : "0ms" }}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onClick={() => setActive(i)}
          >
            {level}
          </button>
        ))}
      </div>

      <div className={s.levelInfo} aria-live="polite">
        <strong>{LEVEL_INFO[LEVELS[active]].title}</strong>
        <span>{LEVEL_INFO[LEVELS[active]].hint}</span>
      </div>
    </section>
  );
}

/* ---------------- финальный призыв ---------------- */

function FinalCta({ loggedIn }: { loggedIn: boolean }) {
  return (
    <section className={s.final} aria-labelledby="final-title">
      <Orb size={720} className={s.finalOrb} />
      <p className={ui.eyebrow}>Готовы?</p>
      <h2 id="final-title" className={cx(ui.display, s.finalTitle)}>
        Твоя первая
        <br />
        <span className={ui.lime}>строка.</span>
      </h2>
      <div className={s.finalButtons}>
        <Link href={loggedIn ? "/write" : "/register"} className={cx(ui.btnLime, s.finalCta)}>
          {loggedIn ? "Проверить эссе" : "Создать аккаунт"} <Arrow />
        </Link>
        {!loggedIn && (
          <Link href="/login" className={ui.btnGhost}>
            У меня есть аккаунт
          </Link>
        )}
      </div>
      <div className={s.finalStickers} aria-hidden="true">
        <span className={s.stickerCoral}>−5 ошибок</span>
        <span className={s.stickerLime}>B1 → B2</span>
        <span className={s.stickerViolet}>CEFR</span>
      </div>
    </section>
  );
}
