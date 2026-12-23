import Link from 'next/link'

import type { Fatwa, Scholar, User } from '@/payload-types'
import { t, type Locale } from '@/i18n/dictionary'
import { formatDate } from '@/lib/format'

// The closing note under every answer: who answered it and their qualifications, the school of
// law it follows, who checked and approved it and when, and whether it has been checked since.
// It only says an answer was checked when a named person has been recorded as checking it.
// People judge a fatwa site first on whether the answers are genuine and current, so this is
// shown on every answer rather than tucked away.
export function FatwaTrust({ fatwa, locale }: { fatwa: Fatwa; locale: Locale }) {
  const d = t(locale).trust
  const scholar = typeof fatwa.scholar === 'object' ? (fatwa.scholar as Scholar | null) : null
  const reviewer = typeof fatwa.reviewedBy === 'object' ? (fatwa.reviewedBy as User | null) : null
  const sources = (fatwa.sources?.length ?? 0) + (fatwa.originalUrl ? 1 : 0)
  const published = fatwa.publishedAt ? formatDate(fatwa.publishedAt, locale) : null
  // A re-check on the day of publishing says nothing new.
  const recheck =
    fatwa.lastReviewedAt && fatwa.publishedAt && formatDate(fatwa.lastReviewedAt, locale) !== published
      ? formatDate(fatwa.lastReviewedAt, locale)
      : null
  if (!scholar && !reviewer && !published) return null

  return (
    <aside className="fatwa-trust" aria-labelledby="trust-heading">
      <svg className="fatwa-trust-seal" viewBox="0 0 24 24" aria-hidden="true">
        {reviewer ? (
          <path d="M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z" />
        ) : (
          <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" />
        )}
      </svg>
      <div>
        <h2 id="trust-heading">{reviewer ? d.heading : d.about}</h2>
        <dl>
          {scholar ? (
            <div>
              <dt>{d.answeredBy}</dt>
              <dd>
                <Link href={`/${locale}/scholars/${scholar.id}`}>
                  {scholar.honorific ? `${scholar.honorific} ` : ''}
                  {scholar.name}
                </Link>
                {scholar.qualifications ? <span className="fatwa-trust-qual">{scholar.qualifications}</span> : null}
              </dd>
            </div>
          ) : null}
        </dl>
        {published ? (
          <p className="fatwa-trust-approved">
            {reviewer ? (reviewer.name ? d.approved(reviewer.name, published) : d.approvedNoName(published)) : d.publishedOn(published)}
          </p>
        ) : null}
        {recheck ? <p className="fatwa-trust-recheck">{d.lastReviewed(recheck)}</p> : null}
        {sources ? (
          <p className="fatwa-trust-sources">
            <a href="#sources">{d.sources(sources)}</a>
          </p>
        ) : null}
      </div>
    </aside>
  )
}
