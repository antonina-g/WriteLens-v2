import Landing from "@/components/landing/landing";
import ui from "@/components/ui.module.css";
import { fontVariables } from "./fonts";

// Главная. Вся логика и анимации — в components/landing.
export default function Home() {
  return (
    <div className={`${fontVariables} ${ui.theme}`}>
      <Landing />
    </div>
  );
}
