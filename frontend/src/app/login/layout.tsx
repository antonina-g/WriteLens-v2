import type { ReactNode } from "react";
import { fontVariables } from "../fonts";
import ui from "@/components/ui.module.css";

export default function LoginLayout({ children }: { children: ReactNode }) {
  return <div className={`${fontVariables} ${ui.theme}`}>{children}</div>;
}
