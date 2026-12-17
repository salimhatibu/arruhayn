import type { Metadata } from 'next'
import Link from 'next/link'

import { LocalTime } from '@/components/site/LocalTime'
import { ClassShelf } from '@/components/site/ClassShelf'
import { t, type Locale } from '@/i18n/dictionary'
import { coverImage } from '@/lib/cover'
import { speakerName } from '@/lib/format'
import { getPayloadClient } from '@/lib/payload'

type Props = { params: Promise<{ locale: Locale }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return { title: t(locale).live.title }
}

export default async function LivePage({ params }: Props) {
  const { locale } = await params
  const d = t(locale)
  const payload = await getPayloadClient()
  const now = new Date()
  const [live, upcoming, past, allClasses] = await Promise.all([
    payload.find({ collection: 'classes', locale, where: { status: { equals: 'live' } }, depth: 1, limit: 5 }),
    payload.find({
      collection: 'classes',
      locale,
      where: { and: [{ status: { equals: 'scheduled' } }, { startsAt: { greater_than: new Date(now.getTime() - 3 * 3600_000).toISOString() } }] },
      sort: 'startsAt',
      depth: 1,
      limit: 20,
    }),
    payload.find({ collection: 'classes', locale, where: { status: { equals: 'ended' } }, sort: '-startsAt', depth: 1, limit: 5 }),
    payload.find({ collection: 'classes', locale, where: { status: { not_equals: 'cancelled' } }, sort: '-startsAt', depth: 1, pagination: false }),
  ])
  const item = (c: (typeof upcoming.docs)[number]) => (
    <li key={c.id}>
      <Link className="title" href={`/${locale}/live/${c.id}`}>
        {c.title}
      </Link>
      <div className="meta">
        <span>
          <LocalTime value={c.startsAt} locale={locale} />
        </span>
        {speakerName(c) ? <span>{speakerName(c)}</span> : null}
        {c.durationMinutes ? (
          <span>
            {c.durationMinutes} {d.minutes}
          </span>
        ) : null}
      </div>
    </li>
  )
  return (
    <div className="wrap reading">
      <h1>{d.live.title}</h1>
      <p className="muted">{d.live.intro}</p>
      <div className="series-link-row"><Link className="series-link" href={`/${locale}/library/series`}><span className="series-link-icon" aria-hidden="true">▤</span><span>{d.library.series}<small>{d.library.seriesIntro}</small></span><span aria-hidden="true">↗</span></Link></div>
      {allClasses.docs.length ? <ClassShelf locale={locale} label={d.live.title}
        items={allClasses.docs.map((c) => ({
          id: `class-${c.id}`, title: c.title, subtitle: speakerName(c), description: c.description,
          cover: coverImage(c.cover), links: [{ href: `/${locale}/live/${c.id}`, label: d.library.classPage }],
        }))} /> : null}
      {live.docs.map((c) => (
        <Link key={c.id} href={`/${locale}/live/${c.id}`} className="card issue-card" style={{ borderColor: 'var(--magenta)', marginBlock: '1rem' }}>
          <span className="rec">{d.liveNow}</span>
          <h3>{c.title}</h3>
          <span className="btn small">{d.joinClass}</span>
        </Link>
      ))}
      <h2>{d.live.upcoming}</h2>
      {upcoming.docs.length ? <ul className="list">{upcoming.docs.map(item)}</ul> : <p className="empty-state">{d.live.none}</p>}
      <p>
        <Link href={`/${locale}/calendar`}>{d.calendar.title} →</Link>
      </p>
      {past.docs.length ? (
        <>
          <h2>{d.live.past}</h2>
          <ul className="list">{past.docs.map(item)}</ul>
          <p>
            <Link href={`/${locale}/library`}>{d.library.title} →</Link>
          </p>
        </>
      ) : null}
    </div>
  )
}
