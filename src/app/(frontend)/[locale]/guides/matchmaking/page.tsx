import type { Metadata } from 'next'
import Link from 'next/link'

import { ProfileButton, SuggestionAnswer } from '@/components/matchmaking/Actions'
import { ReadinessShell } from '@/components/readiness/Shell'
import type { Locale } from '@/i18n/dictionary'
import type { MatchProfile, ReadinessMember } from '@/payload-types'
import { MM_SECTIONS, sectionModule } from '@/matchmaking/bank'
import { cardRows } from '@/matchmaking/display'
import { band } from '@/matchmaking/engine'
import { matchmakingContext, suggestionsFor } from '@/matchmaking/page-data'
import { cleanPeople, peopleProblems } from '@/matchmaking/people'
import { checkAnswers, type Answers } from '@/readiness/rules'

type Props = { params: Promise<{ locale: Locale }> }

export const metadata: Metadata = { title: 'Matchmaking', robots: { index: true } }

const STATUS: Record<string, string> = {
  pending: 'Submitted. The facilitator is checking your ID, masjid, referrals and wali. This usually takes one to two weeks.',
  active: 'In the pool. New suggestions are chosen for you each week, and the facilitator approves every one.',
  'in-match': 'You are in a match. You are not suggested to anyone else while it lasts.',
  cooldown: 'A short pause after your last match. You return to the pool automatically.',
  paused: 'Paused. You receive no suggestions and nobody sees your card.',
  closed: 'Closed.',
  removed: 'Your profile was removed by the facilitator. Contact them if you think this is a mistake.',
}

const CHECK: Record<string, Record<string, string>> = {
  id: { none: 'Not uploaded', uploaded: 'Waiting to be checked', verified: 'Verified', rejected: 'Not accepted: please upload again' },
  masjid: { pending: 'Not checked yet', confirmed: 'Confirmed', 'not-known': 'Could not confirm', unreachable: 'Could not reach them' },
  guardian: { pending: 'Not checked yet', confirmed: 'Confirmed', declined: 'Declined', 'not-needed': 'Not needed' },
}

