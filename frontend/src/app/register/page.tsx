"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./register.module.css";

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

function errorMessage(data: unknown): string {
  if (!data || typeof data !== "object") {
    return "Не удалось выполнить запрос. Попробуйте позже.";
  }

  const labels: Record<string, string> = {
    email: "Email",
    password: "Пароль",
    first_name: "Имя",
    last_name: "Фамилия",
  };

  const translations: Record<string, string> = {
    "This password is too common.": "Этот пароль слишком распространён.",
    "This password is entirely numeric.": "Пароль не должен состоять только из цифр.",
    "Enter a valid email address.": "Укажите корректный email.",
    "This field may not be blank.": "Заполните поле.",
    "This field is required.": "Заполните поле.",
    "Invalid token.": "Сессия завершена. Войдите снова.",
  };

  return Object.entries(data)
    .flatMap(([field, value]) => {
      const messages = Array.isArray(value) ? value : [value];

      return messages.map((item) => {
        const original = String(item);
        const minimum = original.match(/at least (\d+) characters/i);

        const translated =
          translations[original] ||
          (minimum
            ? `Используйте не менее ${minimum[1]} символов.`
            : /[а-яё]/i.test(original)
              ? original
              : "Проверьте введённые данные.");

        return labels[field]
          ? `${labels[field]}: ${translated}`
          : translated;
      });
    })
    .join("\n");
}

async function request<T>(
  action: string,
  options: {
    method?: "GET" | "POST";
    body?: Record<string, string>;
    token?: string;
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
      method: options.method || "GET",
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.token
          ? { Authorization: `Token ${options.token}` }
          : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
      signal: controller.signal,
    });

    const data: unknown =
      response.status === 204
        ? null
        : await response.json().catch(() => null);

    if (!response.ok) {
      throw new ApiError(
        response.status >= 500
          ? "Сервис временно недоступен. Попробуйте позже."
          : errorMessage(data),
        response.status,
      );
    }

    if (response.status !== 204 && data === null) {
      throw new Error("Сервер вернул неожиданный ответ.");
    }

    return data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;

    if (controller.signal.aborted) {
      throw new Error("Сервер не ответил вовремя. Попробуйте ещё раз.");
    }

    throw new Error(
      "Не удалось связаться с сервером. Проверьте подключение и запуск Django.",
    );
  } finally {
    window.clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abort);
  }
}

