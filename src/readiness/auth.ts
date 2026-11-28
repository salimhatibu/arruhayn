// Sign-in for readiness members. Members are not staff: they never touch the Payload admin, so they
// get their own password hashes and their own session cookie, and the public Worker serves them.

import { jwtVerify, SignJWT } from 'jose'
import { cookies } from 'next/headers'

import type { ReadinessMember } from '@/payload-types'

export const SESSION_COOKIE = 'arruhayn_readiness'
const SESSION_DAYS = 30
// Cloudflare Workers allow at most 100,000 PBKDF2 iterations.
const ITERATIONS = 100_000

const encoder = new TextEncoder()
const toB64 = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
const fromB64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derive(password, salt, ITERATIONS)
  return `pbkdf2$${ITERATIONS}$${toB64(salt)}$${toB64(hash)}`
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [scheme, iter, salt, hash] = (stored ?? '').split('$')
  if (scheme !== 'pbkdf2' || !iter || !salt || !hash) return false
  const actual = new Uint8Array(await derive(password, fromB64(salt), Number(iter)))
  const expected = fromB64(hash)
  if (actual.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i]
  return diff === 0
}

export const passwordProblem = (password: unknown): string | null =>
  typeof password !== 'string' || password.length < 10
    ? 'Use a password of at least 10 characters.'
    : password.length > 200
      ? 'Use a password of 200 characters or fewer.'
      : null

export async function sha256(text: string): Promise<string> {
  return toB64(await crypto.subtle.digest('SHA-256', encoder.encode(text)))
}

const secretKey = async () => {
  const secret = process.env.PAYLOAD_SECRET
  if (!secret) throw new Error('PAYLOAD_SECRET is not set.')
  return new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(`${secret}:readiness-session`)))
}

export async function createSessionToken(memberId: number | string, sessionVersion: number): Promise<string> {
  return new SignJWT({ sv: sessionVersion })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(memberId))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(await secretKey())
}

export async function readSessionToken(token: string | undefined): Promise<{ id: string; sv: number } | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, await secretKey(), { algorithms: ['HS256'] })
    if (!payload.sub) return null
    return { id: payload.sub, sv: Number(payload.sv ?? 0) }
  } catch {
    return null
  }
}

export const sessionCookie = (token: string) => ({
  name: SESSION_COOKIE,
  value: token,
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_DAYS * 24 * 60 * 60,
})

export async function setSession(member: Pick<ReadinessMember, 'id' | 'sessionVersion'>) {
  const store = await cookies()
  store.set(sessionCookie(await createSessionToken(member.id, member.sessionVersion ?? 0)))
}

export async function clearSession() {
  const store = await cookies()
  store.delete(SESSION_COOKIE)
}

// The signed-in member, or null. Works in pages and in route handlers.
export async function currentMember(): Promise<ReadinessMember | null> {
  const store = await cookies()
  const session = await readSessionToken(store.get(SESSION_COOKIE)?.value)
  if (!session) return null
  // Loaded here so the password helpers above can be used without the database (in tests).
  const { getPayloadClient } = await import('@/lib/payload')
  const payload = await getPayloadClient()
  const member = await payload
    .findByID({ collection: 'readiness-members', id: session.id, overrideAccess: true, depth: 0 })
    .catch((): null => null)
  if (!member || (member.sessionVersion ?? 0) !== session.sv) return null
  return member as ReadinessMember
}

// Form posts must come from this site. The session cookie is SameSite=Lax, and this check closes
// the remaining gap for older browsers.
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return false
  try {
    return new URL(origin).host === new URL(request.url).host || origin === process.env.PUBLIC_URL
  } catch {
    return false
  }
}
