const WINDOW_MS = 60_000
const ACTIVE_MS = 40_000

export async function recordPresence(db: D1Database, token: string, ipHash: string, now: number) {
  const windowStart = Math.floor(now / WINDOW_MS) * WINDOW_MS
  const limit = await db.prepare(`
    INSERT INTO visitor_presence_limits (ip_hash, window_start, hits) VALUES (?, ?, 1)
    ON CONFLICT (ip_hash, window_start) DO UPDATE SET hits = hits + 1
    RETURNING hits
  `).bind(ipHash, windowStart).first<{ hits: number }>()
  if (!limit) throw new Error('Presence rate limit did not return a result')
  if (limit.hits > 40) return null

  const [write, count] = await db.batch<{ live: number }>([
    db.prepare(`
      INSERT INTO visitor_presence (token, last_seen, beats) VALUES (?, ?, 1)
      ON CONFLICT (token) DO UPDATE SET last_seen = excluded.last_seen, beats = beats + 1
    `).bind(token, now),
    db.prepare(`
      SELECT COUNT(*) AS live FROM visitor_presence
      WHERE last_seen > ? AND (token = ? OR beats >= 2)
    `).bind(now - ACTIVE_MS, token),
  ])
  if (!write.success || !count.success) throw new Error('Presence heartbeat failed')
  const result = count.results[0]
  if (typeof result?.live !== 'number') throw new Error('Presence count is missing')

  if (crypto.getRandomValues(new Uint8Array(1))[0] < 26) {
    await db.batch([
      db.prepare('DELETE FROM visitor_presence WHERE last_seen < ?').bind(now - 30 * 60_000),
      db.prepare('DELETE FROM visitor_presence_limits WHERE window_start < ?').bind(now - 24 * 60 * 60_000),
    ])
  }
  return result.live
}

export async function presenceIpHash(ip: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const hash = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`presence:${ip}`))
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
