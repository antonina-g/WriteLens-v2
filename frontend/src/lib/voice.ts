// Голосовой движок: микрофон, автоопределение речи (VAD), запись в WAV,
// воспроизведение ответа и перебивание. Без внешних библиотек.

import { ApiError, getToken, setToken } from "./api";

/* ================= API ================= */

export type ChatMessage = { role: "user" | "assistant"; content: string };

async function voiceFetch(path: string, init: RequestInit, timeoutMs = 60000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const token = getToken();

  try {
    const response = await fetch(path, {
      ...init,
      headers: {
        ...(init.headers ?? {}),
        ...(token ? { Authorization: `Token ${token}` } : {}),
      },
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      if (response.status === 401) setToken(null);
      const data = await response.json().catch(() => null);
      const detail =
        data && typeof data.detail === "string"
          ? data.detail
          : "Голосовой сервис не ответил. Попробуйте ещё раз.";
      throw new ApiError(detail, response.status);
    }
    return response;
  } catch (cause) {
    if (cause instanceof ApiError) throw cause;
    throw new ApiError(
      controller.signal.aborted
        ? "Сервер слишком долго отвечает. Попробуйте ещё раз."
        : "Не удалось связаться с сервером.",
      0,
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export const voiceApi = {
  async turn(params: {
    topic: string;
    history: ChatMessage[];
    audio?: Blob;
    text?: string;
  }): Promise<{ user_text: string; reply: string }> {
    const form = new FormData();
    form.append("topic", params.topic);
    form.append("history", JSON.stringify(params.history));
    if (params.audio) form.append("audio", params.audio, "speech.wav");
    if (params.text) form.append("text", params.text);

    const response = await voiceFetch("/backend/voice/turn", { method: "POST", body: form });
    return response.json();
  },

  async tts(text: string): Promise<ArrayBuffer> {
    const response = await voiceFetch("/backend/voice/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    return response.arrayBuffer();
  },
};

// Режем ответ на куски по 1–2 предложения: первый кусок озвучивается сразу,
// остальные догружаются, пока он играет.
export function splitForSpeech(text: string) {
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text];
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (current && (current + sentence).length > 140) {
      chunks.push(current.trim());
      current = "";
    }
    current += sentence;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

/* ================= WAV ================= */

const TARGET_RATE = 16000;

function downsample(data: Float32Array, inRate: number) {
  if (inRate === TARGET_RATE) return data;
  const ratio = inRate / TARGET_RATE;
  const length = Math.floor(data.length / ratio);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(data.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j += 1) sum += data[j];
    out[i] = sum / Math.max(1, end - start);
  }
  return out;
}

export function encodeWav(chunks: Float32Array[], sampleRate: number) {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const merged = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  const samples = downsample(merged, sampleRate);
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (at: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(at + i, s.charCodeAt(i));
  };

  write(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // моно
  view.setUint32(24, TARGET_RATE, true);
  view.setUint32(28, TARGET_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, samples.length * 2, true);

  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}

/* ================= движок ================= */

export type EngineCallbacks = {
  onSpeechStart: () => void; // человек начал говорить (в т.ч. перебил робота)
  onUtterance: (wav: Blob) => void; // человек договорил
  onTooShort: () => void; // был звук, но слишком короткий
};

const FRAME = 2048;
const START_MS = 140; // столько речи подряд — значит, начали говорить
const END_SILENCE_MS = 950; // столько тишины — значит, договорили
const BARGE_IN_MS = 320; // перебить робота можно только уверенной речью
const MIN_SPEECH_MS = 450;
const MAX_UTTERANCE_MS = 45000; // DeepSeek ASR принимает до 120 с, берём с запасом
const PREROLL_MS = 450; // чтобы не обрезать начало первого слова

export class VoiceEngine {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private outGain: GainNode | null = null;
  private outAnalyser: AnalyserNode | null = null;
  private playing: AudioBufferSourceNode | null = null;

  private listening = false;
  private speakingOut = false;
  private recording = false;
  private chunks: Float32Array[] = [];
  private preroll: Float32Array[] = [];
  private voiceMs = 0;
  private silenceMs = 0;
  private totalMs = 0;
  private spokenMs = 0;
  private noiseFloor = 0.004;
  private calibratedMs = 0;

  micLevel = 0; // 0..1 — для анимации

  constructor(private callbacks: EngineCallbacks) {}

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });

    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    await this.ctx.resume();

    this.source = this.ctx.createMediaStreamSource(this.stream);
    // ScriptProcessor устарел, но работает везде и не требует отдельного файла
    this.processor = this.ctx.createScriptProcessor(FRAME, 1, 1);
    this.processor.onaudioprocess = (event) => {
      this.handleFrame(event.inputBuffer.getChannelData(0));
    };
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    this.source.connect(this.processor);
    this.processor.connect(mute);
    mute.connect(this.ctx.destination);

    this.outGain = this.ctx.createGain();
    this.outAnalyser = this.ctx.createAnalyser();
    this.outAnalyser.fftSize = 512;
    this.outGain.connect(this.outAnalyser);
    this.outAnalyser.connect(this.ctx.destination);
  }

  /** Начать слушать пользователя */
  listen() {
    this.listening = true;
    this.resetUtterance();
  }

  /** Перестать слушать (пауза, обработка ответа) */
  pause() {
    this.listening = false;
    this.recording = false;
    this.resetUtterance();
  }

  get isRecording() {
    return this.recording;
  }

  private resetUtterance() {
    this.chunks = [];
    this.voiceMs = 0;
    this.silenceMs = 0;
    this.totalMs = 0;
    this.spokenMs = 0;
  }

  private handleFrame(input: Float32Array) {
    if (!this.ctx) return;
    const frame = new Float32Array(input);
    const frameMs = (frame.length / this.ctx.sampleRate) * 1000;

    let sum = 0;
    for (let i = 0; i < frame.length; i += 1) sum += frame[i] * frame[i];
    const rms = Math.sqrt(sum / frame.length);
    this.micLevel = Math.min(1, rms * 14);

    // первые ~0.6 с меряем фоновый шум
    if (this.calibratedMs < 600) {
      this.calibratedMs += frameMs;
      this.noiseFloor = Math.max(0.002, this.noiseFloor * 0.6 + rms * 0.4);
    }

    const base = Math.max(0.012, this.noiseFloor * 3.2);
    // пока робот говорит, порог выше — чтобы он не перебивал сам себя через динамики
    const threshold = this.speakingOut ? base * 2.6 : base;

    if (!this.recording) {
      this.preroll.push(frame);
      let prerollMs = this.preroll.length * frameMs;
      while (prerollMs > PREROLL_MS && this.preroll.length > 1) {
        this.preroll.shift();
        prerollMs -= frameMs;
      }

      if (!this.recording && rms < base) {
        this.noiseFloor = this.noiseFloor * 0.97 + rms * 0.03;
      }
    }

    if (!this.listening) return;

    if (!this.recording) {
      if (rms > threshold) {
        this.voiceMs += frameMs;
        if (this.voiceMs >= (this.speakingOut ? BARGE_IN_MS : START_MS)) {
          this.recording = true;
          this.chunks = [...this.preroll];
          this.totalMs = this.chunks.length * frameMs;
          this.spokenMs = this.voiceMs;
          this.silenceMs = 0;
          this.callbacks.onSpeechStart();
        }
      } else {
        this.voiceMs = Math.max(0, this.voiceMs - frameMs);
      }
      return;
    }

    this.chunks.push(frame);
    this.totalMs += frameMs;
    if (rms < base * 0.85) {
      this.silenceMs += frameMs;
    } else {
      this.silenceMs = 0;
      this.spokenMs += frameMs;
    }

    if (this.silenceMs >= END_SILENCE_MS || this.totalMs >= MAX_UTTERANCE_MS) {
      const chunks = this.chunks;
      const spoken = this.spokenMs;
      this.recording = false;
      this.listening = false;
      this.resetUtterance();

      if (spoken < MIN_SPEECH_MS) {
        this.callbacks.onTooShort();
        return;
      }
      this.callbacks.onUtterance(encodeWav(chunks, this.ctx.sampleRate));
    }
  }

  /** Сыграть WAV. Резолвится, когда звук закончился или был остановлен. */
  async play(data: ArrayBuffer) {
    if (!this.ctx || !this.outGain) return;
    const buffer = await this.ctx.decodeAudioData(data.slice(0));
    this.stopPlayback();

    await new Promise<void>((resolve) => {
      const node = this.ctx!.createBufferSource();
      node.buffer = buffer;
      node.connect(this.outGain!);
      node.onended = () => {
        if (this.playing === node) this.playing = null;
        resolve();
      };
      this.playing = node;
      node.start();
    });
  }

  /** Робот сейчас говорит — повышаем порог для перебивания */
  setSpeaking(value: boolean) {
    this.speakingOut = value;
  }

  stopPlayback() {
    if (this.playing) {
      const node = this.playing;
      this.playing = null;
      try {
        node.stop();
      } catch {
        /* уже остановлен */
      }
    }
  }

  /** Громкость голоса робота 0..1 — для анимации рта */
  get outLevel() {
    if (!this.outAnalyser || !this.playing) return 0;
    const data = new Uint8Array(this.outAnalyser.fftSize);
    this.outAnalyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i += 1) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / data.length) * 5);
  }

  async stop() {
    this.listening = false;
    this.stopPlayback();
    this.processor?.disconnect();
    this.source?.disconnect();
    this.stream?.getTracks().forEach((track) => track.stop());
    if (this.processor) this.processor.onaudioprocess = null;
    await this.ctx?.close().catch(() => null);
    this.ctx = null;
  }
}
