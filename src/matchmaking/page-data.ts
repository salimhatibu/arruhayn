import { getPayloadClient } from '@/lib/payload'
import type { Match, MatchProfile, MatchSuggestion } from '@/payload-types'
import { currentMember } from '@/readiness/auth'
import type { Gender } from '@/readiness/bank'

import { currentMatchFor, isMmOpen, mmSettings, profileOf } from './server'

// Everything a matchmaking page needs to decide what to show.
export async function matchmakingContext() {
  const payload = await getPayloadClient()
  const settings = await mmSettings(payload)
  const member = await currentMember()
  const profile = member ? await profileOf(payload, member.id) : null
  const termsVersion = settings.termsVersion || '1'
  const consents = Array.isArray(profile?.consents) ? (profile!.consents as { version?: string }[]) : []
  const consented = Boolean(profile && consents.at(-1)?.version === termsVersion)
  const match: Match | null = profile ? await currentMatchFor(payload, profile.id) : null
  return {
    payload,
    settings,
    open: isMmOpen(settings),
    member,
    gender: (member?.gender ?? null) as Gender | null,
    passed: member?.status === 'passed',
    profile: profile as MatchProfile | null,
    consented,
    match,
  }
}

// Released suggestions waiting for this member's answer, and ones they answered that are still open.
export async function suggestionsFor(payload: Awaited<ReturnType<typeof getPayloadClient>>, profile: MatchProfile) {
  const side = profile.gender === 'female' ? 'woman' : 'man'
  const res = await payload.find({
    collection: 'match-suggestions',
    where: { and: [{ [side]: { equals: profile.id } }, { status: { equals: 'released' } }] },
    sort: '-score',
    limit: 5,
    depth: 0,
    overrideAccess: true,
  })
  return res.docs as MatchSuggestion[]
}