function saveToken(token: string | null): boolean {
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

export default function RegisterPage() {
  const [mode, setMode] = useState<"register" | "login">("register");
  const [showPassword, setShowPassword] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const tokenRef = useRef<string | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    async function restoreSession() {
      try {
        const token = sessionStorage.getItem(STORAGE_KEY);
        if (!token) return;

        tokenRef.current = token;

        const account = await request<User>("me", {
          token,
          signal: controller.signal,
        });

        if (!controller.signal.aborted) setUser(account);
      } catch (cause) {
        if (controller.signal.aborted) return;

        if (
          cause instanceof ApiError &&
          (cause.status === 401 || cause.status === 403)
        ) {
          saveToken(null);
          tokenRef.current = null;
          setNotice("Сессия завершена. Войдите снова.");
          setMode("login");
        } else {
          setError(
            "Не удалось восстановить сессию. Проверьте сервер и обновите страницу или войдите снова.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }

    void restoreSession();

    return () => controller.abort();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;

    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") || "");

    setError("");
    setNotice("");

    if (
      mode === "register" &&
      password !== String(form.get("confirmation") || "")
    ) {
      setError("Пароли не совпадают. Проверьте повторный ввод.");
      return;
    }

    submittingRef.current = true;
    setBusy(true);

    try {
      const body: Record<string, string> = {
        email: String(form.get("email") || "").trim(),
        password,
      };

      if (mode === "register") {
        body.first_name = String(form.get("first_name") || "").trim();
        body.last_name = String(form.get("last_name") || "").trim();
      }

      const result = await request<AuthResponse>(mode, {
        method: "POST",
        body,
      });

      tokenRef.current = result.token;
      const saved = saveToken(result.token);

      setUser(result.user);
      setShowPassword(false);

            if (saved) {
        window.location.replace("/#account");
      } else {
        setNotice(
          "Вы вошли, но браузер запретил сохранение сессии. Автоматический переход недоступен: после перехода потребуется войти снова.",
        );
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Не удалось выполнить запрос.",
      );
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  async function handleLogout() {
    if (submittingRef.current) return;

    submittingRef.current = true;
    setBusy(true);
    setError("");

    try {
      const token = tokenRef.current;

      if (token) {
        try {
          await request<null>("logout", {
            method: "POST",
            token,
          });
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
      setMode("login");
      setNotice("Вы вышли из аккаунта.");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Не удалось выйти из аккаунта.",
      );
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  function switchMode() {
    setMode((previous) => (previous === "register" ? "login" : "register"));
    setError("");
    setNotice("");
    setShowPassword(false);
  }

  const registering = mode === "register";
  const name = user
    ? [user.first_name, user.last_name].filter(Boolean).join(" ")
    : "";

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>
          <span className={styles.logo} aria-hidden="true" />
          WriteLens
        </Link>
        <Link href="/" className={styles.back}>
          На главную <span aria-hidden="true">↗</span>
        </Link>
      </header>

      <main className={styles.main}>
        <section className={styles.story} aria-labelledby="story-title">
          <p className={styles.eyebrow}>ВАША НОВАЯ ГЛАВА</p>

          <h1 id="story-title" className={styles.title}>
            Сначала мысль.
            <br />
            <em>Затем — слово.</em>
          </h1>

          <p className={styles.description}>
            Место, где ваш письменный английский
            становится точнее. От первого эссе — к новым возможностям.
          </p>

          <div className={styles.illustration} aria-hidden="true">
            <div className={styles.paper}>
              <span className={styles.paperLabel}>A NEW CHAPTER</span>
              <p>Every word<br />is a beginning.</p>
              <span className={styles.paperLine} />
              <span className={styles.paperLine} />
              <span className={styles.paperLine} />
              <span className={styles.paperSignature}>WriteLens</span>
            </div>
            <div className={styles.seal}>W.</div>
          </div>

          <p className={styles.caption}>
            ВАШИ ИДЕИ · ВАШ ГОЛОС · ВАШ АНГЛИЙСКИЙ
          </p>
        </section>

        <section className={styles.card} aria-labelledby="form-title">
          {checking ? (
            <div className={styles.loading} role="status">
              <span className={styles.spinner} aria-hidden="true" />
              <h2 id="form-title">Открываем вашу главу</h2>
              <p>Проверяем сессию…</p>
            </div>
          ) : user ? (
            <>
              <p className={styles.eyebrow}>ЛИЧНЫЙ КАБИНЕТ</p>
              <div className={styles.avatar} aria-hidden="true">
                {(user.first_name || user.email).slice(0, 1).toUpperCase()}
              </div>

              <h2 id="form-title" className={styles.cardTitle}>
                {user.first_name
                  ? `Привет, ${user.first_name}!`
                  : "Вы в WriteLens"}
              </h2>
              <p className={styles.subtitle}>
                Аккаунт готов. Это ваша личная страница.
              </p>

              <dl className={styles.profile}>
                <div>
                  <dt>Имя и фамилия</dt>
                  <dd>{name || "Не указаны"}</dd>
                </div>
                <div>
                  <dt>Электронная почта</dt>
                  <dd>{user.email}</dd>
                </div>
              </dl>

              <p className={styles.comingSoon}>
                Проверка эссе и история появятся здесь на следующем этапе.
              </p>

              {notice && <p className={styles.notice} role="status">{notice}</p>}
              {error && <p className={styles.error} role="alert">{error}</p>}

              <button
                className={styles.primary}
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
              <p className={styles.eyebrow}>
                {registering ? "НАЧНИТЕ С ЧИСТОГО ЛИСТА" : "ВАША ИСТОРИЯ ПРОДОЛЖАЕТСЯ"}
              </p>
              <h2 id="form-title" className={styles.cardTitle}>
                {registering ? "Ваша первая строка" : "Рады видеть вас"}
              </h2>
              <p className={styles.subtitle}>
                {registering
                  ? "Создайте аккаунт WriteLens."
                  : "Войдите с вашей почтой и паролем."}
              </p>

              <form key={mode} onSubmit={handleSubmit} aria-busy={busy}>
                <fieldset className={styles.fields} disabled={busy}>
                  {registering && (
                    <div className={styles.nameRow}>
                      <div className={styles.field}>
                        <label htmlFor="first_name">Имя</label>
                        <input
                          id="first_name"
                          name="first_name"
                          autoComplete="given-name"
                          placeholder="Тимур"
                          maxLength={150}
                        />
                      </div>
                      <div className={styles.field}>
                        <label htmlFor="last_name">Фамилия</label>
                        <input
                          id="last_name"
                          name="last_name"
                          autoComplete="family-name"
                          placeholder="Сибагатов"
                          maxLength={150}
                        />
                      </div>
                    </div>
                  )}

                  {registering && (
                    <p className={styles.hint}>Имя и фамилия — по желанию.</p>
                  )}

                  <div className={styles.field}>
                    <label htmlFor="email">Электронная почта</label>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="you@example.com"
                      required
                    />
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="password">Пароль</label>
                    <div className={styles.password}>
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete={registering ? "new-password" : "current-password"}
                        placeholder={registering ? "Придумайте пароль" : "Введите пароль"}
                        aria-describedby={registering ? "password-hint" : undefined}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((previous) => !previous)}
                        aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}
                        aria-pressed={showPassword}
                      >
                        {showPassword ? "Скрыть" : "Показать"}
                      </button>
                    </div>
                    {registering && (
                      <p id="password-hint" className={styles.hint}>
                        Используйте длинный пароль из букв, цифр и символов.
                      </p>
                    )}
                  </div>

                  {registering && (
                    <div className={styles.field}>
                      <label htmlFor="confirmation">Повторите пароль</label>
                      <input
                        id="confirmation"
                        name="confirmation"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Ещё раз, чтобы не ошибиться"
                        required
                      />
                    </div>
                  )}

                  {error && <p className={styles.error} role="alert">{error}</p>}
                  {notice && <p className={styles.notice} role="status">{notice}</p>}

                  <button className={styles.primary} type="submit">
                    <span>
                      {busy
                        ? registering ? "Создаём аккаунт…" : "Входим…"
                        : registering ? "Создать аккаунт" : "Войти"}
                    </span>
                    {busy
                      ? <span className={styles.spinner} aria-hidden="true" />
                      : <span aria-hidden="true">↗</span>}
                  </button>
                </fieldset>
              </form>

              <div className={styles.bottom}>
                <span>{registering ? "Уже есть аккаунт?" : "Ещё нет аккаунта?"}</span>
                <button type="button" onClick={switchMode} disabled={busy}>
                  {registering ? "Войти" : "Зарегистрироваться"}
                </button>
              </div>
            </>
          )}
        </section>
      </main>

      <footer className={styles.footer}>
        <span>WriteLens</span>
        <span>Больше ясности в каждом тексте.</span>
      </footer>
    </div>
  );
}