"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, authApi, getToken, setToken, type User } from "@/lib/api";

// Карточка на лендинге. Сам профиль теперь живёт на /profile,
// здесь только вход и быстрые ссылки в кабинет.
export default function AccountPanel() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const busyRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    async function restore() {
      try {
        if (!getToken()) return;
        const account = await authApi.me(controller.signal);
        if (!controller.signal.aborted) setUser(account);
      } catch (cause) {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && [401, 403].includes(cause.status)) {
          setToken(null);
          setNotice("Сессия завершена. Войдите снова.");
        } else {
          setError("Не удалось проверить сессию. Проверьте, запущен ли сервер.");
        }
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }

    void restore();
    return () => controller.abort();
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;

    const form = new FormData(event.currentTarget);
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const result = await authApi.login({
        email: String(form.get("email") || "").trim().toLowerCase(),
        password: String(form.get("password") || ""),
      });
      setToken(result.token);
      router.push("/write");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось войти.");
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function handleLogout() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await authApi.logout().catch(() => null);
    } finally {
      setToken(null);
      setUser(null);
      setNotice("Вы вышли из аккаунта.");
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <section
      className="auth-card"
      aria-labelledby="login-title"
      aria-busy={checking || busy}
    >
      <span className="card-label">ЛИЧНЫЙ КАБИНЕТ</span>

      {checking ? (
        <div className="wl-session-loading" role="status">
          <span className="wl-spinner" aria-hidden="true" />
          <h2 id="login-title">Открываем вашу главу</h2>
          <p className="card-description">Проверяем сессию…</p>
        </div>
      ) : user ? (
        <>
          <div className="wl-account-avatar" aria-hidden="true">
            {(user.first_name || user.email).slice(0, 1).toUpperCase()}
          </div>

          <h2 id="login-title">
            {user.first_name ? `Привет, ${user.first_name}!` : "Вы в WriteLens"}
          </h2>

          <p className="card-description">
            Продолжим? Новое эссе, история проверок и статистика — в кабинете.
          </p>

          <Link className="primary-button" href="/write">
            Проверить эссе <span aria-hidden="true">↗</span>
          </Link>

          <div className="card-bottom">
            <Link className="registration-note" href="/profile">
              Мой профиль
            </Link>
            <button
              type="button"
              className="registration-note"
              onClick={handleLogout}
              disabled={busy}
              style={{ background: "none", border: 0, cursor: "pointer", font: "inherit" }}
            >
              {busy ? "Выходим…" : "Выйти"}
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 id="login-title">Рады видеть вас</h2>
          <p className="card-description">Войдите в свой аккаунт WriteLens.</p>

          <form onSubmit={handleLogin}>
            <fieldset className="wl-auth-fields" disabled={busy}>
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
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? "Скрыть" : "Показать"}
                  </button>
                </div>
              </div>

              <button className="primary-button" type="submit">
                {busy ? "Входим…" : "Войти"}
                {busy ? (
                  <span className="wl-spinner" aria-hidden="true" />
                ) : (
                  <span aria-hidden="true">↗</span>
                )}
              </button>
            </fieldset>
          </form>

          <div className="card-bottom">
            <span>Ещё нет аккаунта?</span>
            <Link className="registration-note" href="/register">
              Создать аккаунт
            </Link>
          </div>
        </>
      )}

      {error && (
        <p className="wl-auth-error" role="alert">
          {error}
        </p>
      )}

      {notice && (
        <p className="wl-auth-notice" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
