import { getPayloadClient } from '@/lib/payload'

import { currentMember } from './auth'
import type { Gender } from './bank'
import { isOpen, memberSubmissions, readinessSettings, rulesSettings, statesOf } from './server'

// Everything a readiness page needs to decide what to show.
export async function readinessContext() {
  const payload = await getPayloadClient()
  const settings = await readinessSettings(payload)
  const member = await currentMember()
  const termsVersion = settings.termsVersion || '1'
  const consents = Array.isArray(member?.consents) ? (member!.consents as { version?: string }[]) : []
  const started = Boolean(member?.gender && consents.at(-1)?.version === termsVersion)
  const docs = member && started ? await memberSubmissions(payload, member.id) : {}
  return {
    payload,
    settings,
    rules: rulesSettings(settings),
    open: isOpen(settings),
    member,
    gender: (member?.gender ?? null) as Gender | null,
    started,
    docs,
    states: statesOf(docs),
  }
}
