import { Suspense, type ReactNode } from "react";
import AppShell from "@/components/app-shell";
import ui from "@/components/ui.module.css";
import { fontVariables } from "../fonts";

// Общий каркас кабинета: шрифты, тема, проверка входа, шапка с аватаркой.
// Все страницы в папке (app) получают его автоматически.
export default function CabinetLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${fontVariables} ${ui.theme}`}>
      <Suspense fallback={null}>
        <AppShell>{children}</AppShell>
      </Suspense>
    </div>
  );
}
