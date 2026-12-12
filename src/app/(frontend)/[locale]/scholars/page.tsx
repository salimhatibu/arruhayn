import { sql } from '@payloadcms/db-d1-sqlite'
import type { Metadata } from 'next'
import Link from 'next/link'

import { t, type Locale } from '@/i18n/dictionary'
import { formatNumber, textDir } from '@/lib/format'
import { excerpt } from '@/lib/lexical'
import { getPayloadClient } from '@/lib/payload'

type Props = { params: Promise<{ locale: Locale }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  const d = t(locale)
  return { title: d.scholarsPage.title, description: d.scholarsPage.deck }
}

// Who the scholars are: everyone with published fatwas, the most answered first, with the start of
// their biography.
export default async function ScholarsPage({ params }: Props) {
  const { locale } = await params
  const d = t(locale)
  const payload = await getPayloadClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = payload.db.drizzle as any
  const [scholars, rows] = await Promise.all([
    payload.find({ collection: 'scholars', locale, limit: 1000, depth: 0, sort: 'name' }),
    db.all(sql`SELECT scholar_id AS id, count(*) AS n FROM fatwas WHERE status = 'published' AND scholar_id IS NOT NULL GROUP BY scholar_id`) as Promise<
      { id: number; n: number }[]
    >,
  ])
  const counts = new Map(rows.map((r) => [Number(r.id), Number(r.n)]))
  const list = scholars.docs
    .filter((s) => counts.get(s.id) || s.bio)
    .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || a.name.localeCompare(b.name))

  return (
    <div className="wrap">
      <header className="section-masthead">
        <p className="section-kicker">{d.nav.fatwas}</p>
        <h1>{d.scholarsPage.title}</h1>
        <p className="section-deck">{d.scholarsPage.deck}</p>
      </header>
      <ul className="scholar-list">
        {list.map((s) => (
          <li key={s.id} className="scholar-card">
            <h2 {...textDir(s.name, locale)}>
              <Link href={`/${locale}/scholars/${s.id}`}>
                {s.honorific ? `${s.honorific} ` : ''}
                {s.name}
              </Link>
            </h2>
            <p className="byline-mono">
              <span>{d.scholarsPage.fatwas(counts.get(s.id) ?? 0).replace(/\d+/, (n) => formatNumber(Number(n), locale))}</span>
              {s.qualifications ? <span>{s.qualifications}</span> : null}
            </p>
            <p className={s.bio ? undefined : 'muted'} {...(s.bio ? textDir(s.bio, locale) : {})}>
              {s.bio ? excerpt(s.bio.split(/\n{2,}/)[0], 320) : d.scholarsPage.noBio}
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
