// Прокси Next -> Django для эссе и оценок.
// Обычный rewrite в next.config.ts обрывает запрос через ~30 секунд,
// а оценка через LLM может идти дольше, поэтому проксируем сами.

const BACKEND_URL = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(
  /\/+$/,
  "",
);

type Context = { params: Promise<{ path?: string[] }> };

async function proxy(request: Request, context: Context) {
  const { path = [] } = await context.params;

  // /backend/essays            -> /api/essays/
  // /backend/essays/5          -> /api/essays/5/
  // /backend/essays/5/evaluations -> /api/essays/5/evaluations/
  const tail = path.map(encodeURIComponent).join("/");
  const url = `${BACKEND_URL}/api/essays/${tail}${tail ? "/" : ""}`;

  const headers = new Headers({ Accept: "application/json" });
  const authorization = request.headers.get("authorization");
  const contentType = request.headers.get("content-type");
  if (authorization) headers.set("Authorization", authorization);
  if (contentType) headers.set("Content-Type", contentType);

  const hasBody = !["GET", "HEAD"].includes(request.method);

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: request.method,
      headers,
      body: hasBody ? await request.text() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(240_000),
    });
  } catch {
    return Response.json(
      { detail: "Не удалось связаться с сервером. Проверьте, запущен ли Django." },
      { status: 502 },
    );
  }

  if (upstream.status === 204) {
    return new Response(null, { status: 204 });
  }

  return new Response(await upstream.text(), {
    status: upstream.status,
    headers: {
      "Content-Type":
        upstream.headers.get("content-type") || "application/json",
      "Cache-Control": "no-store",
    },
  });
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
