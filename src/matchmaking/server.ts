// Database helpers for matchmaking: settings, the matching run, members' blind decisions, the steps
// of a match, and the scheduled jobs. Everything here runs with overrideAccess, so callers must
// check who is asking first.

import type { Payload, PayloadRequest } from 'payload'

import type { Gender } from '@/readiness/bank'
import type { Answers } from '@/readiness/rules'
import type { Match, MatchProfile, MatchSuggestion, MatchmakingSetting, ReadinessMember } from '@/payload-types'

import { MM_VERSION, STANDARD_AGENDA } from './bank'
import {
  alignments,
  band,
  DEFAULT_GROUP_WEIGHTS,
  frictions,
  GROUP_LABELS,
  GROUPS,
  oneWay,
  pairKey,
  parseRates,
  planSuggestions,
  toProfile,
  type Group,
  type Profile,
} from './engine'

const DAY = 86_400_000
const OPEN_SUGGESTION = ['proposed', 'released']
const idOf = (v: unknown): number | string | null =>
  v && typeof v === 'object' && 'id' in v ? (v as { id: number | string }).id : (v as number | string | null) ?? null

export async function mmSettings(payload: Payload): Promise<MatchmakingSetting> {
  return payload.findGlobal({ slug: 'matchmaking-settings', overrideAccess: true, depth: 0 })
}

// Matchmaking is open only when the facilitator has ticked "open" and signed off this build.
export const isMmOpen = (s: Pick<MatchmakingSetting, 'open' | 'signedOffVersion'>) => Boolean(s.open && s.signedOffVersion === MM_VERSION)

export function engineSettings(s: MatchmakingSetting) {
  const w = (s.weights ?? {}) as Partial<Record<Group, number | null>>
  const weights = Object.fromEntries(GROUPS.map((g) => [g, typeof w[g] === 'number' ? (w[g] as number) : DEFAULT_GROUP_WEIGHTS[g]])) as Record<Group, number>
  return {
    weights,
    rates: parseRates(s.rates),
    threshold: s.threshold ?? 0.6,
    maxSuggestions: Math.min(5, s.maxSuggestions ?? 5),
  }
}

const randomToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function r2() {
  const { getCloudflareContext } = await import('@opennextjs/cloudflare')
  const { env } = await getCloudflareContext({ async: true })
  return env.R2
}

// ---------------------------------------------------------------------------------------------
// Profiles

export async function profileOf(payload: Payload, memberId: number | string): Promise<MatchProfile | null> {
  const res = await payload.find({ collection: 'match-profiles', where: { member: { equals: memberId } }, limit: 1, depth: 0, overrideAccess: true })
  return (res.docs[0] as MatchProfile | undefined) ?? null
}

export async function setProfileStatus(payload: Payload, id: number | string, data: Partial<MatchProfile>, req?: PayloadRequest) {
  await payload.update({ collection: 'match-profiles', id, data, overrideAccess: true, context: { systemUpdate: true }, req })
}

// The ID image lives under private/ in R2, which the public media route refuses to serve.
export const ID_PREFIX = 'private/id/'

export async function storeIdImage(payload: Payload, profile: MatchProfile, body: ArrayBuffer, contentType: string) {
  const bucket = await r2()
  const key = `${ID_PREFIX}${crypto.randomUUID()}`
  await bucket.put(key, body, { httpMetadata: { contentType } })
  const old = profile.verification?.idKey
  if (old) await bucket.delete(old).catch(() => {})
  await setProfileStatus(payload, profile.id, {
    verification: { ...profile.verification, idKey: key, idStatus: 'uploaded', idUploadedAt: new Date().toISOString() },
  })
}

export async function readIdImage(key: string) {
  if (!key.startsWith(ID_PREFIX)) return null
  return (await r2()).get(key)
}

