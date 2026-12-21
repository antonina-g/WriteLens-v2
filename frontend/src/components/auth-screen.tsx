"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { authApi, getToken, setToken } from "@/lib/api";
import { cx } from "@/lib/cefr";
import { Arrow, Logo, Orb } from "./bits";
import ui from "./ui.module.css";
import s from "./auth.module.css";

type Mode = "register" | "login";

export default function AuthScreen({ initialMode }: { initialMode: Mode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const busyRef = useRef(false);

  const registering = mode === "register";

  // уже вошёл — сразу в кабинет
  useEffect(() => {
    if (getToken()) router.replace("/write");
  }, [router]);

  function switchMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    setError("");
    window.history.replaceState(null, "", next === "register" ? "/register" : "/login");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;

    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");

    busyRef.current = true;
    setBusy(true);
    setError("");

    try {
      const result = registering
        ? await authApi.register({
            email,
            password,
            first_name: String(form.get("first_name") || "").trim(),
            last_name: String(form.get("last_name") || "").trim(),
          })
        : await authApi.login({ email, password });

      setToken(result.token);
      router.replace("/write");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Что-то пошло не так. Попробуйте ещё раз.",
      );
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div className={s.screen}>
      <Orb size={760} className={s.orb} />
      <div className={s.gridLines} aria-hidden="true" />

      <header className={s.top}>
        <Logo />
        <Link className={s.back} href="/">
          На главную <Arrow />
        </Link>
      </header>

      <main className={s.layout}>
        <section className={s.intro}>
          <p className={ui.eyebrow}>WriteLens · эссе на английском</p>

          <h1 className={cx(ui.display, s.title)}>
            {registering ? (
              <>
                Твоя первая
                <br />
                <span className={ui.lime}>строка.</span>
              </>
            ) : (
              <>
                Снова
                <br />
                <span className={ui.lime}>в деле.</span>
              </>
            )}
          </h1>

          <p className={s.lead}>
            Напиши эссе — ИИ оценит его по шкале CEFR, подсветит ошибки прямо в
            тексте и подскажет, как писать сильнее.
          </p>

          <ul className={s.facts}>
            <li>
              <strong>6</strong>
              <span>уровней CEFR</span>
            </li>
            <li>
              <strong>3+1</strong>
              <span>критерия оценки</span>
            </li>
            <li>
              <strong>∞</strong>
              <span>попыток расти</span>
            </li>
          </ul>

          <div className={cx(ui.ticket, s.ticketLime)} aria-hidden="true">
            A1 → C2
            <small>Ваш путь · CEFR</small>
          </div>
          <div className={cx(ui.ticket, s.ticketCoral)} aria-hidden="true">
            Без ошибок
          </div>
        </section>

        <section className={s.card} aria-labelledby="auth-title">
          <div className={s.tabs} role="tablist" aria-label="Режим">
            <button
              type="button"
              role="tab"
              aria-selected={registering}
              className={cx(s.tab, registering && s.tabActive)}
              onClick={() => switchMode("register")}
            >
              Регистрация
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!registering}
              className={cx(s.tab, !registering && s.tabActive)}
              onClick={() => switchMode("login")}
            >
              Вход
            </button>
          </div>

          <h2 id="auth-title" className={s.cardTitle}>
            {registering ? "Создать аккаунт" : "Войти в аккаунт"}
          </h2>
          <p className={s.cardText}>
            {registering
              ? "Пара полей — и можно проверять первое эссе."
              : "Продолжим с того места, где вы остановились."}
          </p>

          <form className={s.form} onSubmit={handleSubmit} noValidate={false}>
            {registering && (
              <div className={s.row}>
                <label className={ui.field}>
                  <span className={ui.label}>Имя</span>
                  <input
                    className={ui.input}
                    name="first_name"
                    autoComplete="given-name"
                    placeholder="Тимур"
                    maxLength={150}
                    disabled={busy}
                  />
                </label>
                <label className={ui.field}>
                  <span className={ui.label}>Фамилия</span>
                  <input
                    className={ui.input}
                    name="last_name"
                    autoComplete="family-name"
                    placeholder="Необязательно"
                    maxLength={150}
                    disabled={busy}
                  />
                </label>
              </div>
            )}

            <label className={ui.field}>
              <span className={ui.label}>Электронная почта</span>
              <input
                className={ui.input}
                name="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="you@example.com"
                required
                disabled={busy}
              />
            </label>

            <label className={ui.field}>
              <span className={ui.label}>Пароль</span>
              <span className={s.password}>
                <input
                  className={ui.input}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={registering ? "new-password" : "current-password"}
                  placeholder={registering ? "Придумайте пароль" : "Ваш пароль"}
                  minLength={registering ? 8 : undefined}
                  required
                  disabled={busy}
                />
                <button
                  type="button"
                  className={s.toggle}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-pressed={showPassword}
                >
                  {showPassword ? "Скрыть" : "Показать"}
                </button>
              </span>
              {registering && (
                <span className={s.hint}>
                  Минимум 8 символов, не только цифры и не слишком простой.
                </span>
              )}
            </label>

            {error && (
              <p className={ui.error} role="alert">
                {error}
              </p>
            )}

            <button className={cx(ui.btnLime, s.submit)} type="submit" disabled={busy}>
              {busy
                ? registering
                  ? "Создаём аккаунт…"
                  : "Входим…"
                : registering
                  ? "Создать аккаунт"
                  : "Войти"}
              {busy ? <span className={ui.spinner} aria-hidden="true" /> : <Arrow />}
            </button>
          </form>

          <p className={s.switch}>
            {registering ? "Уже есть аккаунт?" : "Ещё нет аккаунта?"}{" "}
            <button
              type="button"
              onClick={() => switchMode(registering ? "login" : "register")}
            >
              {registering ? "Войти" : "Зарегистрироваться"}
            </button>
          </p>
        </section>
      </main>
    </div>
  );
}
