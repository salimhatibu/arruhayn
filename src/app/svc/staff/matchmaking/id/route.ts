import { hasRole } from '@/access/roles'
import { getPayloadClient } from '@/lib/payload'
import { errorJson, staffUser } from '@/lib/staff'
import type { MatchProfile } from '@/payload-types'
import { readIdImage } from '@/matchmaking/server'

// The uploaded ID image, for the facilitator only. Never cached.
export async function GET(request: Request) {
  const user = await staffUser(request)
  if (!user || !hasRole(user, 'facilitator')) return errorJson('Only the facilitator can see ID images.', 403)
  const id = new URL(request.url).searchParams.get('profile') ?? ''
  if (!/^\d+$/.test(id)) return errorJson('Not found', 404)
  const payload = await getPayloadClient()
  const profile = (await payload.findByID({ collection: 'match-profiles', id, depth: 0, overrideAccess: true }).catch((): null => null)) as MatchProfile | null
  const key = profile?.verification?.idKey
  if (!key) return errorJson('There is no ID image for this profile. It may already have been checked and deleted.', 404)
  const object = await readIdImage(key)
  if (!object) return errorJson('The ID image could not be found.', 404)
  return new Response(object.body, {
    headers: {
      'content-type': object.httpMetadata?.contentType ?? 'image/jpeg',
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; img-src 'self'",
    },
  })
}
