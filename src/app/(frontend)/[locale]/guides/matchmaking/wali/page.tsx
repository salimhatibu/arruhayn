import type { Metadata } from 'next'

import { WaliDecision } from '@/components/matchmaking/Actions'
import { MatchView } from '@/components/matchmaking/MatchView'
import { ReadinessShell } from '@/components/readiness/Shell'
import type { Locale } from '@/i18n/dictionary'
import { getPayloadClient } from '@/lib/payload'
import type { MatchSuggestion } from '@/payload-types'
import { matchByToken } from '@/matchmaking/server'

type Props = { params: Promise<{ locale: Locale }>; searchParams: Promise<{ t?: string }> }

// No referrer, so the private link never leaks to another site through a link on this page.
export const metadata: Metadata = { title: 'Matchmaking: for the wali', robots: { index: false, follow: false }, referrer: 'no-referrer' }
export const dynamic = 'force-dynamic'

// The page for the woman's wali and the man's representative, reached by a private link.
export default async function WaliPage({ params, searchParams }: Props) {
  const { locale } = await params
  const { t } = await searchParams
  const payload = await getPayloadClient()
  const found = await matchByToken(payload, t ?? '')
  if (!found) {
    return (
      <ReadinessShell locale={locale}>
        <h1>Matchmaking</h1>
        <p className="notice">This link is not valid or has expired. Please ask the facilitator for a new one.</p>
      </ReadinessShell>
    )
  }
  const { match, role } = found
  const ended = match.status === 'ended' || match.status === 'nikah'
  let why: string[] = []
  if (role === 'wali' && match.suggestion) {
    const sid = typeof match.suggestion === 'object' ? match.suggestion.id : match.suggestion
    const s = (await payload.findByID({ collection: 'match-suggestions', id: sid, depth: 0, overrideAccess: true }).catch((): null => null)) as MatchSuggestion | null
    why = (s?.womanAlignments as string[] | null) ?? []
  }

  return (
    <ReadinessShell locale={locale}>
      <p className="label">Matchmaking · {role === 'wali' ? 'For the wali' : 'For the representative'}</p>
      <h1>{role === 'wali' && match.status === 'wali' ? 'A proposal for your decision' : 'The match room'}</h1>
      {ended ? (
        <p className="notice">{match.status === 'nikah' ? 'This match ended in nikah. Barakallahu lahuma.' : 'This match has ended.'}</p>
      ) : match.status === 'wali' && role === 'wali' ? (
        <>
          <p>
            Assalamu alaykum. Both of them have said they are interested, and the facilitator has reviewed the match. Here is what the platform
            knows about him. Please make your own enquiries too, make istikharah, and speak with her before you decide.
          </p>
          {why.length ? (
            <ul className="rd-points">
              {why.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          ) : null}
        </>
      ) : match.status === 'paused' ? (
        <p className="notice">The facilitator has paused this match while a concern is looked into.</p>
      ) : null}
      {!ended ? <MatchView payload={payload} match={match} role={role} token={t} /> : null}
      {match.status === 'wali' && role === 'wali' ? (
        <section className="card" style={{ marginTop: '1.5rem' }}>
          <h2 className="h-small">Your decision</h2>
          <p className="help">If you agree, a supervised room opens for both families. If you decline, the match ends and they are not suggested to each other again.</p>
          <WaliDecision token={t ?? ''} />
        </section>
      ) : null}
      <p className="help" style={{ marginTop: '2rem' }}>
        Keep this link private: anyone with it can act for you. The platform never shares addresses, and there are no photos.
      </p>
    </ReadinessShell>
  )
}
