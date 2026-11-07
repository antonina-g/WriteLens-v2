"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

type User = {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
};

type AuthResponse = {
  token: string;
  user: User;
};

const STORAGE_KEY = "writelens.session";

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function api<T>(
  action: "login" | "me" | "logout",
  options: {
    token?: string;
    body?: { email: string; password: string };
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 20000);
  const abort = () => controller.abort();

  options.signal?.addEventListener("abort", abort, { once: true });

  try {
    if (options.signal?.aborted) controller.abort();

    const response = await fetch(`/backend/auth/${action}`, {
      method: action === "me" ? "GET" : "POST",
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.token
          ? { Authorization: `Token ${options.token}` }
          : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });

    const data =
      response.status === 204
        ? null
        : await response.json().catch(() => null);

    if (!response.ok) {
      const detail =
        typeof data?.detail === "string" && /[а-яё]/i.test(data.detail)
          ? data.detail
          : "";

      throw new ApiError(
        response.status >= 500
          ? "Сервис временно недоступен. Проверьте, запущен ли Django."
          : detail ||
              (action === "login" && response.status === 401
                ? "Неверный email или пароль."
                : "Не удалось выполнить запрос. Попробуйте ещё раз."),
        response.status,
      );
    }

    if (response.status !== 204 && !data) {
      throw new Error("Сервер вернул неожиданный ответ.");
    }

    return data as T;
  } catch (cause) {
    if (cause instanceof ApiError) throw cause;

    throw new Error(
      controller.signal.aborted
        ? "Сервер не ответил вовремя. Попробуйте ещё раз."
        : "Не удалось связаться с сервером. Проверьте подключение и запуск Django.",
    );
  } finally {
    window.clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abort);
  }
}

function saveToken(token: string | null) {
  try {
    if (token) {
      sessionStorage.setItem(STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
}

export default function AccountPanel() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const tokenRef = useRef<string | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    async function restoreSession() {
      try {
        const token = sessionStorage.getItem(STORAGE_KEY);
        if (!token) return;

        tokenRef.current = token;

        const account = await api<User>("me", {
          token,
          signal: controller.signal,
        });

        if (!controller.signal.aborted) setUser(account);
      } catch (cause) {
        if (controller.signal.aborted) return;

        if (
          cause instanceof ApiError &&
          [401, 403].includes(cause.status)
        ) {
          saveToken(null);
          tokenRef.current = null;
          setNotice("Сессия завершена. Войдите снова.");
        } else {
          setError(
            "Не удалось проверить сессию. Проверьте сервер и обновите страницу или войдите снова.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }

    void restoreSession();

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
      const result = await api<AuthResponse>("login", {
        body: {
          email: String(form.get("email") || "").trim(),
          password: String(form.get("password") || ""),
        },
      });

      tokenRef.current = result.token;
      const saved = saveToken(result.token);

      setUser(result.user);
      setShowPassword(false);

      if (!saved) {
        setNotice(
          "Вы вошли, но браузер запретил сохранение сессии. После обновления страницы потребуется войти снова.",
        );
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Не удалось войти.",
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function handleLogout() {
    if (busyRef.current) return;

    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      if (tokenRef.current) {
        try {
          await api<null>("logout", { token: tokenRef.current });
        } catch (cause) {
          if (
            !(cause instanceof ApiError) ||
            ![401, 403].includes(cause.status)
          ) {
            throw cause;
          }
        }
      }

      saveToken(null);
      tokenRef.current = null;
      setUser(null);
      setShowPassword(false);
      setNotice("Вы вышли из аккаунта.");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Не удалось выйти.",
      );
    } finally {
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
            {user.first_name
              ? `Привет, ${user.first_name}!`
              : "Вы в WriteLens"}
          </h2>

          <p className="card-description">
            Ваш аккаунт готов. Продолжим вашу историю.
          </p>

          <dl className="wl-account-details">
            <div>
              <dt>Имя и фамилия</dt>
              <dd>
                {[user.first_name, user.last_name]
                  .filter(Boolean)
                  .join(" ") || "Не указаны"}
              </dd>
            </div>
            <div>
              <dt>Электронная почта</dt>
              <dd>{user.email}</dd>
            </div>
          </dl>

          <p className="wl-account-note">
            Форму проверки эссе и историю добавим на следующем этапе.
          </p>

          <button
            className="primary-button"
            type="button"
            onClick={handleLogout}
            disabled={busy}
          >
            {busy ? "Выходим…" : "Выйти из аккаунта"}
            <span aria-hidden="true">↗</span>
          </button>
        </>
      ) : (
        <>
          <h2 id="login-title">Рады видеть вас</h2>
          <p className="card-description">
            Войдите в свой аккаунт WriteLens.
          </p>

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
                    onClick={() =>
                      setShowPassword((previous) => !previous)
                    }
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