export default async function MatchmakingHome({ params }: Props) {
  const { locale } = await params
  const ctx = await matchmakingContext()
  const base = `/${locale}/guides/matchmaking`
  const readiness = `/${locale}/guides/readiness`

  const intro = (
    <>
      <p className="label">Guides · Matchmaking</p>
      <h1>Matchmaking</h1>
      <p className="lede">
        For people who passed the readiness programme. No photos and no browsing: the facilitator approves at most five suggestions for you
        at a time, chosen for fit in deen, character and life plans. Each of you answers privately. Only when both say yes, and her wali
        agrees, does a supervised match room open for both families.
      </p>
    </>
  )
  const shell = (body: React.ReactNode) => (
    <ReadinessShell locale={locale}>
      {intro}
      {body}
    </ReadinessShell>
  )

  if (!ctx.open) return shell(<p className="notice">Matchmaking is being prepared and is not open yet. Please check back soon, in shaa Allah.</p>)
  if (!ctx.member)
    return shell(
      <p className="notice">
        Sign in with your readiness account to continue. <Link href={readiness}>Go to the readiness programme</Link>
      </p>,
    )
  if (!ctx.passed)
    return shell(
      <p className="notice">
        Matchmaking is open to people who have passed the readiness programme. <Link href={readiness}>Continue your readiness programme</Link>
      </p>,
    )
  if (!ctx.profile || !ctx.consented)
    return shell(
      <>
        <p className="notice">Assalamu alaykum, {ctx.member.displayName}. Before anything is collected, please read and accept the matchmaking terms.</p>
        <p style={{ marginTop: '1rem' }}>
          <Link className="btn" href={`${base}/start`}>
            Read the terms and begin
          </Link>
        </p>
      </>,
    )

  const profile = ctx.profile
  const gender = ctx.gender ?? 'female'
  const answers = (profile.answers ?? {}) as Answers
  const v = profile.verification ?? {}

  if (profile.status === 'draft') {
    const people = cleanPeople({ guardian: profile.guardian, masjidContact: profile.masjidContact, referrals: profile.referrals }, gender)
    const steps = [
      ...MM_SECTIONS.map((s) => ({ id: s.id, title: s.title, todo: Object.keys(checkAnswers(sectionModule(s, gender), gender, answers)).length })),
      { id: 'people', title: gender === 'female' ? 'Your wali, masjid and three referrals' : 'Your representative, masjid and three referrals', todo: Object.keys(peopleProblems(people, gender)).length },
      { id: 'id', title: 'Your ID, with your face covered', todo: v.idStatus === 'uploaded' || v.idStatus === 'verified' ? 0 : 1 },
    ]
    const ready = steps.every((s) => s.todo === 0)
    return (
      <ReadinessShell locale={locale}>
        <p className="label">Guides · Matchmaking</p>
        <h1>Your matchmaking profile</h1>
        <p className="muted">Answers you gave in the readiness programme are already filled in. Check them, and answer the rest.</p>
        <ol className="rd-modules">
          {steps.map((s, i) => (
            <li key={s.id} className={`rd-module is-${s.todo ? 'open' : 'done'}`}>
              <span className="rd-module-badge" aria-hidden="true">
                {s.todo ? i + 1 : '✓'}
              </span>
              <div className="rd-module-body">
                <Link className="title" href={`${base}/profile/${s.id}`}>
                  {s.title}
                </Link>
              </div>
              <span className={`rd-pill rd-pill-${s.todo ? 'open' : 'done'}`}>{s.todo ? `${s.todo} to do` : 'Done'}</span>
            </li>
          ))}
        </ol>
        <div className="card rd-submit" style={{ marginTop: '1.5rem' }}>
          <p>When every part is done, submit your profile. The facilitator then checks your ID, masjid, referrals and wali before you enter the pool.</p>
          {ready ? <ProfileButton action="submit" label="Submit for verification" /> : <p className="help">Complete every part above to submit.</p>}
        </div>
        <Account base={base} profile={profile} />
      </ReadinessShell>
    )
  }

  const suggestions = profile.status === 'active' ? await suggestionsFor(ctx.payload, profile) : []
  const side = gender === 'female' ? 'woman' : 'man'
  const other = gender === 'female' ? 'man' : 'woman'
  const cards = await Promise.all(
    suggestions.map(async (s) => {
      const otherId = typeof s[other] === 'object' ? (s[other] as MatchProfile).id : (s[other] as number)
      const p = (await ctx.payload.findByID({ collection: 'match-profiles', id: otherId, depth: 0, overrideAccess: true })) as MatchProfile
      const m = (await ctx.payload.findByID({ collection: 'readiness-members', id: typeof p.member === 'object' ? p.member.id : p.member, depth: 0, overrideAccess: true })) as ReadinessMember
      const why = (side === 'woman' ? s.womanAlignments : s.manAlignments) as string[] | null
      return { s, rows: cardRows(p, m.dateOfBirth), why: why ?? [], mine: s[`${side}Decision`] }
    }),
  )

  return (
    <ReadinessShell locale={locale}>
      <p className="label">Guides · Matchmaking</p>
      <h1>Matchmaking</h1>
      <p className="muted">
        {ctx.member.displayName} · {STATUS[profile.status] ?? profile.status}
        {profile.status === 'cooldown' && profile.cooldownUntil ? ` Back on ${new Date(profile.cooldownUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.` : ''}
      </p>

      {ctx.match ? (
        <p className="notice">
          {ctx.match.status === 'review'
            ? 'You both said Interested. The facilitator is reviewing the match before it goes to her wali.'
            : ctx.match.status === 'wali'
              ? 'The match is with her wali for his decision.'
              : ctx.match.status === 'paused'
                ? 'The facilitator has paused the match while a concern is looked into.'
                : 'Your match room is open.'}{' '}
          <Link href={`${base}/match`}>Open the match</Link>
        </p>
      ) : null}

      {profile.status === 'pending' ? (
        <ul className="rd-points">
          <li>ID: {CHECK.id[v.idStatus ?? 'none']}</li>
          <li>Masjid: {CHECK.masjid[v.masjidOutcome ?? 'pending']}</li>
          <li>Referrals: {(profile.referrals ?? []).filter((r) => r.outcome === 'positive').length} of 3 spoken to</li>
          <li>
            {gender === 'female' ? 'Wali' : 'Representative'}: {CHECK.guardian[v.guardianOutcome ?? 'pending']}
          </li>
          {v.idStatus === 'rejected' ? (
            <li>
              <Link href={`${base}/profile/id`}>Upload your ID again</Link>
            </li>
          ) : null}
        </ul>
      ) : null}

      {profile.status === 'active' ? (
        <section style={{ marginTop: '1.5rem' }}>
          <h2 className="h-small">Your suggestions</h2>
          {cards.length === 0 ? <p className="muted">No suggestions right now. New ones are chosen each week. Patience is part of the process.</p> : null}
          {cards.map(({ s, rows, why, mine }, i) => (
            <article key={s.id} className="card mm-card">
              <p className="label">
                Suggestion {i + 1} · {band(s.score ?? 0)} compatibility
                {s.expiresAt ? ` · answer by ${new Date(s.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : ''}
              </p>
              <dl className="mm-rows">
                {rows.map(([k, val]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{val}</dd>
                  </div>
                ))}
              </dl>
              {why.length ? (
                <>
                  <p className="h-small" style={{ marginBottom: 4 }}>
                    Why you were suggested
                  </p>
                  <ul className="rd-points">
                    {why.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {mine === 'interested' ? (
                <p className="notice">You said Interested. You will hear if the other side says the same.</p>
              ) : (
                <>
                  <p className="help">Make istikharah and talk to {gender === 'female' ? 'your wali' : 'your family'} before answering. The other side never learns your answer.</p>
                  <SuggestionAnswer id={s.id as number} />
                </>
              )}
            </article>
          ))}
        </section>
      ) : null}

      <Account base={base} profile={profile} />
    </ReadinessShell>
  )
}

function Account({ base, profile }: { base: string; profile: MatchProfile }) {
  const editable = ['draft', 'pending', 'active', 'paused'].includes(profile.status)
  return (
    <section style={{ marginTop: '3rem' }}>
      <h2 className="h-small">Your profile</h2>
      {editable && profile.status !== 'draft' ? (
        <p className="muted small">
          Edit: <Link href={`${base}/profile/about`}>About you</Link> · <Link href={`${base}/profile/wanted`}>What you are looking for</Link> ·{' '}
          <Link href={`${base}/profile/details`}>Details</Link> · <Link href={`${base}/profile/people`}>Wali, masjid and referrals</Link>
        </p>
      ) : null}
      <div className="rd-actions">
        {profile.status === 'active' || profile.status === 'pending' ? (
          <ProfileButton action="pause" label="Pause my profile" kind="btn secondary" confirmText="Pause your profile? Your open suggestions are withdrawn." />
        ) : null}
        {profile.status === 'paused' ? <ProfileButton action="resume" label="Resume my profile" /> : null}
        {profile.status !== 'closed' && profile.status !== 'removed' && profile.status !== 'in-match' ? (
          <ProfileButton action="close" label="Close my profile" kind="btn ghost" confirmText="Close your matchmaking profile? You leave the pool for good." />
        ) : null}
        <a className="btn ghost" href="/svc/readiness/export" download>
          Download my data
        </a>
      </div>
      <p className="help">To delete everything, delete your account from the readiness page. That removes your matchmaking profile too.</p>
    </section>
  )
}
