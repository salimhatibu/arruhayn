import { errorJson } from '@/lib/staff'
import { getPayloadClient } from '@/lib/payload'
import { currentMember } from '@/readiness/auth'
import { memberSubmissions } from '@/readiness/server'
import { profileOf } from '@/matchmaking/server'

// A member's own data, as one JSON file (their right of access).
export async function GET() {
  const member = await currentMember()
  if (!member) return errorJson('Sign in first.', 401)
  const payload = await getPayloadClient()
  const docs = await memberSubmissions(payload, member.id)
  const {
    passwordHash: _p,
    sessionVersion: _s,
    failedLogins: _f,
    lockedUntil: _l,
    resetTokenHash: _r,
    resetExpires: _e,
    decidedBy: _d,
    ...profile
  } = member
  const modules = Object.values(docs).map((d) => ({
    module: d.module,
    status: d.status,
    attempt: d.attempt,
    submittedAt: d.submittedAt,
    acknowledgedAt: d.acknowledgedAt,
    answers: d.answers,
    reanswers: d.reanswers,
    scores: (d.reviews ?? []).map((r) => ({ question: r.itemId, score: r.score, note: r.note })),
    feedback: d.feedback,
    earlierAttempts: d.history,
  }))
  // Their matchmaking profile too, without the internal verification notes and image key.
  const mp = await profileOf(payload, member.id)
  const matchmaking = mp
    ? {
        status: mp.status,
        submittedAt: mp.submittedAt,
        answers: mp.answers,
        consents: mp.consents,
        guardian: mp.guardian,
        masjidContact: mp.masjidContact,
        referrals: (mp.referrals ?? []).map(({ outcome: _o, note: _n, ...r }) => r),
        verification: { id: mp.verification?.idStatus, masjid: mp.verification?.masjidOutcome, wali: mp.verification?.guardianOutcome },
      }
    : null
  const stamp = new Date().toISOString().slice(0, 10)
  return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), profile, modules, matchmaking }, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="arruhayn-readiness-${stamp}.json"`,
      'cache-control': 'no-store',
    },
  })
}
