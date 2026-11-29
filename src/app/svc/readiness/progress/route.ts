import type { ReadinessSubmission } from '@/payload-types'
import { getPayloadClient } from '@/lib/payload'
import { errorJson, json } from '@/lib/staff'
import { currentMember, sameOrigin } from '@/readiness/auth'
import { BANK_VERSION, itemsFor, moduleById, type Gender } from '@/readiness/bank'
import { CONSENT_KEYS, REQUIRED_CONSENTS } from '@/readiness/consent'
import {
  answerText,
  checkAnswers,
  cleanAnswers,
  flagsFor,
  isUnlocked,
  knowledgeResult,
  reviewedItems,
} from '@/readiness/rules'
import { answersAsText, canRetake, isOpen, memberSubmissions, readinessSettings, rulesSettings, statesOf, toState } from '@/readiness/server'

// Everything a member does inside the programme: consent and starting, saving and submitting a
// module, reading its corrections, and a second attempt at a knowledge question.

function ageOn(dob: Date, today: Date) {
  let age = today.getUTCFullYear() - dob.getUTCFullYear()
  const m = today.getUTCMonth() - dob.getUTCMonth()
  if (m < 0 || (m === 0 && today.getUTCDate() < dob.getUTCDate())) age -= 1
  return age
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export async function POST(request: Request) {
  if (!sameOrigin(request)) return errorJson('This request did not come from the site.', 403)
  const member = await currentMember()
  if (!member) return errorJson('Sign in first.', 401)
  const body = (await request.json().catch((): null => null)) as Record<string, unknown> | null
  const action = typeof body?.action === 'string' ? body.action : ''
  const payload = await getPayloadClient()
  const settings = await readinessSettings(payload)
  if (!isOpen(settings)) return errorJson('The readiness programme is not open at the moment.', 403)
  const termsVersion = settings.termsVersion || '1'

  if (action === 'start') {
    const consents = (body?.consents ?? {}) as Record<string, unknown>
    const missing = REQUIRED_CONSENTS.filter((k) => consents[k] !== true)
    if (missing.length) return errorJson('Tick every required box to continue.', 400)
    const gender = body?.gender === 'female' || body?.gender === 'male' ? (body.gender as Gender) : null
    if (member.gender && gender && member.gender !== gender) {
      return errorJson('Your gender is already set. Contact the facilitator if it was a mistake.', 400)
    }
    if (!member.gender && !gender) return errorJson('Choose male or female.', 400)
    const dobText = text(body?.dateOfBirth, 10)
    const dob = /^\d{4}-\d{2}-\d{2}$/.test(dobText) ? new Date(`${dobText}T00:00:00Z`) : null
    if (!dob || Number.isNaN(dob.getTime())) return errorJson('Enter your date of birth.', 400)
    if (dob > new Date() || ageOn(dob, new Date()) > 100) return errorJson('Enter your real date of birth.', 400)
    if (ageOn(dob, new Date()) < 18) {
      return errorJson('The readiness programme is for people aged 18 and over.', 403)
    }
    const fullName = text(body?.fullName, 160)
    const country = text(body?.country, 80)
    const city = text(body?.city, 80)
    if (!fullName || !country || !city) return errorJson('Fill in your full name, country and city.', 400)
    const record = {
      version: termsVersion,
      bankVersion: BANK_VERSION,
      at: new Date().toISOString(),
      ...Object.fromEntries(CONSENT_KEYS.map((k) => [k, consents[k] === true])),
    }
    const previous = Array.isArray(member.consents) ? member.consents : []
    await payload.update({
      collection: 'readiness-members',
      id: member.id,
      overrideAccess: true,
      context: { systemUpdate: true },
      data: {
        gender: (member.gender as Gender | null) ?? gender,
        // Name and date of birth are fixed once given: matchmaking checks them against an ID.
        dateOfBirth: member.dateOfBirth ?? dob.toISOString(),
        fullName: member.fullName || fullName,
        country,
        city,
        consents: [...previous, record],
        bankVersion: BANK_VERSION,
      },
    })
    return json({ ok: true })
  }

  // Everything below needs consent to the current terms and a gender.
  const consents = Array.isArray(member.consents) ? (member.consents as { version?: string }[]) : []
  if (!member.gender || consents.at(-1)?.version !== termsVersion) {
    return errorJson('Please read and accept the current terms first.', 409)
  }
  const gender = member.gender as Gender
  const moduleId = typeof body?.module === 'string' ? body.module : ''
  const mod = moduleById(moduleId)
  if (!mod) return errorJson('Unknown module.', 404)
  const moduleKey = mod.id as ReadinessSubmission['module']

  const docs = await memberSubmissions(payload, member.id)
  const states = statesOf(docs)
  const existing = docs[moduleId] as ReadinessSubmission | undefined

  if (action === 'save' || action === 'submit') {
    if (!isUnlocked(moduleId, states)) return errorJson('Finish the module before this one first.', 409)
    let current = existing
    if (current && current.status !== 'draft') {
      // A submitted module can only be redone after a "Not yet" decision, from the retake date.
      if (!canRetake(member)) return errorJson('This module has already been submitted.', 409)
      current = (await payload.update({
        collection: 'readiness-submissions',
        id: current.id,
        overrideAccess: true,
        context: { skipRefresh: true },
        data: {
          status: 'draft',
          attempt: (current.attempt ?? 1) + 1,
          history: [
            ...(Array.isArray(current.history) ? current.history : []),
            { attempt: current.attempt ?? 1, submittedAt: current.submittedAt, answers: current.answers, reviews: current.reviews, reanswers: current.reanswers },
          ],
          reviews: [],
          reanswers: {},
          feedback: null,
          acknowledgedAt: null,
          submittedAt: null,
          reviewedAt: null,
          reviewedBy: null,
          flags: null,
        },
      })) as ReadinessSubmission
      if (member.status === 'not-yet') {
        await payload.update({
          collection: 'readiness-members',
          id: member.id,
          overrideAccess: true,
          context: { systemUpdate: true },
          data: { status: 'in-progress' },
        })
      }
    }
    const answers = cleanAnswers(mod, gender, body?.answers)
    const title = `${member.displayName} · ${mod.id} ${mod.title}`
    if (action === 'save') {
      if (current) {
        await payload.update({ collection: 'readiness-submissions', id: current.id, overrideAccess: true, context: { skipRefresh: true }, data: { answers } })
      } else {
        await payload.create({
          collection: 'readiness-submissions',
          overrideAccess: true,
          context: { skipRefresh: true },
          data: { member: member.id, module: moduleKey, gender, title, status: 'draft', attempt: 1, answers },
        })
      }
      return json({ ok: true, saved: true })
    }

    const problems = checkAnswers(mod, gender, answers)
    if (Object.keys(problems).length) {
      // Keep what they wrote, then show what is missing.
      if (current) {
        await payload.update({ collection: 'readiness-submissions', id: current.id, overrideAccess: true, context: { skipRefresh: true }, data: { answers } })
      } else {
        await payload.create({
          collection: 'readiness-submissions',
          overrideAccess: true,
          context: { skipRefresh: true },
          data: { member: member.id, module: moduleKey, gender, title, status: 'draft', attempt: 1, answers },
        })
      }
      return json({ ok: false, problems }, 422)
    }
    if (body?.honest !== true) return json({ ok: false, problems: { _honest: 'Confirm that these answers are your own and honest.' } }, 422)

    const reviews = reviewedItems(mod, gender).map((item) => ({
      itemId: item.id,
      question: item.text,
      answer: answerText(item, answers[item.id]),
      score: null as NonNullable<ReadinessSubmission['reviews']>[number]['score'],
    }))
    const flags = flagsFor(mod, gender, answers)
    const data = {
      member: member.id,
      module: moduleKey,
      gender,
      title,
      answers,
      answersText: answersAsText(mod.id, gender, answers),
      reviews,
      flags: flags.length ? flags.join('\n') : null,
      status: (reviews.length ? 'submitted' : 'reviewed') as 'submitted' | 'reviewed',
      submittedAt: new Date().toISOString(),
      reanswers: {},
    }
    if (current) {
      await payload.update({ collection: 'readiness-submissions', id: current.id, overrideAccess: true, data })
    } else {
      await payload.create({ collection: 'readiness-submissions', overrideAccess: true, data: { ...data, attempt: 1 } })
    }
    return json({ ok: true, submitted: true })
  }

  if (action === 'acknowledge') {
    if (!existing || existing.status === 'draft') return errorJson('Submit the module first.', 409)
    if (!existing.acknowledgedAt) {
      await payload.update({
        collection: 'readiness-submissions',
        id: existing.id,
        overrideAccess: true,
        data: { acknowledgedAt: new Date().toISOString() },
      })
    }
    return json({ ok: true })
  }

  if (action === 'reanswer') {
    if (!existing || existing.status === 'draft') return errorJson('Submit the module first.', 409)
    const itemId = typeof body?.item === 'string' ? body.item : ''
    const item = itemsFor(mod, gender).find((i) => i.id === itemId && i.format === 'knowledge')
    const value = typeof body?.value === 'string' ? body.value : ''
    if (!item || !item.options?.some((o) => o.value === value)) return errorJson('Choose one of the options.', 400)
    const state = toState(existing)
    if (!knowledgeResult(item, state, rulesSettings(settings).views).canRetry) {
      return errorJson('You have already re-answered this question.', 409)
    }
    const reanswers = { ...(state.reanswers ?? {}), [item.id]: value }
    await payload.update({ collection: 'readiness-submissions', id: existing.id, overrideAccess: true, data: { reanswers } })
    const result = knowledgeResult(item, { ...state, reanswers }, rulesSettings(settings).views)
    return json({ ok: true, corrected: result.corrected })
  }

  return errorJson('Unknown action.', 400)
}
