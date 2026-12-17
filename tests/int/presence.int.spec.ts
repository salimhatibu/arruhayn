// @vitest-environment node
import { drizzle } from '@payloadcms/db-d1-sqlite/drizzle/d1'
import type { MigrateUpArgs } from '@payloadcms/db-d1-sqlite'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPlatformProxy } from 'wrangler'

import { POST } from '@/app/svc/presence/route'
import { up } from '@/migrations/20261216_093000_presence'

const mocks = vi.hoisted(() => ({ context: vi.fn() }))
vi.mock('@opennextjs/cloudflare', () => ({ getCloudflareContext: mocks.context }))

let db: D1Database
let dispose: () => Promise<void>
let clock = 1_800_000_000_000
const ua = 'Mozilla/5.0 (compatible browser)'

beforeAll(async () => {
  const proxy = await getPlatformProxy<{ D1: D1Database }>({ persist: false, remoteBindings: false })
  db = proxy.env.D1
  dispose = proxy.dispose
  await up({ db: drizzle(db) } as MigrateUpArgs)
}, 60_000)

afterAll(async () => { await dispose?.() })

beforeEach(async () => {
  await db.batch([
    db.prepare('DELETE FROM visitor_presence'),
    db.prepare('DELETE FROM visitor_presence_limits'),
  ])
  clock = 1_800_000_000_000
  vi.spyOn(Date, 'now').mockImplementation(() => clock)
  mocks.context.mockResolvedValue({ env: { D1: db, PAYLOAD_SECRET: 'test-secret' } })
})

function heartbeat(ip: string, cookie?: string, headers: Record<string, string> = {}) {
  return POST(new Request('https://arruhayn.test/svc/presence', {
    method: 'POST',
    headers: { 'user-agent': ua, origin: 'https://arruhayn.test', 'cf-connecting-ip': ip, ...(cookie ? { cookie } : {}), ...headers },
  }))
}

describe('visitor presence', () => {
  it('counts confirmed other browsers, reuses cookies, and expires inactive visits', async () => {
    const first = await heartbeat('192.0.2.1')
    const firstCookie = first.headers.get('set-cookie')?.split(';')[0]
    expect(firstCookie).toBeTruthy()
    expect(first.headers.get('set-cookie')).toContain('HttpOnly; SameSite=Lax; Secure')
    expect(await first.json()).toEqual({ live: 1 })

    const second = await heartbeat('192.0.2.2')
    const secondCookie = second.headers.get('set-cookie')?.split(';')[0]
    expect(await second.json()).toEqual({ live: 1 })
    expect(await (await heartbeat('192.0.2.1', firstCookie)).json()).toEqual({ live: 1 })
    expect(await (await heartbeat('192.0.2.2', secondCookie)).json()).toEqual({ live: 2 })
    expect(await (await heartbeat('192.0.2.1', firstCookie)).json()).toEqual({ live: 2 })
    clock += 70_001
    expect(await (await heartbeat('192.0.2.1', firstCookie)).json()).toEqual({ live: 1 })
    vi.restoreAllMocks()
  })

  it('blocks cross-origin requests, bots, and excessive heartbeats', async () => {
    expect((await heartbeat('192.0.2.1', undefined, { origin: 'https://other.test' })).status).toBe(403)
    expect((await heartbeat('192.0.2.1', undefined, { 'user-agent': 'Some search crawler bot' })).status).toBe(204)
    let cookie: string | undefined
    for (let i = 0; i < 20; i++) {
      const response = await heartbeat('192.0.2.1', cookie)
      expect(response.status).toBe(200)
      cookie = response.headers.get('set-cookie')?.split(';')[0]
    }
    expect((await heartbeat('192.0.2.1', cookie)).status).toBe(429)
    const rows = await db.prepare('SELECT ip_hash FROM visitor_presence_limits').all<{ ip_hash: string }>()
    expect(rows.results[0].ip_hash).not.toContain('192.0.2.1')
    vi.restoreAllMocks()
  })
})
