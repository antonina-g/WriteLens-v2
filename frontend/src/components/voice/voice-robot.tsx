"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cefr";
import Robot from "./robot";
import VoicePanel from "./voice-panel";
import s from "./voice.module.css";

const HELLO_KEY = "writelens.robot-hello";

// Летающий робот в углу экрана. Глаза следят за курсором, по клику — голосовой режим.
export default function VoiceRobot() {
  const [open, setOpen] = useState(false);
  const [bubble, setBubble] = useState(false);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);

  // глаза следят за курсором
  useEffect(() => {
    let frame = 0;
    let last = { x: 0, y: 0 };
    function onMove(event: MouseEvent) {
      last = { x: event.clientX, y: event.clientY };
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const rect = buttonRef.current?.getBoundingClientRect();
        if (!rect) return;
        const dx = last.x - (rect.left + rect.width / 2);
        const dy = last.y - (rect.top + rect.height * 0.35);
        const dist = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, dist / 260);
        setLook({ x: (dx / dist) * k, y: (dy / dist) * k });
      });
    }
    window.addEventListener("mousemove", onMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(frame);
    };
  }, []);

  // один раз за сессию робот здоровается
  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(HELLO_KEY) === "1";
    } catch {
      /* без хранилища — просто здороваемся */
    }
    if (seen) return;
    const show = window.setTimeout(() => {
      setBubble(true);
      try {
        window.sessionStorage.setItem(HELLO_KEY, "1");
      } catch {
        /* ок */
      }
    }, 3500);
    const hide = window.setTimeout(() => setBubble(false), 11000);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, []);

  return (
    <>
      {!open && (
        <div className={s.dock}>
          <div className={cx(s.hello, bubble && s.helloOn)} role="status">
            <strong lang="en">Hi! I&apos;m Lens.</strong>
            Поболтаем по-английски голосом?
            <button type="button" onClick={() => setBubble(false)} aria-label="Скрыть">
              ✕
            </button>
          </div>

          <button
            ref={buttonRef}
            type="button"
            className={s.robotButton}
            onClick={() => {
              setBubble(false);
              setOpen(true);
            }}
            onMouseEnter={() => setBubble(true)}
            aria-label="Голосовой помощник Lens: разговорный английский"
          >
            <span className={s.robotFloat}>
              <Robot variant="full" size={78} look={look} />
            </span>
            <span className={s.robotShadow} aria-hidden="true" />
          </button>
        </div>
      )}

      {open && <VoicePanel onClose={() => setOpen(false)} />}
    </>
  );
}
