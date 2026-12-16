// Only server-defined paths and the internal key go upstream, never customer cookies.
export async function callAI(path, schema, body, timeout = 12_000) {
  const base = process.env.AI_SERVICE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.INTERNAL_API_KEY?.trim();
  if (!base || !key) return { status: 503 };

  const signal = AbortSignal.timeout(timeout);
  try {
    const response = await fetch(base + path, {
      method: body ? "POST" : "GET", redirect: "error", signal,
      headers: { "Content-Type": "application/json", "x-internal-key": key },
      body: JSON.stringify(body),
    });
    if (!response.ok) return { status: response.status === 422 ? 422 : 503 };
    const result = schema.safeParse(await response.json());
    return result.success ? { status: 200, data: result.data } : { status: 502 };
  } catch (error) {
    return { status: signal.aborted ? 504 : error instanceof SyntaxError ? 502 : 503 };
  }
}
