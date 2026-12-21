"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type RefObject,
} from "react";
import { essaysApi, getToken } from "@/lib/api";
import { LEVEL_INFO, cx, isLevel, wordCount } from "@/lib/cefr";
import { VoiceEngine, splitForSpeech, voiceApi, type ChatMessage } from "@/lib/voice";
import type { CefrLevel } from "@/lib/api";
import { Arrow } from "../bits";
import ui from "../ui.module.css";
import Robot, { type RobotMood } from "./robot";
import s from "./voice.module.css";

type Topic = { title: string; ru: string; sample: string };

const TOPICS: Topic[] = [
  { title: "Travel", ru: "Путешествия", sample: "What's the best trip you've ever had?" },
  { title: "Work and career", ru: "Работа и карьера", sample: "What does your dream job look like?" },
  { title: "Technology", ru: "Технологии", sample: "Could you live a week without your phone?" },
  { title: "Education", ru: "Учёба", sample: "What makes a really good teacher?" },
  { title: "Environment", ru: "Экология", sample: "What do you do to protect the planet?" },
  { title: "Hobbies", ru: "Хобби", sample: "How do you spend a perfect weekend?" },
  { title: "Food and culture", ru: "Еда и культура", sample: "Which dish should every tourist try?" },
  { title: "Free conversation", ru: "Свободная тема", sample: "Talk about anything you like." },
];

type Phase = "topics" | "talk" | "evaluating" | "result" | "error";
type Status = "starting" | "listening" | "hearing" | "thinking" | "speaking" | "paused";

const STATUS_TEXT: Record<Status, string> = {
  starting: "Подключаем микрофон…",
  listening: "Слушаю — говорите",
  hearing: "Слышу вас…",
  thinking: "Думаю…",
  speaking: "Говорит Lens",
  paused: "Микрофон на паузе",
};

const MOOD: Record<Status, RobotMood> = {
  starting: "thinking",
  listening: "listening",
  hearing: "hearing",
  thinking: "thinking",
  speaking: "speaking",
  paused: "idle",
};

