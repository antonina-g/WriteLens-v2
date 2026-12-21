// Прокси Next -> Django для голосового режима.
// Тело и ответ передаём как байты: туда идёт запись голоса (multipart),
// обратно — WAV с озвучкой.

const BACKEND_URL = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(
  /\/+$/,
  "",
);

type Context = { params: Promise<{ path: string[] }> };

export async function POST(request: Request, context: Context) {
  const { path } = await context.params;
  const url = `${BACKEND_URL}/api/voice/${path.map(encodeURIComponent).join("/")}/`;

  const headers = new Headers();
  const authorization = request.headers.get("authorization");
  const contentType = request.headers.get("content-type");
  if (authorization) headers.set("Authorization", authorization);
  // для multipart здесь сохраняется boundary — его нельзя терять
  if (contentType) headers.set("Content-Type", contentType);

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: "POST",
      headers,
      body: await request.arrayBuffer(),
      cache: "no-store",
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    return Response.json(
      { detail: "Не удалось связаться с сервером. Проверьте, запущен ли Django." },
      { status: 502 },
    );
  }

  return new Response(await upstream.arrayBuffer(), {
    status: upstream.status,
    headers: {
      "Content-Type": upstream.headers.get("content-type") || "application/octet-stream",
      "Cache-Control": "no-store",
    },
  });
}
