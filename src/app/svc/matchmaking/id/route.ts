import { getPayloadClient } from '@/lib/payload'
import { errorJson, json } from '@/lib/staff'
import { isMmOpen, mmSettings, profileOf, storeIdImage } from '@/matchmaking/server'
import { currentMember, sameOrigin } from '@/readiness/auth'

// A member's ID image, with the face already covered in the browser. It is stored under private/,
// which the public media route never serves, seen only by the facilitator, and deleted once checked.

const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_BYTES = 5 * 1024 * 1024

export async function POST(request: Request) {
  if (!sameOrigin(request)) return errorJson('This request did not come from the site.', 403)
  const member = await currentMember()
  if (!member) return errorJson('Sign in first.', 401)
  const payload = await getPayloadClient()
  if (!isMmOpen(await mmSettings(payload))) return errorJson('Matchmaking is not open at the moment.', 403)
  const profile = await profileOf(payload, member.id)
  if (!profile) return errorJson('Start your matchmaking profile first.', 403)
  if (profile.verification?.idStatus === 'verified') return errorJson('Your ID has already been verified.', 409)
  if (!['draft', 'pending', 'paused'].includes(profile.status)) return errorJson('You cannot upload an ID at this stage.', 409)
  const form = await request.formData().catch((): null => null)
  const file = form?.get('file')
  if (!file || typeof file === 'string') return errorJson('Choose an image of your ID.', 400)
  if (!TYPES.has(file.type)) return errorJson('Upload a JPEG, PNG or WebP image.', 400)
  if (file.size > MAX_BYTES) return errorJson('The image must be 5 MB or smaller.', 400)
  if (form?.get('faceCovered') !== 'yes') return errorJson('Cover your face on the image before uploading.', 400)
  const bytes = await file.arrayBuffer()
  if (!looksLikeImage(new Uint8Array(bytes.slice(0, 12)), file.type)) return errorJson('That file is not a JPEG, PNG or WebP image.', 400)
  await storeIdImage(payload, profile, bytes, file.type)
  return json({ ok: true })
}

// Checks the file's first bytes, so a file merely named as an image is refused.
function looksLikeImage(b: Uint8Array, type: string) {
  if (type === 'image/jpeg') return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
  if (type === 'image/png') return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
  if (type === 'image/webp') return String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP'
  return false
}
