"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Arrow, CriterionIcon } from "@/components/bits";
import LevelChart from "@/components/level-chart";
import PageHead, { EmptyState, Loading } from "@/components/page-head";
import ui from "@/components/ui.module.css";
import s from "@/components/pages.module.css";
import {
  CRITERIA,
  LEVEL_INFO,
  LEVELS,
  cx,
  essayTitle,
  formatDate,
  plural,
} from "@/lib/cefr";
import { computeStats } from "@/lib/stats";
import { useEssayData } from "@/lib/use-essay-data";

export default function StatsPage() {
  const { items, loading, error } = useEssayData();
  const stats = useMemo(() => computeStats(items), [items]);
  const maxIssues = Math.max(1, ...stats.issues.map((row) => row.count));

  return (
    <div className={s.page}>
      <PageHead
        eyebrow="Ваш прогресс"
        title={
          <>
            Моя <span className={ui.lime}>статистика.</span>
          </>
        }
      >
        <Link href="/write" className={ui.btnLime}>
          Новое эссе <Arrow />
        </Link>
      </PageHead>

      {loading ? (
        <Loading label="Считаем статистику…" />
      ) : error ? (
        <p className={ui.error}>{error}</p>
      ) : stats.evaluations === 0 ? (
        <EmptyState
          title="Статистики пока нет"
          text="Проверьте хотя бы одно эссе — и здесь появятся уровень, динамика и слабые места."
          action={
            <Link href="/write" className={ui.btnLime}>
              Проверить эссе <Arrow />
            </Link>
          }
        />
      ) : (
        <>
          {/* ---------- плитки ---------- */}
          <div className={s.tiles}>
            <div className={cx(s.tile, s.tileHero)}>
              <span className={s.tileLabel}>Текущий уровень</span>
              <strong className={s.tileLevel}>{stats.current}</strong>
              <span className={s.tileSub}>
                {stats.current ? LEVEL_INFO[stats.current].title : ""}
                {stats.delta !== 0 && (
                  <em className={stats.delta > 0 ? s.up : s.down}>
                    {stats.delta > 0 ? "▲" : "▼"} {Math.abs(stats.delta)}{" "}
                    {plural(Math.abs(stats.delta), ["уровень", "уровня", "уровней"])} с первой
                    проверки
                  </em>
                )}
              </span>
            </div>
            <div className={s.tile}>
              <span className={s.tileLabel}>Лучший результат</span>
              <strong className={s.tileNumber}>{stats.best}</strong>
              <span className={s.tileSub}>{stats.best ? LEVEL_INFO[stats.best].title : ""}</span>
            </div>
            <div className={s.tile}>
              <span className={s.tileLabel}>Эссе</span>
              <strong className={s.tileNumber}>{stats.essays}</strong>
              <span className={s.tileSub}>написано</span>
            </div>
            <div className={s.tile}>
              <span className={s.tileLabel}>Проверок</span>
              <strong className={s.tileNumber}>{stats.evaluations}</strong>
              <span className={s.tileSub}>успешных оценок</span>
            </div>
          </div>

          {/* ---------- график ---------- */}
          <section className={cx(ui.card, s.panel)}>
            <div className={s.panelHead}>
              <div>
                <p className={ui.eyebrow}>Динамика</p>
                <h2 className={s.panelTitle}>Общий уровень по проверкам</h2>
              </div>
              <span className={s.panelNote}>Наведите на точку</span>
            </div>
            {stats.points.length > 1 ? (
              <LevelChart points={stats.points} />
            ) : (
              <p className={s.panelEmpty}>
                Нужно минимум две проверки, чтобы построить график. Сейчас одна — уровень{" "}
                <strong>{stats.current}</strong>.
              </p>
            )}
          </section>

          <div className={s.twoCols}>
            {/* ---------- средний уровень по критериям ---------- */}
            <section className={cx(ui.card, s.panel)}>
              <div className={s.panelHead}>
                <div>
                  <p className={ui.eyebrow}>Критерии</p>
                  <h2 className={s.panelTitle}>Средний уровень</h2>
                </div>
              </div>

              <div className={s.bars}>
                {stats.criteria.map((row) => {
                  const avg = row.average ?? 0;
                  const rounded = LEVELS[Math.round(avg)];
                  return (
                    <div
                      key={row.name}
                      className={s.barRow}
                      data-tip={
                        row.average === null
                          ? "Нет данных"
                          : `Среднее по ${row.count} ${plural(row.count, ["проверке", "проверкам", "проверкам"])}: ${(avg + 1).toFixed(1)} из 6`
                      }
                    >
                      <span className={s.barLabel}>
                        <CriterionIcon name={row.name} size={22} />
                        {CRITERIA[row.name].label}
                      </span>
                      <span className={s.barTrack}>
                        <span
                          className={s.barFill}
                          style={{ width: `${((avg + 1) / 6) * 100}%` }}
                        />
                      </span>
                      <span className={s.barValue}>
                        {row.average === null ? "—" : `≈ ${rounded}`}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className={s.barScale} aria-hidden="true">
                {LEVELS.map((level) => (
                  <span key={level}>{level}</span>
                ))}
              </div>
            </section>

            {/* ---------- где ошибки ---------- */}
            <section className={cx(ui.card, s.panel)}>
              <div className={s.panelHead}>
                <div>
                  <p className={ui.eyebrow}>Слабые места</p>
                  <h2 className={s.panelTitle}>Где чаще ошибки</h2>
                </div>
              </div>

              <div className={s.bars}>
                {stats.issues.map((row) => (
                  <div
                    key={row.name}
                    className={s.barRow}
                    data-tip={`${row.count} ${plural(row.count, ["исправление", "исправления", "исправлений"])} за всё время`}
                  >
                    <span className={s.barLabel}>
                      <CriterionIcon name={row.name} size={22} />
                      {CRITERIA[row.name].label}
                    </span>
                    <span className={s.barTrack}>
                      <span
                        className={cx(s.barFill, s.barCoral)}
                        style={{ width: `${(row.count / maxIssues) * 100}%` }}
                      />
                    </span>
                    <span className={s.barValue}>{row.count}</span>
                  </div>
                ))}
              </div>
              <p className={s.panelNote}>
                Начните с критерия, где ошибок больше всего — так прогресс будет быстрее.
              </p>
            </section>
          </div>

          {/* ---------- последние проверки ---------- */}
          <section className={cx(ui.card, s.panel)}>
            <div className={s.panelHead}>
              <div>
                <p className={ui.eyebrow}>Журнал</p>
                <h2 className={s.panelTitle}>Последние проверки</h2>
              </div>
              <Link href="/essays" className={s.panelLink}>
                Все эссе ↗
              </Link>
            </div>
            <ul className={s.recent}>
              {[...stats.points]
                .reverse()
                .slice(0, 6)
                .map((p) => (
                  <li key={p.evaluation.id}>
                    <Link href={`/essays/${p.essay.id}`}>
                      <span className={ui.levelChip}>{p.level}</span>
                      <span className={s.recentTitle}>{essayTitle(p.essay)}</span>
                      <span className={s.recentDate}>{formatDate(p.evaluation.created_at)}</span>
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
