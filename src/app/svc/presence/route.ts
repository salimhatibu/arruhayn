import { getCloudflareContext } from '@opennextjs/cloudflare'

import { presenceIpHash, recordPresence } from '@/lib/presence'

const BOT = /bot|crawler|spider|slurp|headless|preview|lighthouse/i
const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  const site = request.headers.get('sec-fetch-site')
  if ((origin && origin !== new URL(request.url).origin) || (site && site !== 'same-origin' && site !== 'none')) {
    return new Response(null, { status: 403, headers: NO_STORE })
  }
  const agent = request.headers.get('user-agent') ?? ''
  if (agent.length < 12 || BOT.test(agent)) return new Response(null, { status: 204, headers: NO_STORE })

  const cookie = request.headers.get('cookie')?.split(';').map((part) => part.trim()).find((part) => part.startsWith('arruhayn_presence='))?.slice('arruhayn_presence='.length)
  const token = cookie && TOKEN.test(cookie) ? cookie : crypto.randomUUID()

  try {
    const { env } = await getCloudflareContext({ async: true })
    if (!env.PAYLOAD_SECRET) throw new Error('Presence rate-limiting secret is not configured')
    const ipHash = await presenceIpHash(request.headers.get('cf-connecting-ip') || 'unknown', env.PAYLOAD_SECRET)
    const live = await recordPresence(env.D1, token, ipHash, Date.now())
    if (live === null) return new Response(null, { status: 429, headers: NO_STORE })
    const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
    return Response.json({ live }, { headers: {
      ...NO_STORE,
      'Set-Cookie': `arruhayn_presence=${token}; Path=/; Max-Age=21600; HttpOnly; SameSite=Lax${secure}`,
    } })
  } catch (error) {
    console.error('Presence heartbeat failed', error)
    return Response.json({ error: 'Presence unavailable' }, { status: 503, headers: NO_STORE })
  }
}
