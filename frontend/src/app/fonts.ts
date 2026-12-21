import { Fira_Sans_Extra_Condensed, Manrope } from "next/font/google";

// Узкий жирный курсив для заголовков (как на референсе), с кириллицей
export const displayFont = Fira_Sans_Extra_Condensed({
  subsets: ["latin", "cyrillic"],
  weight: ["600", "800", "900"],
  style: ["normal", "italic"],
  variable: "--font-display",
  display: "swap",
});

// Основной текст
export const bodyFont = Manrope({
  subsets: ["latin", "cyrillic"],
  variable: "--font-body",
  display: "swap",
});

export const fontVariables = `${displayFont.variable} ${bodyFont.variable}`;
