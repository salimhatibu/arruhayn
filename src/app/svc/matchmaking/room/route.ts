import { getPayloadClient } from '@/lib/payload'
import { errorJson, json } from '@/lib/staff'
import { RoomError, roomAction } from '@/matchmaking/room'
import { currentMatchFor, profileOf } from '@/matchmaking/server'
import { currentMember, sameOrigin } from '@/readiness/auth'

// The woman or the man in their current match room: send, report a concern, or end the match.
export async function POST(request: Request) {
  if (!sameOrigin(request)) return errorJson('This request did not come from the site.', 403)
  const member = await currentMember()
  if (!member) return errorJson('Sign in first.', 401)
  const payload = await getPayloadClient()
  const profile = await profileOf(payload, member.id)
  const match = profile && (await currentMatchFor(payload, profile.id))
  if (!profile || !match) return errorJson('You are not in a match.', 404)
  const body = (await request.json().catch((): null => null)) as Record<string, unknown> | null
  try {
    return json(await roomAction(payload, match, profile.gender === 'female' ? 'woman' : 'man', body))
  } catch (e) {
    if (e instanceof RoomError) return errorJson(e.message, e.status)
    throw e
  }
}
