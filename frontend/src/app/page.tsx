"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import FloatingPages from "./floating-pages";
import demoStyles from "./sentence-demo.module.css";

function SentenceDemo() {
  const [revised, setRevised] = useState(false);

  return (
    <div className={demoStyles.demo}>
      <p className={demoStyles.label}>ПРИМЕР РЕДАКТУРЫ</p>

      <div
        className={demoStyles.controls}
        role="group"
        aria-label="Вариант предложения"
      >
        <button
          type="button"
          aria-pressed={!revised}
          aria-controls="sentence-example"
          onClick={() => setRevised(false)}
        >
          До
        </button>

        <button
          type="button"
          aria-pressed={revised}
          aria-controls="sentence-example"
          onClick={() => setRevised(true)}
        >
          После
        </button>
      </div>

      <div
        id="sentence-example"
        aria-live="polite"
        aria-atomic="true"
      >
        <p className={demoStyles.sentence} lang="en">
          <span
            key={revised ? "after" : "before"}
            className={demoStyles.words}
          >
            {revised ? (
              <>
                The city <mark>offers a wide range of</mark> museums
                and theatres.
              </>
            ) : (
              <>The city has many museums and theatres.</>
            )}
          </span>
        </p>

        <p className={demoStyles.explanation}>
          {revised
            ? "Более формальная формулировка для эссе. Исходное предложение тоже грамматически верно."
            : "Исходная фраза. Нажмите «После», чтобы посмотреть другой способ выразить мысль."}
        </p>
      </div>

      <p className={demoStyles.note}>
        Демонстрационный пример, не результат проверки.
      </p>
    </div>
  );
}

