import type { ReadinessMember } from '@/payload-types'
import { emailConfigured, sendMail } from '@/lib/email'
import { getPayloadClient } from '@/lib/payload'
import { errorJson, json } from '@/lib/staff'
import { verifyTurnstile } from '@/lib/turnstile'
import {
  clearSession,
  currentMember,
  hashPassword,
  passwordProblem,
  sameOrigin,
  setSession,
  sha256,
  verifyPassword,
} from '@/readiness/auth'
import { isOpen, readinessSettings } from '@/readiness/server'

// Readiness accounts: sign up, sign in, sign out, password reset, and deleting the account.
const LOCK_MINUTES = 15
const MAX_ATTEMPTS = 5

const validEmail = (email: string) => /^\S+@\S+\.\S+$/.test(email) && email.length <= 254
const generic = () => errorJson('That email and password do not match an account.', 401)

export async function POST(request: Request) {
  if (!sameOrigin(request)) return errorJson('This request did not come from the site.', 403)
  const body = (await request.json().catch((): null => null)) as Record<string, unknown> | null
  const action = typeof body?.action === 'string' ? body.action : ''
  const payload = await getPayloadClient()
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = body?.password

  if (action === 'signup') {
    const settings = await readinessSettings(payload)
    if (!isOpen(settings)) return errorJson('The readiness programme is not open yet.', 403)
    const displayName = typeof body?.displayName === 'string' ? body.displayName.trim() : ''
    if (!displayName || displayName.length > 80) return errorJson('Choose a display name of up to 80 characters.', 400)
    if (!validEmail(email)) return errorJson('Enter a valid email address.', 400)
    const problem = passwordProblem(password)
    if (problem) return errorJson(problem, 400)
    if (!(await verifyTurnstile(body?.token as string, request.headers.get('cf-connecting-ip')))) {
      return errorJson('The bot check failed. Reload the page and try again.', 403)
    }
    const existing = await payload.find({ collection: 'readiness-members', where: { email: { equals: email } }, limit: 1, overrideAccess: true })
    if (existing.docs.length) return errorJson('An account with this email already exists. Sign in instead.', 409)
    const member = (await payload.create({
      collection: 'readiness-members',
      overrideAccess: true,
      data: { email, displayName, passwordHash: await hashPassword(password as string), status: 'started', sessionVersion: 0 },
    })) as ReadinessMember
    await setSession(member)
    return json({ ok: true }, 201)
  }

  if (action === 'login') {
    if (!validEmail(email) || typeof password !== 'string') return generic()
    const found = await payload.find({ collection: 'readiness-members', where: { email: { equals: email } }, limit: 1, overrideAccess: true })
    const member = found.docs[0] as ReadinessMember | undefined
    if (!member) {
      // Same work as a real check, so timing does not reveal who has an account.
      await verifyPassword(password, 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=')
      return generic()
    }
    if (member.lockedUntil && new Date(member.lockedUntil) > new Date()) {
      return errorJson(`Too many attempts. Try again in ${LOCK_MINUTES} minutes.`, 429)
    }
    if (!(await verifyPassword(password, member.passwordHash))) {
      const failed = (member.failedLogins ?? 0) + 1
      await payload.update({
        collection: 'readiness-members',
        id: member.id,
        overrideAccess: true,
        context: { systemUpdate: true },
        data:
          failed >= MAX_ATTEMPTS
            ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() }
            : { failedLogins: failed },
      })
      return generic()
    }
    if (member.failedLogins || member.lockedUntil) {
      await payload.update({
        collection: 'readiness-members',
        id: member.id,
        overrideAccess: true,
        context: { systemUpdate: true },
        data: { failedLogins: 0, lockedUntil: null },
      })
    }
    await setSession(member)
    return json({ ok: true })
  }

  if (action === 'logout') {
    await clearSession()
    return json({ ok: true })
  }

  if (action === 'forgot') {
    if (!emailConfigured()) {
      return errorJson('Password reset by email is not switched on yet. Please contact the facilitator.', 503)
    }
    if (!(await verifyTurnstile(body?.token as string, request.headers.get('cf-connecting-ip')))) {
      return errorJson('The bot check failed. Reload the page and try again.', 403)
    }
    const found = validEmail(email)
      ? await payload.find({ collection: 'readiness-members', where: { email: { equals: email } }, limit: 1, overrideAccess: true })
      : null
    const member = found?.docs[0]
    if (member) {
      const token = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '')
      await payload.update({
        collection: 'readiness-members',
        id: member.id,
        overrideAccess: true,
        context: { systemUpdate: true },
        data: { resetTokenHash: await sha256(token), resetExpires: new Date(Date.now() + 60 * 60_000).toISOString() },
      })
      const base = process.env.PUBLIC_URL ?? new URL(request.url).origin
      const link = `${base}/en/guides/readiness/reset?t=${token}`
      await sendMail({
        to: email,
        subject: 'Reset your Arruhayn readiness password',
        text: `Assalamu alaykum,\n\nUse this link within one hour to choose a new password:\n${link}\n\nIf you did not ask for this, ignore this email.`,
        html: `<p>Assalamu alaykum,</p><p>Use this link within one hour to choose a new password:</p><p><a href="${link}">Choose a new password</a></p><p>If you did not ask for this, ignore this email.</p>`,
      }).catch((): undefined => undefined)
    }
    // The same reply either way, so the form cannot be used to find out who has an account.
    return json({ ok: true })
  }

  if (action === 'reset') {
    const token = typeof body?.t === 'string' ? body.t : ''
    const problem = passwordProblem(password)
    if (problem) return errorJson(problem, 400)
    if (!token) return errorJson('This reset link is not valid.', 400)
    const found = await payload.find({
      collection: 'readiness-members',
      where: { resetTokenHash: { equals: await sha256(token) } },
      limit: 1,
      overrideAccess: true,
    })
    const member = found.docs[0] as ReadinessMember | undefined
    if (!member || !member.resetExpires || new Date(member.resetExpires) < new Date()) {
      return errorJson('This reset link has expired. Ask for a new one.', 400)
    }
    // A new session version signs out every other device.
    const updated = (await payload.update({
      collection: 'readiness-members',
      id: member.id,
      overrideAccess: true,
      context: { systemUpdate: true },
      data: {
        passwordHash: await hashPassword(password as string),
        resetTokenHash: null,
        resetExpires: null,
        failedLogins: 0,
        lockedUntil: null,
        sessionVersion: (member.sessionVersion ?? 0) + 1,
      },
    })) as ReadinessMember
    await setSession(updated)
    return json({ ok: true })
  }

  if (action === 'delete') {
    const member = await currentMember()
    if (!member) return errorJson('Sign in first.', 401)
    if (typeof password !== 'string' || !(await verifyPassword(password, (await fullMember(member.id))?.passwordHash))) {
      return errorJson('Enter your password to confirm.', 403)
    }
    // Deleting the member also deletes their modules (see the collection's afterDelete hook).
    await payload.delete({ collection: 'readiness-members', id: member.id, overrideAccess: true })
    await clearSession()
    return json({ ok: true })
  }

  return errorJson('Unknown action.', 400)
}

async function fullMember(id: number | string) {
  const payload = await getPayloadClient()
  return (await payload.findByID({ collection: 'readiness-members', id, overrideAccess: true, depth: 0 })) as ReadinessMember
}
