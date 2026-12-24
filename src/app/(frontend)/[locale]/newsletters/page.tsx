import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { PageHead } from '@/components/site/PageHead'
import { Pager } from '@/components/site/Pager'
import { SubscribeForm } from '@/components/site/SubscribeForm'
import { t, type Locale } from '@/i18n/dictionary'
import { formatDate, formatNumber, textDir } from '@/lib/format'
import { getPayloadClient } from '@/lib/payload'
import { pageParam } from '@/lib/staff'
import { turnstileSiteKey } from '@/lib/turnstile'

type Props = { params: Promise<{ locale: Locale }>; searchParams: Promise<{ page?: string; status?: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return { title: t(locale).newsletter.title }
}

export default async function NewslettersPage({ params, searchParams }: Props) {
  const { locale } = await params
  const sp = await searchParams
  const d = t(locale)
  const page = pageParam(sp.page)
  const payload = await getPayloadClient()
  const issues = await payload.find({
    collection: 'newsletters',
    locale,
    where: { status: { equals: 'published' } },
    sort: '-issue',
    limit: 12,
    page,
    depth: 1,
  })
  if (issues.totalPages && page > issues.totalPages) redirect(`/${locale}/newsletters${issues.totalPages > 1 ? `?page=${issues.totalPages}` : ''}`)
  const notice =
    sp.status === 'confirmed' ? d.newsletter.confirmed : sp.status === 'unsubscribed' ? d.newsletter.unsubscribed : null

  // Group issues by month for the archive.
  const groups = new Map<string, typeof issues.docs>()
  for (const issue of issues.docs) {
    const date = issue.publishAt ?? issue.createdAt
    const key = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { month: 'long', year: 'numeric' }).format(new Date(date))
    groups.set(key, [...(groups.get(key) ?? []), issue])
  }

  return (
    <div className="wrap">
      <PageHead locale={locale} section="newsletters" title={d.newsletter.title} deck={d.newsletter.intro} />
      {notice ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}
      <div className="layout-side">
        <div>
          {issues.docs.length ? (
            [...groups.entries()].map(([month, docs]) => (
              <section key={month}>
                <h2 className="rule-head">{month}</h2>
                <div className="issue-list">
                  {docs.map((n) => (
                    <Link key={n.id} className="issue-row" href={`/${locale}/newsletters/${n.issue}`} data-story>
                      <span className="issue-no" aria-hidden="true" data-carry={`/newsletters/${n.issue}`}>
                        {formatNumber(n.issue, locale)}
                      </span>
                      <span className="issue-text">
                        <span className="label">
                          {d.issue} {formatNumber(n.issue, locale)} · {formatDate(n.publishAt, locale)}
                        </span>
                        <h3 {...textDir(n.title, locale)}>{n.title}</h3>
                        {n.summary ? <span className="issue-deck" {...textDir(n.summary, locale)}>{n.summary}</span> : null}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            ))
          ) : (
            <p className="empty-state">{d.newsletter.none}</p>
          )}
          <Pager
            locale={locale}
            page={issues.page ?? 1}
            totalPages={issues.totalPages}
            makeHref={(p) => `/${locale}/newsletters${p > 1 ? `?page=${p}` : ''}`}
          />
        </div>
        <aside>
          <div className="card side-card">
            <h2>{d.newsletter.subscribeTitle}</h2>
            <p className="muted small">{d.newsletter.subscribeBody}</p>
            <SubscribeForm locale={locale} siteKey={turnstileSiteKey()} />
          </div>
        </aside>
      </div>
    </div>
  )
}