export default function Home() {
  const worldRef = useRef<HTMLElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const root = worldRef.current;
    if (!root) return;

    const chapters = Array.from(
      root.querySelectorAll<HTMLElement>(".world-chapter"),
    );
    const hero = root.querySelector<HTMLElement>(".journey-hero");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let frame = 0;
    const clamp = (value: number) => Math.max(0, Math.min(1, value));

    function update() {
      frame = 0;
      if (!root) return;

      const reduced = motion.matches;
      const height = window.innerHeight;

      root.classList.toggle("motion-enabled", !reduced);

      if (hero) {
        const rect = hero.getBoundingClientRect();
        const progress = clamp(-rect.top / Math.max(1, rect.height));

        hero.style.setProperty(
          "--heading-shift",
          reduced ? "0px" : `${progress * -45}px`,
        );
        hero.style.setProperty(
          "--mist-shift",
          reduced ? "0px" : `${progress * 35}px`,
        );
      }

      for (const chapter of chapters) {
        const rect = chapter.getBoundingClientRect();
        const visible = rect.bottom > 0 && rect.top < height;

        const enter = clamp(
          (height * 0.94 - rect.top) / (height * 0.42),
        );
        const progress = clamp(
          (height - rect.top) / (height + rect.height),
        );

        chapter.classList.toggle("is-in-view", visible);
        chapter.style.setProperty(
          "--copy-opacity",
          String(reduced ? 1 : enter),
        );
        chapter.style.setProperty(
          "--copy-y",
          reduced ? "0px" : `${(1 - enter) * 48}px`,
        );
        chapter.style.setProperty(
          "--object-y",
          reduced ? "0px" : `${(0.5 - progress) * 50}px`,
        );
        chapter.style.setProperty(
          "--lens-angle",
          reduced ? "0deg" : `${-4 + progress * 8}deg`,
        );
      }
    }

    function schedule() {
      if (!frame) {
        frame = window.requestAnimationFrame(update);
      }
    }

    update();

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    motion.addEventListener("change", schedule);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", schedule);
      root.classList.remove("motion-enabled");
    };
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("Это демонстрационная форма. Вход ещё не подключён к API.");
  }

  return (
    <div className="site journey-site">
      <header className="header">
        <Link className="brand" href="/" aria-label="WriteLens — главная">
          <span className="brand-icon" aria-hidden="true">w.</span>
          WriteLens
        </Link>

        <a className="journey-nav" href="#account">
          Личный кабинет ↗
        </a>
      </header>

      <main ref={worldRef}>
        <section className="journey-hero" aria-labelledby="hero-title">
          <div className="journey-hero-art" aria-hidden="true" />
          <div className="journey-hero-shade" aria-hidden="true" />
          <div className="hero-mist" aria-hidden="true" />

          <div className="journey-heading">
            <p className="world-eyebrow">
              WRITELENS · ПИСЬМЕННЫЙ АНГЛИЙСКИЙ
            </p>

            <h1 id="hero-title">
              Ваш английский.
              <br />
              <em>Между строк.</em>
            </h1>

            <p className="journey-description">
              Анализ эссе на английском, уровень письменной речи CEFR
              и рекомендации для следующего текста.
            </p>

            <a className="world-button" href="#account">
              Проверить эссе <span aria-hidden="true">↗</span>
            </a>
          </div>

          <a className="journey-down" href="#chapters">
            <span>Заглянуть между строк</span>
            <span aria-hidden="true">↓</span>
          </a>
        </section>

        <div className="book-spine" aria-hidden="true">
          <div className="spine-rim" />
          <div className="fall spine-fall">
            <i />
            <i />
            <i />
          </div>
        </div>

        <div className="book-world" id="chapters">
          <div className="book-world-art" aria-hidden="true" />

          <div className="fall world-fall" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>

          <div className="bridge-occlusion" aria-hidden="true" />

          <section className="world-chapter chapter-left">
            <FloatingPages />

            <div className="chapter-copy">
              <p className="chapter-number">01 / ВАШ ТЕКСТ</p>

              <h2>
                Всё начинается
                <br />
                с мысли.
              </h2>

              <p className="chapter-description">
                Напишите эссе на английском. Добавьте формулировку задания,
                если хотите проверить, насколько текст ему соответствует.
              </p>

              <div className="chapter-detail">
                <span className="chapter-line" aria-hidden="true" />
                Ваши идеи. Ваш голос.
              </div>
            </div>
          </section>

          <section className="world-chapter chapter-right">
            <div className="lens-position" aria-hidden="true">
              <div className="lens-object" />
            </div>

            <div className="chapter-copy">
              <p className="chapter-number">
                02 / ВНИМАНИЕ К ДЕТАЛЯМ
              </p>

              <h2>
                Увидеть
                <br />
                больше.
              </h2>

              <SentenceDemo />
            </div>
          </section>

          <section className="world-chapter chapter-left">
            <div className="chapter-copy">
              <p className="chapter-number">03 / СЛЕДУЮЩИЙ ШАГ</p>

              <h2>
                Писать.
                <br />
                Понимать.
                <br />
                Расти.
              </h2>

              <p className="chapter-description">
                Узнайте предполагаемый уровень письменной речи по шкале
                CEFR и получите рекомендации: что уже получается и над
                чем поработать.
              </p>

              <a className="chapter-link" href="#account">
                Начать со своего эссе <span aria-hidden="true">↗</span>
              </a>
            </div>
          </section>
        </div>

        <div className="auth-layout journey-account" id="account">
          <section className="intro" aria-labelledby="intro-title">
            <p className="eyebrow">ТЕПЕРЬ ВАША ИСТОРИЯ</p>

            <h2 className="account-intro-title" id="intro-title">
              Каждое слово.
              <br />
              Шаг вперёд.
            </h2>

            <p className="intro-description">
              Посмотрите на свой текст внимательнее. Узнайте уровень
              письменной речи и что можно улучшить.
            </p>

            <div className="text-preview">
              <div className="preview-heading">
                <span>В центре внимания</span>
                <span className="preview-dot" aria-hidden="true" />
              </div>

              <p lang="en">
                Writing is more than finding the right words. It is about
                making your ideas <mark>clear.</mark>
              </p>

              <div className="preview-footer">
                <span>Связность</span>
                <span>Лексика</span>
                <span>Грамматика</span>
              </div>
            </div>
          </section>

          <section className="auth-card" aria-labelledby="login-title">
            <span className="card-label">ЛИЧНЫЙ КАБИНЕТ</span>
            <h2 id="login-title">Рады видеть вас</h2>

            <p className="card-description">
              Войдите в свой аккаунт WriteLens.
            </p>

            <form onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="email">Электронная почта</label>

                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="password">Пароль</label>

                <div className="password-field">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Введите пароль"
                    autoComplete="current-password"
                    required
                  />

                  <button
                    className="password-toggle"
                    type="button"
                    onClick={() => setShowPassword((previous) => !previous)}
                    aria-label={
                      showPassword ? "Скрыть пароль" : "Показать пароль"
                    }
                    aria-pressed={showPassword}
                  >
                    {showPassword ? "Скрыть" : "Показать"}
                  </button>
                </div>
              </div>

              <button className="primary-button" type="submit">
                Войти <span aria-hidden="true">↗</span>
              </button>

              <p className="form-message" role="status">
                {message}
              </p>
            </form>

            <div className="card-bottom">
              <span>Ещё нет аккаунта?</span>
              <span className="registration-note">
                Регистрация — скоро
              </span>
            </div>
          </section>
        </div>
      </main>

      <footer className="footer">
        <span>WriteLens</span>
        <span>Больше ясности в каждом тексте.</span>
      </footer>
    </div>
  );
}