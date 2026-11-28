// Database helpers for the readiness programme: loading a member's modules, turning them into the
// shapes the rules use, and keeping the member's status and summary up to date.

import type { Payload, PayloadRequest } from 'payload'

import type { ReadinessMember, ReadinessSetting, ReadinessSubmission } from '@/payload-types'

import { BANK_VERSION, DIMENSIONS, itemsFor, MODULES, moduleById, type Dimension, type Gender } from './bank'
import {
  answerText,
  dimensionScores,
  eligibility,
  gateResults,
  type Answers,
  type Settings,
  type SubmissionState,
} from './rules'

export async function readinessSettings(payload: Payload): Promise<ReadinessSetting> {
  return payload.findGlobal({ slug: 'readiness-settings', overrideAccess: true, depth: 0 })
}

// The programme is open only when the facilitator has ticked "open" and signed off this build's
// question bank.
export const isOpen = (s: Pick<ReadinessSetting, 'open' | 'signedOffVersion'>) =>
  Boolean(s.open && s.signedOffVersion === BANK_VERSION)

export function rulesSettings(s: ReadinessSetting): Settings {
  const weights = s.weights as Partial<Record<Dimension, number | null>> | undefined
  return {
    passOverall: s.passOverall ?? undefined,
    passDimension: s.passDimension ?? undefined,
    passKnowledge: s.passKnowledge ?? undefined,
    weights: weights
      ? (Object.fromEntries(Object.entries(weights).filter(([, v]) => typeof v === 'number')) as Partial<Record<Dimension, number>>)
      : undefined,
    views: { r610: s.viewR610 ?? null, r712: s.viewR712 ?? null, r1002: s.viewR1002 ?? null },
  }
}

export function toState(doc: ReadinessSubmission): SubmissionState {
  const reviews: Record<string, number | null> = {}
  for (const r of doc.reviews ?? []) {
    if (r.itemId) reviews[r.itemId] = r.score === null || r.score === undefined || (r.score as string) === '' ? null : Number(r.score)
  }
  return {
    module: doc.module,
    status: doc.status,
    answers: (doc.answers ?? {}) as Answers,
    acknowledged: Boolean(doc.acknowledgedAt),
    reviews,
    reanswers: (doc.reanswers ?? {}) as Record<string, string>,
  }
}

export async function memberSubmissions(payload: Payload, memberId: number | string) {
  const res = await payload.find({
    collection: 'readiness-submissions',
    where: { member: { equals: memberId } },
    overrideAccess: true,
    pagination: false,
    depth: 0,
  })
  const docs: Record<string, ReadinessSubmission> = {}
  for (const doc of res.docs) docs[doc.module] = doc
  return docs
}

export const statesOf = (docs: Record<string, ReadinessSubmission>) =>
  Object.fromEntries(Object.entries(docs).map(([k, v]) => [k, toState(v)])) as Record<string, SubmissionState>

export async function memberEligibility(payload: Payload, memberId: number | string) {
  const member = (await payload.findByID({ collection: 'readiness-members', id: memberId, overrideAccess: true, depth: 0 })) as ReadinessMember
  const settings = await readinessSettings(payload)
  const docs = await memberSubmissions(payload, memberId)
  return eligibility((member.gender ?? 'female') as Gender, statesOf(docs), rulesSettings(settings))
}

// Plain text of every answer in a module, for the facilitator's "All answers" box.
export function answersAsText(moduleId: string, gender: Gender, answers: Answers): string {
  const mod = moduleById(moduleId)
  if (!mod) return ''
  const lines: string[] = []
  for (const item of itemsFor(mod, gender)) {
    const text = answerText(item, answers[item.id])
    lines.push(`${item.id} · ${item.text}\n${text || '(no answer)'}`)
  }
  const asked = answers._askedParents
  if (asked?.v) lines.push(`Asked parents: ${asked.v}${asked.why ? ` (${asked.why})` : ''}`)
  return lines.join('\n\n')
}

// Recomputes a member's status and summary after any change to their modules.
export async function refreshMember(payload: Payload, memberId: number | string, req?: PayloadRequest) {
  const member = (await payload.findByID({ collection: 'readiness-members', id: memberId, overrideAccess: true, depth: 0, req })) as ReadinessMember
  const gender = (member.gender ?? 'female') as Gender
  const settings = await readinessSettings(payload)
  const docs = await memberSubmissions(payload, memberId)
  const states = statesOf(docs)
  const rs = rulesSettings(settings)
  const result = eligibility(gender, states, rs)
  const scores = dimensionScores(gender, states, rs.views)
  const gates = gateResults(gender, states, rs.views)

  let status = member.status
  if (status !== 'passed' && status !== 'not-yet') {
    const anySubmitted = Object.values(states).some((s) => s.status !== 'draft')
    status = result.reviewed ? 'awaiting-decision' : result.complete ? 'awaiting-review' : anySubmitted ? 'in-progress' : 'started'
  }

  const dims = (Object.keys(DIMENSIONS) as Dimension[])
    .map((d) => `${DIMENSIONS[d]}: ${scores[d].pct ?? '–'}${scores[d].pending ? ` (${scores[d].pending} to review)` : ''}`)
    .join('\n')
  const summary = [
    result.eligible ? 'MEETS THE PASS REQUIREMENTS' : 'Does not meet the pass requirements yet',
    ...result.reasons.map((r) => `• ${r}`),
    '',
    `Overall: ${result.overall ?? '–'}`,
    `Knowledge check: ${result.knowledge ?? '–'}%`,
    `Modules submitted: ${MODULES.filter((m) => states[m.id] && states[m.id].status !== 'draft').length} of ${MODULES.length}`,
    '',
    dims,
    '',
    'Core questions:',
    ...gates.map((g) => `${g.id} ${g.status}`),
  ].join('\n')
  const flags = Object.values(docs)
    .map((d) => d.flags)
    .filter(Boolean)
    .join('\n')

  if (status !== member.status || summary !== member.summary || flags !== (member.flags ?? '')) {
    await payload.update({
      collection: 'readiness-members',
      id: memberId,
      overrideAccess: true,
      data: { status, summary, flags },
      context: { systemUpdate: true },
      req,
    })
  }
  return result
}

// After a "Not yet" decision, modules can be redone from the retake date until the person passes.
export function canRetake(member: Pick<ReadinessMember, 'status' | 'decidedAt' | 'retakeAfter'>) {
  if (member.status === 'passed' || !member.decidedAt) return false
  return !member.retakeAfter || new Date(member.retakeAfter) <= new Date()
}
