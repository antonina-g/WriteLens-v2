"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { displayName, initials, useAuth } from "@/components/app-shell";
import { Arrow, Orb } from "@/components/bits";
import { Loading } from "@/components/page-head";
import ui from "@/components/ui.module.css";
import s from "@/components/pages.module.css";
import {
  LEVEL_INFO,
  LEVELS,
  cx,
  essayTitle,
  formatDate,
  isLevel,
  levelIndex,
} from "@/lib/cefr";
import { computeStats } from "@/lib/stats";
import { useEssayData } from "@/lib/use-essay-data";

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const { items, loading } = useEssayData();
  const stats = useMemo(() => computeStats(items), [items]);
  const [leaving, setLeaving] = useState(false);

  const currentIndex = levelIndex(stats.current ?? "");
  const next = currentIndex >= 0 && currentIndex < 5 ? LEVELS[currentIndex + 1] : null;

  return (
    <div className={s.page}>
      {/* ---------- шапка профиля ---------- */}
      <section className={s.profileHero}>
        <Orb size={520} className={s.profileOrb} />

        <div className={s.profileAvatar} aria-hidden="true">
          {initials(user)}
        </div>

        <div className={s.profileInfo}>
          <p className={ui.eyebrow}>Личный кабинет</p>
          <h1 className={cx(ui.display, s.profileName)}>{displayName(user)}</h1>
          <p className={s.profileEmail}>{user.email}</p>

          <div className={s.profileActions}>
            <Link href="/write" className={ui.btnLime}>
              Новое эссе <Arrow />
            </Link>
            <Link href="/stats" className={ui.btnGhost}>
              Моя статистика
            </Link>
            <button
              type="button"
              className={ui.btnDanger}
              disabled={leaving}
              onClick={() => {
                setLeaving(true);
                void logout();
              }}
            >
              {leaving ? "Выходим…" : "Выйти"}
            </button>
          </div>
        </div>

        {stats.current && (
          <div className={cx(ui.ticket, s.profileTicket)} aria-hidden="true">
            {stats.current}
            <small>{LEVEL_INFO[stats.current].title}</small>
          </div>
        )}
      </section>

      {loading ? (
        <Loading />
      ) : (
        <>
          {/* ---------- коротко о прогрессе ---------- */}
          <div className={s.tiles}>
            <div className={s.tile}>
              <span className={s.tileLabel}>Эссе</span>
              <strong className={s.tileNumber}>{stats.essays}</strong>
            </div>
            <div className={s.tile}>
              <span className={s.tileLabel}>Проверок</span>
              <strong className={s.tileNumber}>{stats.evaluations}</strong>
            </div>
            <div className={s.tile}>
              <span className={s.tileLabel}>Текущий уровень</span>
              <strong className={s.tileNumber}>{stats.current ?? "—"}</strong>
            </div>
            <div className={s.tile}>
              <span className={s.tileLabel}>Лучший</span>
              <strong className={s.tileNumber}>{stats.best ?? "—"}</strong>
            </div>
          </div>

          {/* ---------- путь по CEFR ---------- */}
          <section className={cx(ui.card, s.panel)}>
            <div className={s.panelHead}>
              <div>
                <p className={ui.eyebrow}>Путь по CEFR</p>
                <h2 className={s.panelTitle}>
                  {next
                    ? `Следующая цель — ${next}`
                    : stats.current
                      ? "Вершина шкалы. Так держать!"
                      : "Проверьте первое эссе, чтобы узнать уровень"}
                </h2>
              </div>
            </div>
            <div className={s.path}>
              {LEVELS.map((level, i) => (
                <div
                  key={level}
                  className={cx(
                    s.pathStep,
                    i <= currentIndex && s.pathDone,
                    i === currentIndex && s.pathNow,
                    level === next && s.pathNext,
                  )}
                >
                  <strong>{level}</strong>
                  <span>{LEVEL_INFO[level].title}</span>
                  <small>{LEVEL_INFO[level].hint}</small>
                </div>
              ))}
            </div>
          </section>

          {/* ---------- последние эссе ---------- */}
          <section className={cx(ui.card, s.panel)}>
            <div className={s.panelHead}>
              <div>
                <p className={ui.eyebrow}>Недавнее</p>
                <h2 className={s.panelTitle}>Последние эссе</h2>
              </div>
              <Link href="/essays" className={s.panelLink}>
                Все эссе ↗
              </Link>
            </div>

            {items.length === 0 ? (
              <p className={s.panelEmpty}>
                Здесь появятся ваши тексты. <Link href="/write">Написать первое →</Link>
              </p>
            ) : (
              <ul className={s.recent}>
                {items.slice(0, 4).map(({ essay, latest }) => (
                  <li key={essay.id}>
                    <Link href={`/essays/${essay.id}`}>
                      {latest && isLevel(latest.overall_level) ? (
                        <span className={ui.levelChip}>{latest.overall_level}</span>
                      ) : (
                        <span className={ui.chip}>—</span>
                      )}
                      <span className={s.recentTitle}>{essayTitle(essay)}</span>
                      <span className={s.recentDate}>{formatDate(essay.created_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
