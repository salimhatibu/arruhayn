// Posts JSON to a readiness endpoint and returns the reply, without throwing.
export async function post<T = Record<string, unknown>>(
  url: string,
  body: unknown,
): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch((): null => null)
  if (!res) return { ok: false, status: 0, data: { error: 'Could not reach the site. Check your connection.' } as T & { error?: string } }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  return { ok: res.ok, status: res.status, data }
}

export const BASE = (locale: string) => `/${locale}/guides/readiness`
