import type { ServerProps, Where } from 'payload'

import { hasRole } from '@/access/roles'

import { formatHijri, toHijri, utcDay } from '@/lib/hijri'

// The top of the admin dashboard, set like a type specimen: a greeting, the date in both
// calendars, and the numbers that matter today.
export async function DashboardIntro({ payload, user }: ServerProps) {
  const published = { status: { equals: 'published' } } as const
  const count = (collection: Parameters<typeof payload.count>[0]['collection'], where: Where) =>
    payload.count({ collection, where, overrideAccess: true }).then((r) => r.totalDocs)
  const upcoming: Where = { and: [{ status: { equals: 'scheduled' } }, { startsAt: { greater_than: new Date().toISOString() } }] }
  const programmes = hasRole(user, 'facilitator', 'cofacilitator', 'admin')
  const [fatwas, questions, issues, recordings, classes, toReview, toVerify, toApprove] = await Promise.all([
    count('fatwas', published),
    count('questions', { status: { equals: 'new' } }),
    count('newsletters', published),
    count('recordings', published),
    count('classes', upcoming),
    programmes ? count('readiness-members', { status: { in: ['awaiting-review', 'awaiting-decision'] } }) : 0,
    programmes ? count('match-profiles', { status: { equals: 'pending' } }) : 0,
    programmes ? count('match-suggestions', { status: { equals: 'proposed' } }) : 0,
  ])
  const name = ((user as { name?: string } | undefined)?.name ?? '').split(' ')[0]
  const today = utcDay(new Date())
  const list = (slug: string, query = '') => `/admin/collections/${slug}${query}`
  // The first row is work waiting on someone; the second is what the site holds.
  const waiting: Stat[] = [
    { n: questions, label: 'Questions waiting', href: list('questions', '?where[status][equals]=new') },
    ...(programmes
      ? [
          { n: toReview, label: 'Readiness to review', href: list('readiness-members', '?where[status][in]=awaiting-review,awaiting-decision') },
          { n: toVerify, label: 'Profiles to verify', href: list('match-profiles', '?where[status][equals]=pending') },
          { n: toApprove, label: 'Suggestions to approve', href: list('match-suggestions', '?where[status][equals]=proposed') },
        ]
      : []),
  ]
  const totals: Stat[] = [
    { n: fatwas, label: 'Fatwas published', href: list('fatwas') },
    { n: issues, label: 'Newsletter issues', href: list('newsletters') },
    { n: recordings, label: 'Recordings', href: list('recordings') },
    { n: classes, label: 'Classes ahead', href: list('classes') },
  ]
  const pending = waiting.reduce((sum, s) => sum + s.n, 0)
  return (
    <section className="desk-intro">
      <p className="desk-kicker">
        <span className="desk-rule" aria-hidden="true" />
        Arruhayn staff desk · {formatHijri(toHijri(today, []), 'en')}
      </p>
      <h1 className="desk-title">
        Assalāmu ʿalaykum{name ? ',' : ''}
        <br />
        <em>{name || 'welcome back'}.</em>
      </h1>
      <p className="desk-lede">
        {pending
          ? `${pending} thing${pending === 1 ? ' is' : 's are'} waiting for the team. Start with the cards marked below.`
          : 'Nothing is waiting for the team right now. Everything that goes on the site starts here.'}
      </p>
      <div className="desk-board">
        <p className="desk-board__label">Waiting</p>
        <ul className="desk-cards">
          {waiting.map((s) => (
            <StatCard key={s.label} stat={s} attention />
          ))}
        </ul>
        <p className="desk-board__label">On the site</p>
        <ul className="desk-cards desk-cards--quiet">
          {totals.map((s) => (
            <StatCard key={s.label} stat={s} />
          ))}
        </ul>
      </div>
    </section>
  )
}

type Stat = { n: number; label: string; href: string }

function StatCard({ stat, attention }: { stat: Stat; attention?: boolean }) {
  const hot = attention && stat.n > 0
  return (
    <li>
      <a className={`desk-card${hot ? ' is-hot' : ''}`} href={stat.href}>
        <span className="desk-card__n">{stat.n}</span>
        <span className="desk-card__label">{stat.label}</span>
        {attention ? <span className="desk-card__state">{stat.n ? 'Open the list' : 'All clear'}</span> : null}
      </a>
    </li>
  )
}
