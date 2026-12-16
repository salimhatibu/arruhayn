import type { Metadata } from 'next'
import Link from 'next/link'

import { t, type Locale } from '@/i18n/dictionary'
import { textDir } from '@/lib/format'
import { getPayloadClient } from '@/lib/payload'

type Props = { params: Promise<{ locale: Locale }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return { title: t(locale).library.series }
}

export default async function SeriesPage({ params }: Props) {
  const { locale } = await params
  const L = t(locale).library
  const payload = await getPayloadClient()
  const series = await payload.find({ collection: 'class-series', locale, pagination: false, depth: 0 })
  return (
    <div className="wrap reading">
      <p><Link href={`/${locale}/library`}>{L.title} →</Link></p>
      <h1>{L.series}</h1>
      <p className="muted">{L.seriesIntro}</p>
      {series.docs.length ? (
        <ul className="list">
          {series.docs.map((s) => (
            <li key={s.id}>
              <Link className="title" href={`/${locale}/library/series/${s.id}`} {...textDir(s.title, locale)}>{s.title}</Link>
              {s.description ? <p {...textDir(s.description, locale)}>{s.description}</p> : null}
            </li>
          ))}
        </ul>
      ) : <p className="empty-state">{L.seriesNone}</p>}
    </div>
  )
}
