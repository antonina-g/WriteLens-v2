"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

export default function Home() {
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("Интерфейс готов. Подключение входа к API — следующий этап.");
  }

  return (
    <div className="site">
      <header className="header">
        <Link className="brand" href="/" aria-label="WriteLens — главная">
          <span className="brand-icon" aria-hidden="true">
            w.
          </span>
          WriteLens
        </Link>
        <span className="header-note">Ваш английский. В деталях.</span>
      </header>

      <main className="auth-layout">
        <section className="intro" aria-labelledby="intro-title">
          <p className="eyebrow">ПИСЬМЕННЫЙ АНГЛИЙСКИЙ</p>
          <h1 id="intro-title">
            Каждое слово.
            <br />
            Шаг вперёд.
          </h1>
          <p className="intro-description">
            Посмотрите на свой текст внимательнее. Узнайте уровень письменной
            речи и что можно улучшить.
          </p>

          <div className="text-preview">
            <div className="preview-heading">
              <span>В центре внимания</span>
              <span className="preview-dot" aria-hidden="true" />
            </div>
            <p lang="en">
              Writing is more than finding the right words. It is about making
              your ideas <mark>clear.</mark>
            </p>
            <div className="preview-footer">
              <span>Связность</span>
              <span>Лексика</span>
              <span>Грамматика</span>
            </div>
          </div>

          <p className="intro-caption">
            Анализ текста · Уровень CEFR · Рекомендации
          </p>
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
                  onClick={() => setShowPassword(!showPassword)}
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
            <span className="registration-note">Регистрация — скоро</span>
          </div>
        </section>
      </main>

      <footer className="footer">
        <span>WriteLens</span>
        <span>Больше ясности в каждом тексте.</span>
      </footer>
    </div>
  );
}