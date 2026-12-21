// Общий клиент для Django API.
// Все запросы идут через Next:
//   /backend/auth/*   -> rewrite в next.config.ts
//   /backend/essays/* -> route handler src/app/backend/essays/[[...path]]/route.ts

export type User = {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
};

export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export type CriterionName =
  | "grammar"
  | "lexical_resource"
  | "coherence_cohesion"
  | "task_response";

export type TaskRating =
  | "fully_addressed"
  | "mostly_addressed"
  | "partly_addressed"
  | "not_addressed";

export type Evidence = {
  quote: string;
  analysis: string;
  suggestion: string | null;
};

export type Criterion = {
  name: CriterionName;
  level?: CefrLevel;
  rating?: TaskRating;
  rationale: string;
  evidence: Evidence[];
};

export type EvaluationStatus = "pending" | "completed" | "failed";

export type Evaluation = {
  id: number;
  essay: number;
  status: EvaluationStatus;
  overall_level: CefrLevel | "";
  criteria: Criterion[];
  feedback: string;
  created_at: string;
  completed_at: string | null;
};

export type Essay = {
  id: number;
  title: string;
  prompt: string;
  text: string;
  created_at: string;
  updated_at: string;
};

export type EssayInput = {
  title?: string;
  prompt?: string;
  text: string;
};

type AuthResponse = { token: string; user: User };

/* ---------------- токен ---------------- */

const TOKEN_KEY = "writelens.session";

export function getToken(): string | null {
  try {
    // старые версии хранили токен в sessionStorage — подхватываем и его
    return (
      window.localStorage.getItem(TOKEN_KEY) ??
      window.sessionStorage.getItem(TOKEN_KEY)
    );
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
    }
    window.sessionStorage.removeItem(TOKEN_KEY);
    return true;
  } catch {
    return false;
  }
}

/* ---------------- ошибки ---------------- */

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// Django отдаёт валидацию паролей на английском — переводим самое частое.
const TRANSLATIONS: Array<[RegExp, string]> = [
  [/too short/i, "Пароль слишком короткий — нужно минимум 8 символов."],
  [/too common/i, "Пароль слишком простой — его легко подобрать."],
  [/entirely numeric/i, "Пароль не может состоять только из цифр."],
  [/too similar/i, "Пароль слишком похож на email или имя."],
  [/valid email/i, "Введите корректный email."],
  [/may not be blank|is required/i, "Заполните обязательные поля."],
  [/cannot be empty/i, "Текст эссе не может быть пустым."],
  [/invalid token/i, "Сессия устарела. Войдите снова."],
];

function translate(message: string) {
  for (const [pattern, ru] of TRANSLATIONS) {
    if (pattern.test(message)) return ru;
  }
  return message;
}

function extractMessage(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const record = data as Record<string, unknown>;

  if (typeof record.detail === "string") return translate(record.detail);

  const messages: string[] = [];
  for (const value of Object.values(record)) {
    const list = Array.isArray(value) ? value : [value];
    for (const item of list) {
      if (typeof item === "string") messages.push(translate(item));
    }
  }
  return Array.from(new Set(messages)).join(" ");
}

/* ---------------- базовый запрос ---------------- */

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
};

export async function request<T>(path: string, options: RequestOptions = {}) {
  const {
    method = "GET",
    body,
    auth = true,
    signal,
    timeoutMs = 20000,
  } = options;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener("abort", forwardAbort, { once: true });
  if (signal?.aborted) controller.abort();

  const token = auth ? getToken() : null;

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Token ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
  } catch {
    window.clearTimeout(timer);
    signal?.removeEventListener("abort", forwardAbort);
    if (signal?.aborted) throw new ApiError("Запрос отменён.", 0);
    throw new ApiError(
      controller.signal.aborted
        ? "Сервер не ответил вовремя. Попробуйте ещё раз."
        : "Не удалось связаться с сервером. Проверьте, запущен ли Django.",
      0,
    );
  }

  window.clearTimeout(timer);
  signal?.removeEventListener("abort", forwardAbort);

  const data: unknown =
    response.status === 204 ? null : await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && auth) setToken(null);

    const message =
      extractMessage(data) ||
      (response.status >= 500
        ? "Сервис временно недоступен. Попробуйте чуть позже."
        : response.status === 404
          ? "Не нашли такую запись."
          : "Не удалось выполнить запрос. Попробуйте ещё раз.");

    throw new ApiError(message, response.status);
  }

  return data as T;
}

export function unwrapList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object" && "results" in data) {
    const results = (data as { results: unknown }).results;
    if (Array.isArray(results)) return results as T[];
  }
  return [];
}

/* ---------------- эндпоинты ---------------- */

export const authApi = {
  register(payload: {
    email: string;
    password: string;
    first_name?: string;
    last_name?: string;
  }) {
    return request<AuthResponse>("/backend/auth/register", {
      method: "POST",
      body: payload,
      auth: false,
    });
  },

  login(payload: { email: string; password: string }) {
    return request<AuthResponse>("/backend/auth/login", {
      method: "POST",
      body: payload,
      auth: false,
    });
  },

  me(signal?: AbortSignal) {
    return request<User>("/backend/auth/me", { signal });
  },

  logout() {
    return request<null>("/backend/auth/logout", { method: "POST" });
  },
};

export const essaysApi = {
  async list(signal?: AbortSignal) {
    return unwrapList<Essay>(await request("/backend/essays", { signal }));
  },

  get(id: number | string, signal?: AbortSignal) {
    return request<Essay>(`/backend/essays/${id}`, { signal });
  },

  create(payload: EssayInput) {
    return request<Essay>("/backend/essays", {
      method: "POST",
      body: payload,
    });
  },

  remove(id: number | string) {
    return request<null>(`/backend/essays/${id}`, { method: "DELETE" });
  },

  async evaluations(id: number | string, signal?: AbortSignal) {
    return unwrapList<Evaluation>(
      await request(`/backend/essays/${id}/evaluations`, { signal }),
    );
  },

  // LLM думает долго — даём до 3 минут
  evaluate(id: number | string) {
    return request<Evaluation>(`/backend/essays/${id}/evaluations`, {
      method: "POST",
      body: {},
      timeoutMs: 180000,
    });
  },
};
