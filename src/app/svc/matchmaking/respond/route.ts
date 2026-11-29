import type { MatchSuggestion } from '@/payload-types'
import { getPayloadClient } from '@/lib/payload'
import { errorJson, json } from '@/lib/staff'
import { decide, isMmOpen, mmSettings, profileOf } from '@/matchmaking/server'
import { currentMember, sameOrigin } from '@/readiness/auth'

// A member's private answer to a suggestion: "Interested" or "Not interested".
export async function POST(request: Request) {
  if (!sameOrigin(request)) return errorJson('This request did not come from the site.', 403)
  const member = await currentMember()
  if (!member) return errorJson('Sign in first.', 401)
  const payload = await getPayloadClient()
  if (!isMmOpen(await mmSettings(payload))) return errorJson('Matchmaking is not open at the moment.', 403)
  const profile = await profileOf(payload, member.id)
  if (!profile || profile.status !== 'active') return errorJson('Your profile is not in the pool.', 403)
  const body = (await request.json().catch((): null => null)) as Record<string, unknown> | null
  const id = typeof body?.suggestion === 'number' ? body.suggestion : NaN
  const decision = body?.decision === 'interested' || body?.decision === 'declined' ? body.decision : null
  if (!Number.isInteger(id) || !decision) return errorJson('Choose Interested or Not interested.', 400)
  const s = (await payload.findByID({ collection: 'match-suggestions', id, depth: 0, overrideAccess: true }).catch((): null => null)) as MatchSuggestion | null
  const side = profile.gender === 'female' ? 'woman' : 'man'
  const mine = s && String(typeof s[side] === 'object' ? (s[side] as { id: number }).id : s[side]) === String(profile.id)
  if (!s || !mine) return errorJson('Suggestion not found.', 404)
  try {
    const r = await decide(payload, s, profile.gender === 'female' ? 'female' : 'male', decision)
    return json({ ok: true, matched: r.matched })
  } catch (e) {
    return errorJson((e as Error).message, 409)
  }
}
