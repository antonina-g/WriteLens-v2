"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ApiError, authApi, getToken, setToken, type User } from "@/lib/api";
import { cx } from "@/lib/cefr";
import { Arrow, Logo } from "./bits";
import VoiceRobot from "./voice/voice-robot";
import ui from "./ui.module.css";
import s from "./shell.module.css";

type AuthContextValue = {
  user: User;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth должен использоваться внутри AppShell");
  return value;
}

const NAV = [
  { href: "/write", label: "Новое эссе" },
  { href: "/essays", label: "Мои эссе" },
  { href: "/vocab", label: "Словарь" },
  { href: "/stats", label: "Статистика" },
  { href: "/profile", label: "Профиль" },
];

export function displayName(user: User) {
  return [user.first_name, user.last_name].filter(Boolean).join(" ") || user.email;
}

export function initials(user: User) {
  const letters =
    (user.first_name?.[0] ?? "") + (user.last_name?.[0] ?? "") ||
    user.email[0] ||
    "?";
  return letters.toUpperCase();
}

export default function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    if (!getToken()) {
      router.replace("/login");
      return;
    }

    authApi
      .me(controller.signal)
      .then((account) => {
        if (!controller.signal.aborted) setUser(account);
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && [401, 403].includes(cause.status)) {
          setToken(null);
          router.replace("/login");
        } else {
          setError(
            cause instanceof Error ? cause.message : "Не удалось загрузить профиль.",
          );
        }
      });

    return () => controller.abort();
  }, [router, attempt]);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => null);
    setToken(null);
    router.replace("/login");
  }, [router]);

  if (!user) {
    return (
      <div className={s.splash}>
        <Logo />
        {error ? (
          <>
            <p className={ui.error}>{error}</p>
            <button
              type="button"
              className={ui.btnGhost}
              onClick={() => {
                setError("");
                setAttempt((n) => n + 1);
              }}
            >
              Попробовать снова
            </button>
          </>
        ) : (
          <span className={s.splashBar} aria-label="Загрузка" />
        )}
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, logout }}>
      <Header user={user} onLogout={logout} />
      <main className={s.main}>{children}</main>
      <footer className={s.footer}>
        <span>WriteLens</span>
        <span>Оценка письменного английского по шкале CEFR</span>
      </footer>
      <VoiceRobot />
    </AuthContext.Provider>
  );
}

function Header({ user, onLogout }: { user: User; onLogout: () => Promise<void> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function onPointer(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const isActive = (href: string) =>
    pathname === href || pathname?.startsWith(`${href}/`);

  return (
    <header className={s.header}>
      <div className={s.headerInner}>
        <Logo />

        <nav className={s.nav} aria-label="Основная навигация">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cx(s.navLink, isActive(item.href) && s.navActive)}
              aria-current={isActive(item.href) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className={s.actions}>
          <Link href="/write" className={cx(ui.btnLime, s.cta)}>
            Проверить <Arrow />
          </Link>

          <div className={s.menuWrap} ref={menuRef}>
            <button
              type="button"
              className={s.avatar}
              aria-haspopup="menu"
              aria-expanded={open}
              aria-label="Меню профиля"
              onClick={() => setOpen((v) => !v)}
            >
              {initials(user)}
            </button>

            {open && (
              <div className={s.menu} role="menu">
                <div className={s.menuHead}>
                  <strong>{displayName(user)}</strong>
                  <span>{user.email}</span>
                </div>
                <Link role="menuitem" href="/profile" className={s.menuItem} onClick={() => setOpen(false)}>
                  Профиль
                </Link>
                <Link role="menuitem" href="/stats" className={s.menuItem} onClick={() => setOpen(false)}>
                  Моя статистика
                </Link>
                <Link role="menuitem" href="/essays" className={s.menuItem} onClick={() => setOpen(false)}>
                  Мои эссе
                </Link>
                <Link role="menuitem" href="/vocab" className={s.menuItem} onClick={() => setOpen(false)}>
                  Мой словарь
                </Link>
                <button
                  role="menuitem"
                  type="button"
                  className={cx(s.menuItem, s.menuDanger)}
                  onClick={() => void onLogout()}
                >
                  Выйти
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
