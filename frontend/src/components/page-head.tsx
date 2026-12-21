import type { ReactNode } from "react";
import { cx } from "@/lib/cefr";
import ui from "./ui.module.css";
import s from "./pages.module.css";

export default function PageHead({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className={s.head}>
      <div>
        <p className={ui.eyebrow}>{eyebrow}</p>
        <h1 className={cx(ui.display, s.headTitle)}>{title}</h1>
      </div>
      {children && <div className={s.headAside}>{children}</div>}
    </header>
  );
}

export function EmptyState({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className={cx(ui.card, s.empty)}>
      <h2 className={cx(ui.display, s.emptyTitle)}>{title}</h2>
      <p>{text}</p>
      {action}
    </div>
  );
}

export function Loading({ label = "Загружаем…" }: { label?: string }) {
  return (
    <div className={s.loading} role="status">
      <span className={ui.spinner} aria-hidden="true" />
      {label}
    </div>
  );
}
