import { getPayloadClient } from '@/lib/payload'
import { errorJson, json } from '@/lib/staff'
import { RoomError, roomAction } from '@/matchmaking/room'
import { matchByToken, notifyFacilitator, waliDecides } from '@/matchmaking/server'
import { sameOrigin } from '@/readiness/auth'

// The woman's wali and the man's representative act through private links (they have no accounts).
// The wali agrees or declines; both can then post in the room and raise concerns.
export async function POST(request: Request) {
  if (!sameOrigin(request)) return errorJson('This request did not come from the site.', 403)
  const body = (await request.json().catch((): null => null)) as Record<string, unknown> | null
  const token = typeof body?.token === 'string' ? body.token : ''
  const payload = await getPayloadClient()
  const found = await matchByToken(payload, token)
  if (!found) return errorJson('This link is not valid. Ask the facilitator for a new one.', 404)
  const { match, role } = found
  const action = typeof body?.action === 'string' ? body.action : ''

  if (action === 'agree' || action === 'decline') {
    if (role !== 'wali') return errorJson('Only the wali can decide.', 403)
    try {
      await waliDecides(payload, match, action === 'agree' ? 'agreed' : 'declined')
    } catch (e) {
      return errorJson((e as Error).message, 409)
    }
    await notifyFacilitator(payload, `The wali ${action === 'agree' ? 'agreed' : 'declined'}`, `The wali ${action === 'agree' ? 'agreed to' : 'declined'} ${match.title}.`)
    return json({ ok: true })
  }

  if (!['active', 'paused', 'review', 'wali'].includes(match.status)) return errorJson('This match has ended.', 409)
  try {
    return json(await roomAction(payload, match, role, body))
  } catch (e) {
    if (e instanceof RoomError) return errorJson(e.message, e.status)
    throw e
  }
}