export default function VoicePanel({ onClose }: { onClose: () => void }) {
  const loggedIn = typeof window !== "undefined" && Boolean(getToken());

  const [phase, setPhase] = useState<Phase>("topics");
  const [status, setStatus] = useState<Status>("starting");
  const [topic, setTopic] = useState<Topic | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<{ essayId: number; level: CefrLevel | null } | null>(null);

  const engineRef = useRef<VoiceEngine | null>(null);
  const historyRef = useRef<ChatMessage[]>([]);
  const topicRef = useRef<Topic | null>(null);
  const speakIdRef = useRef(0);
  const mutedRef = useRef(false);
  const aliveRef = useRef(true);
  const listRef = useRef<HTMLDivElement>(null);

  // остановить всё при закрытии
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      speakIdRef.current += 1;
      void engineRef.current?.stop();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, status]);

  const pushMessage = useCallback((message: ChatMessage) => {
    historyRef.current = [...historyRef.current, message];
    setMessages(historyRef.current);
  }, []);

  const listen = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !aliveRef.current) return;
    if (mutedRef.current) {
      engine.pause();
      setStatus("paused");
      return;
    }
    engine.listen();
    setStatus("listening");
  }, []);

  const speak = useCallback(
    async (text: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      const id = ++speakIdRef.current;

      setStatus("speaking");
      engine.setSpeaking(true);
      // слушаем и во время ответа — чтобы Lens можно было перебить
      if (!mutedRef.current) engine.listen();

      const chunks = splitForSpeech(text);
      const audios = chunks.map((chunk) => voiceApi.tts(chunk).catch(() => null));

      for (const pending of audios) {
        const audio = await pending;
        if (speakIdRef.current !== id || !aliveRef.current) return;
        if (audio) await engine.play(audio).catch(() => null);
        if (speakIdRef.current !== id) return;
      }

      engine.setSpeaking(false);
      if (!engine.isRecording) listen();
    },
    [listen],
  );

  const respond = useCallback(
    async (input: { audio?: Blob; text?: string }) => {
      const engine = engineRef.current;
      const current = topicRef.current;
      if (!engine || !current) return;

      engine.pause();
      setStatus("thinking");
      setNotice("");

      try {
        const result = await voiceApi.turn({
          topic: current.title,
          history: historyRef.current,
          ...input,
        });
        if (!aliveRef.current) return;

        if ((input.audio || input.text) && !result.user_text) {
          setNotice("Не расслышал — повторите, пожалуйста.");
          listen();
          return;
        }

        if (result.user_text) pushMessage({ role: "user", content: result.user_text });
        pushMessage({ role: "assistant", content: result.reply });
        await speak(result.reply);
      } catch (cause) {
        if (!aliveRef.current) return;
        setNotice(cause instanceof Error ? cause.message : "Что-то пошло не так.");
        listen();
      }
    },
    [listen, pushMessage, speak],
  );

  async function start(chosen: Topic) {
    setTopic(chosen);
    topicRef.current = chosen;
    historyRef.current = [];
    setMessages([]);
    setPhase("talk");
    setStatus("starting");
    setError("");

    const engine = new VoiceEngine({
      onSpeechStart: () => {
        // перебили Lens — замолкаем и слушаем
        speakIdRef.current += 1;
        engine.stopPlayback();
        engine.setSpeaking(false);
        setStatus("hearing");
      },
      onUtterance: (wav) => void respond({ audio: wav }),
      onTooShort: () => listen(),
    });
    engineRef.current = engine;

    try {
      await engine.start();
    } catch {
      engineRef.current = null;
      setError(
        "Нет доступа к микрофону. Разрешите его в настройках браузера (значок слева от адреса) и попробуйте снова.",
      );
      setPhase("error");
      return;
    }

    await respond({});
  }

  function sendText(event: FormEvent) {
    event.preventDefault();
    const text = typed.trim();
    if (!text || status === "thinking") return;
    setTyped("");
    speakIdRef.current += 1;
    engineRef.current?.stopPlayback();
    engineRef.current?.setSpeaking(false);
    void respond({ text });
  }

  function toggleMute() {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    if (next) {
      engineRef.current?.pause();
      if (status !== "speaking" && status !== "thinking") setStatus("paused");
    } else if (status === "paused") {
      listen();
    }
  }

  async function finish() {
    speakIdRef.current += 1;
    await engineRef.current?.stop();
    engineRef.current = null;

    const userText = historyRef.current
      .filter((m) => m.role === "user")
      .map((m) => m.content)
      .join("\n\n");

    if (wordCount(userText) < 25) {
      setResult(null);
      setPhase("result");
      return;
    }

    setPhase("evaluating");
    try {
      const current = topicRef.current;
      const essay = await essaysApi.create({
        title: `Speaking · ${current?.title ?? "Conversation"}`,
        prompt: `Spoken conversation with Lens on the topic: ${current?.title ?? "free conversation"}`,
        text: userText,
      });
      const evaluation = await essaysApi.evaluate(essay.id);
      if (!aliveRef.current) return;
      setResult({
        essayId: essay.id,
        level: isLevel(evaluation.overall_level) ? evaluation.overall_level : null,
      });
      setPhase("result");
    } catch (cause) {
      if (!aliveRef.current) return;
      setError(cause instanceof Error ? cause.message : "Не удалось оценить разговор.");
      setPhase("error");
    }
  }

  function restart() {
    setResult(null);
    setError("");
    setMessages([]);
    historyRef.current = [];
    setPhase("topics");
  }

  const userWords = wordCount(
    messages.filter((m) => m.role === "user").map((m) => m.content).join(" "),
  );

  return (
    <div className={s.overlay} role="dialog" aria-modal="true" aria-label="Голосовой помощник Lens">
      <div className={s.backdropGlow} aria-hidden="true" />

      <div className={s.panel}>
        <header className={s.panelHead}>
          <p className={ui.eyebrow}>
            Lens · разговорный английский{topic && phase === "talk" ? ` · ${topic.title}` : ""}
          </p>
          <button type="button" className={s.close} onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </header>

        {!loggedIn ? (
          <div className={s.center}>
            <Robot variant="head" size={200} mood="idle" />
            <h2 className={cx(ui.display, s.bigTitle)}>
              Сначала <span className={ui.lime}>войдите.</span>
            </h2>
            <p className={s.lead}>Lens разговаривает только с зарегистрированными пользователями.</p>
            <div className={s.row}>
              <Link href="/register" className={ui.btnLime}>
                Создать аккаунт <Arrow />
              </Link>
              <Link href="/login" className={ui.btnGhost}>
                Войти
              </Link>
            </div>
          </div>
        ) : phase === "topics" ? (
          <div className={s.topicsView}>
            <div className={s.topicsIntro}>
              <Robot variant="head" size={170} mood="listening" />
              <h2 className={cx(ui.display, s.bigTitle)}>
                О чём <span className={ui.lime}>поболтаем?</span>
              </h2>
              <p className={s.lead}>
                Говорите по-английски — Lens ответит голосом. Кнопки не нужны: он сам
                слышит, когда вы договорили. Перебивать можно. В конце — оценка по CEFR.
              </p>
            </div>
            <div className={s.topics}>
              {TOPICS.map((item) => (
                <button key={item.title} type="button" className={s.topic} onClick={() => void start(item)}>
                  <span className={s.topicRu}>{item.ru}</span>
                  <strong>{item.title}</strong>
                  <em lang="en">{item.sample}</em>
                </button>
              ))}
            </div>
          </div>
        ) : phase === "talk" ? (
          <div className={s.talkView}>
            <div className={s.stage}>
              <LiveRobot engineRef={engineRef} status={status} />
              <p className={cx(s.status, s[`status_${status}`])} aria-live="polite">
                <i aria-hidden="true" />
                {STATUS_TEXT[status]}
              </p>
              {notice && <p className={s.notice}>{notice}</p>}
            </div>

            <div className={s.chat} ref={listRef} aria-live="polite">
              {messages.length === 0 && <p className={s.chatEmpty}>Lens готовит первый вопрос…</p>}
              {messages.map((message, i) => (
                <p
                  key={i}
                  lang="en"
                  className={cx(s.bubble, message.role === "user" ? s.bubbleUser : s.bubbleBot)}
                >
                  <span>{message.role === "user" ? "Вы" : "Lens"}</span>
                  {message.content}
                </p>
              ))}
            </div>

            <div className={s.controls}>
              <button
                type="button"
                className={cx(s.mic, muted && s.micOff)}
                onClick={toggleMute}
                aria-pressed={muted}
                aria-label={muted ? "Включить микрофон" : "Выключить микрофон"}
              >
                {muted ? "🔇" : "🎙"}
              </button>

              <form className={s.typeForm} onSubmit={sendText}>
                <input
                  className={ui.input}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder="…или напишите ответ по-английски"
                  lang="en"
                  maxLength={1000}
                />
              </form>

              <button
                type="button"
                className={ui.btnLime}
                onClick={() => void finish()}
                disabled={userWords === 0}
                title={userWords === 0 ? "Скажите хоть что-нибудь" : undefined}
              >
                Завершить и оценить <Arrow />
              </button>
            </div>
            <p className={s.tip}>Совет: отвечайте развёрнуто — 2–4 предложения. Для оценки нужно хотя бы 25 слов.</p>
          </div>
        ) : phase === "evaluating" ? (
          <div className={s.center}>
            <Robot variant="head" size={200} mood="thinking" />
            <h2 className={cx(ui.display, s.bigTitle)}>
              Оцениваем <span className={ui.lime}>речь…</span>
            </h2>
            <p className={s.lead}>Разбираем грамматику, лексику и связность. Обычно до полутора минут.</p>
            <span className={s.loader} aria-hidden="true" />
          </div>
        ) : phase === "result" ? (
          <div className={s.center}>
            {result ? (
              <>
                <p className={ui.eyebrow}>Ваш уровень в разговоре</p>
                <span className={s.resultLevel}>{result.level ?? "—"}</span>
                <p className={s.lead}>
                  {result.level ? LEVEL_INFO[result.level].title : "Оценка готова"} · разговор сохранён в
                  «Мои эссе» и учтён в статистике.
                </p>
                <p className={s.small}>
                  Оценка по распознанному тексту: грамматика, лексика и связность. Произношение по тексту
                  не оценить.
                </p>
                <div className={s.row}>
                  <Link href={`/essays/${result.essayId}`} className={ui.btnLime} onClick={onClose}>
                    Подробный разбор <Arrow />
                  </Link>
                  <button type="button" className={ui.btnGhost} onClick={restart}>
                    Ещё разговор
                  </button>
                </div>
              </>
            ) : (
              <>
                <Robot variant="head" size={180} mood="idle" />
                <h2 className={cx(ui.display, s.bigTitle)}>
                  Маловато <span className={ui.lime}>слов.</span>
                </h2>
                <p className={s.lead}>
                  Для честной оценки нужно хотя бы 25 ваших слов. Поговорите ещё немного!
                </p>
                <div className={s.row}>
                  <button type="button" className={ui.btnLime} onClick={restart}>
                    Начать заново <Arrow />
                  </button>
                  <button type="button" className={ui.btnGhost} onClick={onClose}>
                    Закрыть
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className={s.center}>
            <Robot variant="head" size={180} mood="idle" />
            <p className={ui.error}>{error}</p>
            <div className={s.row}>
              <button type="button" className={ui.btnLime} onClick={restart}>
                Попробовать снова
              </button>
              <button type="button" className={ui.btnGhost} onClick={onClose}>
                Закрыть
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Отдельный компонент, чтобы анимация 60 к/с не перерисовывала весь чат
function LiveRobot({
  engineRef,
  status,
}: {
  engineRef: RefObject<VoiceEngine | null>;
  status: Status;
}) {
  const [level, setLevel] = useState(0);

  useEffect(() => {
    let frame = 0;
    let smooth = 0;
    const tick = () => {
      const engine = engineRef.current;
      const raw =
        engine && status === "speaking"
          ? engine.outLevel
          : engine && (status === "hearing" || status === "listening")
            ? engine.micLevel
            : 0;
      smooth = smooth * 0.6 + raw * 0.4;
      setLevel(smooth);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [engineRef, status]);

  return (
    <div className={s.liveRobot} style={{ "--lvl": level.toFixed(3) } as CSSProperties}>
      <span className={s.halo} aria-hidden="true" />
      <Robot variant="head" size={230} mood={MOOD[status]} level={level} />
    </div>
  );
}
