import type { MatchProfile } from '@/payload-types'
import { getPayloadClient } from '@/lib/payload'
import { errorJson, json } from '@/lib/staff'
import { allProfileItems, consentsFor, MM_SECTIONS, MM_VERSION, sectionById, sectionModule } from '@/matchmaking/bank'
import { cleanPeople, peopleProblems } from '@/matchmaking/people'
import { currentMatchFor, isMmOpen, mmSettings, profileOf, setProfileStatus } from '@/matchmaking/server'
import { currentMember, sameOrigin } from '@/readiness/auth'
import type { Gender } from '@/readiness/bank'
import { answerText, checkAnswers, cleanAnswers, flagsFor, type Answers } from '@/readiness/rules'
import { memberSubmissions } from '@/readiness/server'

// Everything a member does with their matchmaking profile: consent, answering the sections, their
// wali or representative and referrals, submitting for verification, pausing, resuming, closing.

const EDITABLE = ['draft', 'pending', 'active', 'paused']

function answersText(gender: Gender, answers: Answers) {
  return allProfileItems(gender)
    .map((item) => `${item.id} · ${item.text}\n${answerText(item, answers[item.id]) || '(no answer)'}`)
    .join('\n\n')
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return errorJson('This request did not come from the site.', 403)
  const member = await currentMember()
  if (!member) return errorJson('Sign in first.', 401)
  const body = (await request.json().catch((): null => null)) as Record<string, unknown> | null
  const action = typeof body?.action === 'string' ? body.action : ''
  const payload = await getPayloadClient()
  const settings = await mmSettings(payload)
  if (!isMmOpen(settings)) return errorJson('Matchmaking is not open at the moment.', 403, 'mmClosed')
  if (member.status !== 'passed') return errorJson('Matchmaking is open to people who passed the readiness programme.', 403, 'notPassed')
  const gender = (member.gender ?? 'female') as Gender
  const termsVersion = settings.termsVersion || '1'
  let profile = await profileOf(payload, member.id)

  if (action === 'start') {
    const consents = (body?.consents ?? {}) as Record<string, unknown>
    if (consentsFor(gender).some((c) => consents[c.key] !== true)) return errorJson('Tick every box to continue.', 400)
    const record = { version: termsVersion, mmVersion: MM_VERSION, at: new Date().toISOString(), ...Object.fromEntries(consentsFor(gender).map((c) => [c.key, true])) }
    if (!profile) {
      // The member's readiness answers fill in the questions the two share.
      const prefill: Answers = {}
      const ids = new Set(allProfileItems(gender).map((i) => i.id))
      for (const doc of Object.values(await memberSubmissions(payload, member.id))) {
        for (const [id, a] of Object.entries((doc.answers ?? {}) as Answers)) if (ids.has(id)) prefill[id] = a
      }
      profile = (await payload.create({
        collection: 'match-profiles',
        overrideAccess: true,
        data: {
          title: `${member.displayName} · ${gender === 'female' ? 'F' : 'M'}`,
          member: member.id,
          gender,
          country: member.country,
          city: member.city,
          status: 'draft',
          answers: prefill,
          consents: [record],
          guardian: { route: gender === 'male' ? 'none' : undefined },
        },
      })) as MatchProfile
    } else {
      const previous = Array.isArray(profile.consents) ? profile.consents : []
      await setProfileStatus(payload, profile.id, { consents: [...previous, record] })
    }
    return json({ ok: true })
  }

  const consents = Array.isArray(profile?.consents) ? (profile!.consents as { version?: string }[]) : []
  if (!profile || consents.at(-1)?.version !== termsVersion) return errorJson('Read and accept the matchmaking terms first.', 403, 'needConsent')

  if (action === 'save') {
    if (!EDITABLE.includes(profile.status)) return errorJson('Your profile is locked while you are in a match.', 409)
    const section = sectionById(typeof body?.section === 'string' ? body.section : '')
    if (!section) return errorJson('Unknown section.', 400)
    const mod = sectionModule(section, gender)
    const cleaned = cleanAnswers(mod, gender, body?.answers)
    const answers = { ...((profile.answers ?? {}) as Answers), ...cleaned }
    await setProfileStatus(payload, profile.id, { answers })
    return json({ ok: true, problems: body?.check ? checkAnswers(mod, gender, answers) : {} })
  }

  if (action === 'people') {
    if (!EDITABLE.includes(profile.status)) return errorJson('Your profile is locked while you are in a match.', 409)
    const people = cleanPeople(body?.people, gender)
    // A changed contact needs checking again, so the old outcome is not kept for a new person.
    const old = profile.referrals ?? []
    const referrals = people.referrals.map((r, i) => {
      const same = old[i] && old[i].name === r.name && old[i].phone === r.phone && old[i].email === r.email
      return { ...r, outcome: same ? old[i].outcome : 'pending', note: same ? old[i].note : null }
    })
    const g = profile.guardian
    const guardianChanged =
      (g?.name ?? '') !== people.guardian.name || (g?.phone ?? '') !== people.guardian.phone || (g?.email ?? '') !== people.guardian.email || (g?.route ?? '') !== people.guardian.route
    const m = profile.masjidContact
    const masjidChanged = (m?.name ?? '') !== people.masjidContact.name || (m?.phone ?? '') !== people.masjidContact.phone
    const referralsChanged = referrals.length < old.length || referrals.some((r, i) => r.outcome === 'pending' && old[i] && old[i].outcome !== 'pending')
    // Someone new must be checked again. A verified profile leaves the pool until they are.
    const recheck = profile.status !== 'draft' && (guardianChanged || masjidChanged || referralsChanged)
    await setProfileStatus(payload, profile.id, {
      guardian: { ...people.guardian, route: people.guardian.route || null },
      masjidContact: people.masjidContact,
      referrals,
      verification: {
        ...profile.verification,
        ...(guardianChanged ? { guardianOutcome: gender === 'male' && people.guardian.route === 'none' ? 'not-needed' : 'pending' } : {}),
        ...(masjidChanged ? { masjidOutcome: 'pending' } : {}),
      },
      ...(recheck && (profile.status === 'active' || profile.status === 'paused') ? { status: 'pending' } : {}),
    })
    if (recheck && profile.status === 'active') {
      const { withdrawSuggestionsFor } = await import('@/matchmaking/server')
      await withdrawSuggestionsFor(payload, [profile.id])
    }
    return json({ ok: true, recheck, problems: peopleProblems(people, gender) })
  }

  if (action === 'submit') {
    if (profile.status !== 'draft') return errorJson('Your profile has already been submitted.', 409)
    const answers = (profile.answers ?? {}) as Answers
    const problems: Record<string, Record<string, string>> = {}
    for (const s of MM_SECTIONS) {
      const p = checkAnswers(sectionModule(s, gender), gender, answers)
      if (Object.keys(p).length) problems[s.id] = p
    }
    const people = cleanPeople(
      { guardian: profile.guardian, masjidContact: profile.masjidContact, referrals: profile.referrals },
      gender,
    )
    const pp = peopleProblems(people, gender)
    if (Object.keys(pp).length) problems.people = pp
    const idStatus = profile.verification?.idStatus
    if (idStatus !== 'uploaded' && idStatus !== 'verified') problems.id = { id: 'Upload your ID with your face covered.' }
    if (Object.keys(problems).length) return json({ ok: false, problems }, 400)
    const flags = MM_SECTIONS.flatMap((s) => flagsFor(sectionModule(s, gender), gender, answers))
    const wives = typeof answers['M1.09']?.v === 'number' ? (answers['M1.09'].v as number) : 0
    if (gender === 'male' && wives > 0) flags.push(`Currently married (${wives}). Confirm with his masjid and the current wife's family where possible.`)
    await setProfileStatus(payload, profile.id, {
      status: 'pending',
      submittedAt: new Date().toISOString(),
      answersText: answersText(gender, answers),
      flags: flags.join('\n'),
    })
    return json({ ok: true })
  }

  if (action === 'pause') {
    if (profile.status !== 'active' && profile.status !== 'pending') return errorJson('Only a profile in the pool can be paused.', 409)
    await payload.update({ collection: 'match-profiles', id: profile.id, data: { status: 'paused' }, overrideAccess: true, context: { systemUpdate: true } })
    const { withdrawSuggestionsFor } = await import('@/matchmaking/server')
    await withdrawSuggestionsFor(payload, [profile.id])
    return json({ ok: true })
  }

  if (action === 'resume') {
    if (profile.status !== 'paused') return errorJson('Your profile is not paused.', 409)
    const { verificationProblems } = await import('@/collections/MatchProfiles')
    const ready = verificationProblems(profile as unknown as Record<string, unknown>).length === 0 && profile.poolSince
    await setProfileStatus(payload, profile.id, { status: ready ? 'active' : 'pending' })
    return json({ ok: true })
  }

  if (action === 'close') {
    if (await currentMatchFor(payload, profile.id)) return errorJson('End your current match first, from the match room.', 409)
    await payload.update({ collection: 'match-profiles', id: profile.id, data: { status: 'closed' }, overrideAccess: true, context: { systemUpdate: true } })
    const { withdrawSuggestionsFor } = await import('@/matchmaking/server')
    await withdrawSuggestionsFor(payload, [profile.id])
    return json({ ok: true })
  }

  return errorJson('Unknown action.', 400)
}