export async function deleteIdImage(payload: Payload, profileId: number | string | null, key: string, req?: PayloadRequest) {
  if (key.startsWith(ID_PREFIX)) await (await r2()).delete(key).catch(() => {})
  if (profileId === null) return
  const doc = (await payload.findByID({ collection: 'match-profiles', id: profileId, depth: 0, overrideAccess: true, req })) as MatchProfile
  await setProfileStatus(payload, profileId, { verification: { ...doc.verification, idKey: null } }, req)
}

// Withdraws every open suggestion involving these profiles, except `keep`.
export async function withdrawSuggestionsFor(payload: Payload, profileIds: (number | string)[], req?: PayloadRequest, keep?: number | string) {
  if (!profileIds.length) return 0
  const res = await payload.find({
    collection: 'match-suggestions',
    where: {
      and: [
        { status: { in: OPEN_SUGGESTION } },
        { or: [{ woman: { in: profileIds } }, { man: { in: profileIds } }] },
      ],
    },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  let n = 0
  for (const s of res.docs) {
    if (keep !== undefined && String(s.id) === String(keep)) continue
    await payload.update({ collection: 'match-suggestions', id: s.id, data: { status: 'withdrawn' }, overrideAccess: true, context: { systemUpdate: true }, req })
    n++
  }
  return n
}

// Readiness scores (0 to 1) for the engine: deen is aqeedah with worship, character is
// communication with self-knowledge.
async function readinessScores(payload: Payload, member: ReadinessMember) {
  const { memberSubmissions, readinessSettings, rulesSettings, statesOf } = await import('@/readiness/server')
  const { dimensionScores } = await import('@/readiness/rules')
  const settings = await readinessSettings(payload)
  const scores = dimensionScores((member.gender ?? 'female') as Gender, statesOf(await memberSubmissions(payload, member.id)), rulesSettings(settings).views)
  const avg = (...xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => typeof x === 'number')
    return v.length ? v.reduce((s, x) => s + x, 0) / v.length / 100 : null
  }
  return { deen: avg(scores.AQ.pct, scores.WS.pct), character: avg(scores.CC.pct, scores.SK.pct) }
}

const masjidArea = (answers: Answers) => {
  const v = answers['M1.02']?.v
  return typeof v === 'string' ? v.split(/[,\n]/)[0].trim().toLowerCase() : ''
}

export async function engineProfile(payload: Payload, doc: MatchProfile): Promise<Profile> {
  const member = (await payload.findByID({ collection: 'readiness-members', id: idOf(doc.member)!, depth: 0, overrideAccess: true })) as ReadinessMember
  const answers = (doc.answers ?? {}) as Answers
  const { deen, character } = await readinessScores(payload, member)
  return toProfile({
    id: String(doc.id),
    gender: (doc.gender ?? member.gender ?? 'female') as Gender,
    dateOfBirth: member.dateOfBirth,
    country: doc.country ?? member.country,
    city: doc.city ?? member.city,
    answers,
    deen,
    character,
    referralsPositive: (doc.referrals ?? []).filter((r) => r.outcome === 'positive').length,
    poolSince: doc.poolSince,
    masjidArea: masjidArea(answers),
  })
}

// ---------------------------------------------------------------------------------------------
// The matching run: proposes pairs for the facilitator to approve. Nobody sees them until released.

export async function runMatching(payload: Payload, req?: PayloadRequest) {
  const settings = await mmSettings(payload)
  const opts = engineSettings(settings)
  const active = await payload.find({ collection: 'match-profiles', where: { status: { equals: 'active' } }, pagination: false, depth: 0, overrideAccess: true, req })
  const docs = active.docs as MatchProfile[]
  const pool: Profile[] = []
  for (const d of docs) {
    const p = await engineProfile(payload, d)
    if (p.gender === 'male' && p.wivesNow > 0 && settings.marriedMenAdmitted === false) continue
    pool.push(p)
  }

  // Every pair ever suggested is never suggested again; open ones count toward each person's cap.
  const all = await payload.find({ collection: 'match-suggestions', pagination: false, depth: 0, overrideAccess: true, req })
  const blocked = new Set<string>()
  const current: Record<string, number> = {}
  for (const s of all.docs as MatchSuggestion[]) {
    const w = String(idOf(s.woman))
    const m = String(idOf(s.man))
    blocked.add(pairKey(w, m))
    if (OPEN_SUGGESTION.includes(s.status)) {
      current[w] = (current[w] ?? 0) + 1
      current[m] = (current[m] ?? 0) + 1
    }
  }

  const plan = planSuggestions(pool, { ...opts, current, blocked })
  const byId = new Map(pool.map((p) => [p.id, p]))
  const titleOf = new Map(docs.map((d) => [String(d.id), d.title ?? `Profile ${d.id}`]))
  for (const c of plan) {
    const w = byId.get(c.a)!
    const m = byId.get(c.b)!
    const fromW = oneWay(w, m, opts.weights, opts.rates)
    const fromM = oneWay(m, w, opts.weights, opts.rates)
    const groups = GROUPS.map((g) => `${GROUP_LABELS[g]}: ${Math.round(fromW.groups[g] * 100)} / ${Math.round(fromM.groups[g] * 100)}`).join('\n')
    await payload.create({
      collection: 'match-suggestions',
      overrideAccess: true,
      req,
      data: {
        title: `${titleOf.get(c.a)} & ${titleOf.get(c.b)}`,
        woman: Number(c.a),
        man: Number(c.b),
        score: c.score,
        status: 'proposed',
        details: [
          `Mutual score ${c.score} (${band(c.score)}). Her view of him ${Math.round(fromW.score * 100)}, his view of her ${Math.round(fromM.score * 100)}.`,
          '',
          'By area (her view / his view):',
          groups,
          '',
          'Possible differences to discuss later:',
          ...frictions(w, m, opts.rates).map((f) => `• ${f}`),
        ].join('\n'),
        womanAlignments: alignments(w, m, fromW),
        manAlignments: alignments(m, w, fromM),
      },
    })
  }

  const summary = `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC: ${pool.length} profiles in the pool, ${plan.length} new suggestions proposed.`
  await payload.updateGlobal({
    slug: 'matchmaking-settings',
    data: { lastRunAt: new Date().toISOString(), lastRunSummary: summary },
    overrideAccess: true,
    context: { systemUpdate: true },
    req,
  })
  return { pool: pool.length, proposed: plan.length }
}

// ---------------------------------------------------------------------------------------------
// A member's decision on a released suggestion. Neither side sees the other's choice; only when
// both say "Interested" does a match begin, and then both leave everyone else's lists.

export async function decide(payload: Payload, suggestion: MatchSuggestion, side: Gender, decision: 'interested' | 'declined') {
  if (suggestion.status !== 'released') throw new Error('This suggestion is no longer open.')
  if (suggestion.expiresAt && new Date(suggestion.expiresAt) < new Date()) throw new Error('This suggestion has expired.')
  const field = side === 'female' ? 'womanDecision' : 'manDecision'
  if (suggestion[field] !== 'pending') throw new Error('You have already answered this suggestion.')
  const next = { ...suggestion, [field]: decision }
  const both = next.womanDecision === 'interested' && next.manDecision === 'interested'
  const status = decision === 'declined' ? 'closed' : both ? 'both-interested' : 'released'
  await payload.update({
    collection: 'match-suggestions',
    id: suggestion.id,
    data: { [field]: decision, ...(status === 'released' ? {} : { status }) },
    overrideAccess: true,
    context: { systemUpdate: true },
  })
  // Read it back: if both answered at the same moment, each saw the other as still waiting.
  const fresh = (await payload.findByID({ collection: 'match-suggestions', id: suggestion.id, depth: 0, overrideAccess: true })) as MatchSuggestion
  const mutualNow = fresh.womanDecision === 'interested' && fresh.manDecision === 'interested'
  if (!both && !mutualNow) return { matched: false as const }
  const already = await payload.find({ collection: 'matches', where: { suggestion: { equals: suggestion.id } }, limit: 1, depth: 0, overrideAccess: true })
  if (already.docs.length) return { matched: true as const, match: already.docs[0] as Match }
  if (fresh.status !== 'both-interested') {
    await payload.update({ collection: 'match-suggestions', id: suggestion.id, data: { status: 'both-interested' }, overrideAccess: true, context: { systemUpdate: true } })
  }

  const womanId = idOf(suggestion.woman)!
  const manId = idOf(suggestion.man)!
  const match = await payload.create({
    collection: 'matches',
    overrideAccess: true,
    data: { title: suggestion.title ?? `Match ${suggestion.id}`, woman: Number(womanId), man: Number(manId), suggestion: suggestion.id, status: 'review' },
  })
  for (const id of [womanId, manId]) await setProfileStatus(payload, id, { status: 'in-match' })
  await withdrawSuggestionsFor(payload, [womanId, manId], undefined, suggestion.id)
  await notifyFacilitator(payload, 'A new match needs your review', `Both sides said "Interested": ${match.title}. Review it in the staff desk under Matchmaking › Matches.`)
  return { matched: true as const, match }
}

// ---------------------------------------------------------------------------------------------
// The steps of a match

export async function setMatchStatus(payload: Payload, match: Match, to: Match['status'], extra: Partial<Match> = {}, req?: PayloadRequest) {
  const doc = (await payload.update({
    collection: 'matches',
    id: match.id,
    data: { ...extra, status: to },
    overrideAccess: true,
    context: { systemUpdate: true },
    req,
  })) as Match
  await onMatchStatus(payload, doc, match.status, req)
  return doc
}

export async function onMatchStatus(payload: Payload, doc: Match, from: string | undefined, req?: PayloadRequest) {
  const settings = await mmSettings(payload)
  const womanId = idOf(doc.woman)!
  const manId = idOf(doc.man)!
  const update = (data: Partial<Match>) =>
    payload.update({ collection: 'matches', id: doc.id, data, overrideAccess: true, context: { systemUpdate: true }, req })

  if (doc.status === 'wali') {
    const waliToken = doc.waliToken || randomToken()
    const repToken = doc.repToken || randomToken()
    await update({ waliToken, repToken, waliDecision: 'pending' })
    const woman = (await payload.findByID({ collection: 'match-profiles', id: womanId, depth: 0, overrideAccess: true, req })) as MatchProfile
    const email = woman.guardian?.email
    if (email) {
      await mail(email, 'A proposal for the woman you are wali for', [
        'Assalamu alaykum.',
        '',
        'A man has been suggested through the Arruhayn matchmaking programme for the woman you are wali for, and both of them have said they are interested.',
        'Please read his details and give your decision here:',
        `${publicUrl()}/en/guides/matchmaking/wali?t=${waliToken}`,
        '',
        'Keep this link private. Anyone with it can act as the wali for this match.',
      ])
    }
  }

  if (doc.status === 'active' && from !== 'paused') {
    const [w, m] = await Promise.all([
      payload.findByID({ collection: 'match-profiles', id: womanId, depth: 0, overrideAccess: true, req }),
      payload.findByID({ collection: 'match-profiles', id: manId, depth: 0, overrideAccess: true, req }),
    ])
    const rates = engineSettings(settings).rates
    const agenda = doc.agenda?.length
      ? doc.agenda
      : [
          ...frictions(await engineProfile(payload, w as MatchProfile), await engineProfile(payload, m as MatchProfile), rates).map((text) => ({ meeting: '0' as const, text })),
          ...STANDARD_AGENDA.map((a) => ({ meeting: String(a.meeting) as '1' | '2' | '3', text: a.text })),
        ]
    await update({ agenda, startedAt: doc.startedAt ?? new Date().toISOString() })
    for (const p of [w, m] as MatchProfile[]) {
      const member = (await payload.findByID({ collection: 'readiness-members', id: idOf(p.member)!, depth: 0, overrideAccess: true, req })) as ReadinessMember
      await mail(member.email, 'Your match room is open', [
        'Assalamu alaykum.',
        '',
        'The wali has agreed, and your supervised match room is now open, with the questions to go through before and during your meetings.',
        `${publicUrl()}/en/guides/matchmaking/match`,
      ])
    }
    const rep = (m as MatchProfile).guardian
    if (rep?.email && rep.route === 'representative') {
      await mail(rep.email, 'A match room is open', ['Assalamu alaykum.', '', 'You are the representative in a supervised match room:', `${publicUrl()}/en/guides/matchmaking/wali?t=${(doc.repToken as string) ?? ''}`])
    }
  }

  if (doc.status === 'nikah') {
    await update({ endedAt: new Date().toISOString() })
    for (const id of [womanId, manId]) await setProfileStatus(payload, id, { status: 'closed' }, req)
  }

  if (doc.status === 'ended') {
    await update({ endedAt: new Date().toISOString() })
    const until = new Date(Date.now() + (settings.cooldownDays ?? 14) * DAY).toISOString()
    for (const id of [womanId, manId]) await setProfileStatus(payload, id, { status: 'cooldown', cooldownUntil: until }, req)
  }
}

// The wali's answer from his link.
export async function waliDecides(payload: Payload, match: Match, decision: 'agreed' | 'declined') {
  if (match.status !== 'wali' || match.waliDecision !== 'pending') throw new Error('This match is not waiting for the wali.')
  return setMatchStatus(payload, match, decision === 'agreed' ? 'active' : 'ended', { waliDecision: decision })
}

// The match a member is in now (review, with the wali, active or paused), if any.
export async function currentMatchFor(payload: Payload, profileId: number | string): Promise<Match | null> {
  const res = await payload.find({
    collection: 'matches',
    where: { and: [{ status: { in: ['review', 'wali', 'active', 'paused'] } }, { or: [{ woman: { equals: profileId } }, { man: { equals: profileId } }] }] },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  return (res.docs[0] as Match | undefined) ?? null
}

export async function matchByToken(payload: Payload, token: string): Promise<{ match: Match; role: 'wali' | 'representative' } | null> {
  if (!token || token.length < 20 || token.length > 64) return null
  for (const [field, role] of [['waliToken', 'wali'], ['repToken', 'representative']] as const) {
    const res = await payload.find({ collection: 'matches', where: { [field]: { equals: token } }, limit: 1, depth: 0, overrideAccess: true })
    if (res.docs[0]) return { match: res.docs[0] as Match, role }
  }
  return null
}

// ---------------------------------------------------------------------------------------------
// Scheduled jobs (from /svc/staff/jobs)

export async function matchmakingJobs(payload: Payload) {
  const now = new Date()
  const done: Record<string, number> = {}

  // Released suggestions nobody answered in time close; a missing answer counts as "No reply".
  const due = await payload.find({
    collection: 'match-suggestions',
    where: { and: [{ status: { equals: 'released' } }, { expiresAt: { less_than: now.toISOString() } }] },
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })
  for (const s of due.docs as MatchSuggestion[]) {
    await payload.update({
      collection: 'match-suggestions',
      id: s.id,
      data: {
        status: 'closed',
        womanDecision: s.womanDecision === 'pending' ? 'expired' : s.womanDecision,
        manDecision: s.manDecision === 'pending' ? 'expired' : s.manDecision,
      },
      overrideAccess: true,
      context: { systemUpdate: true },
    })
  }
  done.suggestionsExpired = due.docs.length

  // Back into the pool after the pause.
  const back = await payload.find({
    collection: 'match-profiles',
    where: { and: [{ status: { equals: 'cooldown' } }, { cooldownUntil: { less_than: now.toISOString() } }] },
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })
  for (const p of back.docs) await setProfileStatus(payload, p.id, { status: 'active', cooldownUntil: null })
  done.profilesReturned = back.docs.length

  // ID images still unchecked after 30 days are deleted anyway.
  const stale = await payload.find({
    collection: 'match-profiles',
    where: { and: [{ 'verification.idKey': { exists: true } }, { 'verification.idUploadedAt': { less_than: new Date(now.getTime() - 30 * DAY).toISOString() } }] },
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })
  for (const p of stale.docs as MatchProfile[]) if (p.verification?.idKey) await deleteIdImage(payload, p.id, p.verification.idKey)
  done.idImagesExpired = stale.docs.length

  // The weekly matching run.
  const settings = await mmSettings(payload)
  const last = settings.lastRunAt ? new Date(settings.lastRunAt).getTime() : 0
  if (isMmOpen(settings) && now.getTime() - last > 7 * DAY - 30 * 60_000) {
    const r = await runMatching(payload)
    done.matchingProposed = r.proposed
  }
  return done
}

// ---------------------------------------------------------------------------------------------
// Mail (best effort: without Resend set up it is skipped)

const publicUrl = () => (process.env.PUBLIC_URL ?? '').replace(/\/$/, '')

async function mail(to: string | null | undefined, subject: string, lines: string[]) {
  if (!to) return
  const { emailConfigured, sendMail } = await import('@/lib/email')
  if (!emailConfigured()) return
  const text = lines.join('\n')
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const html = lines.map((l) => (l ? `<p>${esc(l).replace(/(https?:\/\/\S+)/g, '<a href="$1">$1</a>')}</p>` : '')).join('')
  await sendMail({ to, subject, text, html }).catch((e) => console.error('matchmaking mail failed', e))
}

export async function notifyMember(payload: Payload, profileId: number | string, subject: string, lines: string[]) {
  const p = (await payload.findByID({ collection: 'match-profiles', id: profileId, depth: 0, overrideAccess: true })) as MatchProfile
  const member = (await payload.findByID({ collection: 'readiness-members', id: idOf(p.member)!, depth: 0, overrideAccess: true })) as ReadinessMember
  await mail(member.email, subject, lines)
}

export async function notifyFacilitator(payload: Payload, subject: string, text: string) {
  const res = await payload.find({ collection: 'users', where: { roles: { contains: 'facilitator' } }, limit: 5, depth: 0, overrideAccess: true })
  for (const u of res.docs) await mail(u.email, subject, [text])
}


// Before a profile is deleted: end its match, and remove its suggestions, matches, room messages
// and concerns, so nothing about the person is left behind.
export async function deleteProfileLinks(payload: Payload, profileId: number | string, req?: PayloadRequest) {
  const current = await currentMatchFor(payload, profileId)
  if (current) await setMatchStatus(payload, current, 'ended', {}, req)
  const involving = { or: [{ woman: { equals: profileId } }, { man: { equals: profileId } }] }
  const matches = await payload.find({ collection: 'matches', where: involving, pagination: false, depth: 0, overrideAccess: true, req })
  const ids = matches.docs.map((m) => m.id)
  if (ids.length) {
    await payload.delete({ collection: 'match-reports', where: { match: { in: ids } }, overrideAccess: true, req })
    await payload.delete({ collection: 'match-messages', where: { match: { in: ids } }, overrideAccess: true, req })
    await payload.delete({ collection: 'matches', where: { id: { in: ids } }, overrideAccess: true, req })
  }
  await payload.delete({ collection: 'match-reports', where: { profile: { equals: profileId } }, overrideAccess: true, req })
  await payload.delete({ collection: 'match-suggestions', where: involving, overrideAccess: true, req })
}
