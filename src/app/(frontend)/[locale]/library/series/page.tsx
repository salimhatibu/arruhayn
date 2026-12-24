import type { Metadata } from 'next'
import Link from 'next/link'

import { PageHead } from '@/components/site/PageHead'
import { t, type Locale } from '@/i18n/dictionary'
import { calmTitle, textDir } from '@/lib/format'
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
  const series = await payload.find({ collection: 'class-series', locale, pagination: false, depth: 0, sort: ['-createdAt', '-id'] })
  return (
    <div className="wrap reading">
      <p><Link className="read-link" href={`/${locale}/library`}>{locale === 'ar' ? '→' : '←'} {L.title}</Link></p>
      <PageHead locale={locale} title={L.series} deck={L.seriesIntro} />
      {series.docs.length ? (
        <ul className="series-episodes">
          {series.docs.map((s) => (
            <li className="series-episode" key={s.id}>
              <Link className="series-episode-main" href={`/${locale}/library/series/${s.id}`}>
                <span className="series-episode-number" {...textDir(s.title, locale)}>{calmTitle(s.title)}</span>
                <span className="series-episode-action">{L.open} <span aria-hidden="true">→</span></span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="empty-state">{L.seriesNone}</p>}
    </div>
  )
}
