import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { MatchView } from '@/components/matchmaking/MatchView'
import { Room } from '@/components/matchmaking/Room'
import { ReadinessShell } from '@/components/readiness/Shell'
import type { Locale } from '@/i18n/dictionary'
import { matchmakingContext } from '@/matchmaking/page-data'

type Props = { params: Promise<{ locale: Locale }> }

export const metadata: Metadata = { title: 'Your match', robots: { index: false } }

const STEP: Record<string, string> = {
  review: 'You both said Interested, alhamdulillah. The facilitator is reviewing the match, then it goes to her wali.',
  wali: 'The match is with her wali. When he agrees, this room opens for both families.',
  active: 'The wali has agreed. Use this room to arrange meetings with a wali or mahram present, and go through the questions below.',
  paused: 'The facilitator has paused this match while a concern is looked into. The room is read-only for now.',
}

export default async function MatchPage({ params }: Props) {
  const { locale } = await params
  const base = `/${locale}/guides/matchmaking`
  const ctx = await matchmakingContext()
  if (!ctx.open || !ctx.member || !ctx.profile) redirect(base)
  const match = ctx.match
  if (!match) {
    return (
      <ReadinessShell locale={locale}>
        <h1>Your match</h1>
        <p className="notice">You are not in a match at the moment.</p>
        <Link href={base}>Back to matchmaking</Link>
      </ReadinessShell>
    )
  }
  const role = ctx.gender === 'female' ? 'woman' : 'man'
  return (
    <ReadinessShell locale={locale}>
      <p className="label">Matchmaking · Your match</p>
      <h1>Your match</h1>
      <p className="notice">{STEP[match.status]}</p>
      {match.status === 'review' || match.status === 'wali' ? (
        <>
          <MatchView payload={ctx.payload} match={match} role={role} />
          <Room messages={[]} me={role} canSend={false} canEnd />
        </>
      ) : (
        <MatchView payload={ctx.payload} match={match} role={role} />
      )}
      <p style={{ marginTop: '2rem' }}>
        <Link href={base}>Back to matchmaking</Link>
      </p>
    </ReadinessShell>
  )
}
