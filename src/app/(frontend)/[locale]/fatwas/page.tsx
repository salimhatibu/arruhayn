import type { Metadata } from 'next'
import Form from 'next/form'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { Where } from 'payload'

import { FatwaList } from '@/components/site/FatwaList'
import { FilterPanel } from '@/components/site/FilterPanel'
import { Icon } from '@/components/site/Icon'
import { PageHead } from '@/components/site/PageHead'
import { Pager } from '@/components/site/Pager'
import { TopicTree } from '@/components/site/TopicTree'
import type { Fatwa } from '@/payload-types'
import { t, type Locale } from '@/i18n/dictionary'
import { formatNumber, textDir } from '@/lib/format'
import { getPayloadClient } from '@/lib/payload'
import { search } from '@/lib/search-index'
import { pageParam } from '@/lib/staff'
import { fatwaPageInTopic, getTopicTree, trail } from '@/lib/topics'

type Props = {
  params: Promise<{ locale: Locale }>
  searchParams: Promise<{ topic?: string; scholar?: string; page?: string; q?: string }>
}

const FATWAS_PER_PAGE = 51

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale } = await params
  const { q } = await searchParams
  const d = t(locale)
  return { title: q ? d.paper.resultsFor(q) : d.nav.fatwas, robots: q ? { index: false } : undefined }
}

export default async function FatwasPage({ params, searchParams }: Props) {
  const { locale } = await params
  const sp = await searchParams
  const d = t(locale)
  const page = pageParam(sp.page)
  // A repeated ?q= arrives as an array; only plain text is searched.
  const query = (typeof sp.q === 'string' ? sp.q : '').trim().slice(0, 200)
  const payload = await getPayloadClient()
  const published = { status: { equals: 'published' } } as const
  const [tree, scholars] = await Promise.all([
    getTopicTree(locale),
    payload.find({ collection: 'scholars', locale, limit: 200, depth: 0, sort: 'name' }),
  ])

  const topic = typeof sp.topic === 'string' ? tree.bySlug.get(sp.topic) : undefined
  const sections = topic?.children.filter((c) => c.count > 0) ?? []
  const scholar = scholars.docs.find((s) => String(s.id) === sp.scholar)

  // A search shows matching fatwas in order of relevance, and matching newsletter issues below.
  let fatwas: Fatwa[] = []
  let issues: { id: number; issue: number; title: string }[] = []
  let pager: { page: number; totalPages: number } | null = null
  if (query) {
    const digits = query.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) - (digit <= '٩' ? 0x660 : 0x6f0)))
    const numberText = digits.match(/^#?\s*(\d+)$/)?.[1]
    const number = numberText ? Number(numberText) : NaN
    const [hits, numbered] = await Promise.all([
      search(payload, query, locale, { limit: 40 }),
      Number.isSafeInteger(number) && number > 0
        ? payload.find({ collection: 'fatwas', locale, where: { and: [{ number: { equals: number } }, published] }, limit: 1, depth: 1 })
        : null,
    ])
    const fatwaIds = hits.filter((h) => h.type === 'fatwa').map((h) => h.id)
    const issueIds = hits.filter((h) => h.type === 'newsletter').map((h) => h.id)
    const [found, foundIssues] = await Promise.all([
      fatwaIds.length
        ? payload.find({ collection: 'fatwas', locale, where: { and: [{ id: { in: fatwaIds } }, published] }, limit: 40, depth: 1 })
        : null,
      issueIds.length
        ? payload.find({ collection: 'newsletters', locale, where: { and: [{ id: { in: issueIds } }, published] }, limit: 20, depth: 0 })
        : null,
    ])
    const byId = new Map(found?.docs.map((f) => [f.id, f]))
    const exact = numbered?.docs[0]
    fatwas = [
      ...(exact ? [exact] : []),
      ...fatwaIds.map((id) => byId.get(id)).filter((f): f is Fatwa => Boolean(f) && f?.id !== exact?.id),
    ]
    issues = foundIssues?.docs ?? []
  } else {
    let result: { docs: Fatwa[]; page?: number; totalPages: number }
    if (topic) {
      // A category shows the fatwas in it and in everything inside it.
      const found = await fatwaPageInTopic(topic.id, page, FATWAS_PER_PAGE, scholar?.id)
      const docs = found.ids.length
        ? (await payload.find({ collection: 'fatwas', locale, where: { id: { in: found.ids } }, limit: found.ids.length, depth: 1 })).docs
        : []
      const byId = new Map(docs.map((f) => [f.id, f]))
      result = { docs: found.ids.map((id) => byId.get(id)).filter((f): f is Fatwa => Boolean(f)), page, totalPages: found.totalPages }
    } else {
      const where: Where = { ...published }
      if (scholar) where.scholar = { equals: scholar.id }
      result = await payload.find({ collection: 'fatwas', locale, where, sort: '-number', limit: FATWAS_PER_PAGE, page, depth: 1 })
    }
    // A page past the end (an old link, a typed URL) goes to the last page rather than claiming
    // there are no fatwas.
    if (result.totalPages && page > result.totalPages) {
      const q = new URLSearchParams()
      for (const key of ['topic', 'scholar'] as const) if (sp[key]) q.set(key, sp[key])
      if (result.totalPages > 1) q.set('page', String(result.totalPages))
      redirect(`/${locale}/fatwas${q.size ? `?${q}` : ''}`)
    }
    fatwas = result.docs
    pager = { page: result.page ?? 1, totalPages: result.totalPages }
  }

  const href = (p: number) => {
    const q = new URLSearchParams()
    if (sp.topic) q.set('topic', sp.topic)
    if (sp.scholar) q.set('scholar', sp.scholar)
    if (p > 1) q.set('page', String(p))
    const s = q.toString()
    return `/${locale}/fatwas${s ? `?${s}` : ''}`
  }

  return (
    <div className="wrap">
      <PageHead
        locale={locale}
        section={query || topic || scholar ? undefined : 'fatwas'}
        kicker={
          <>
            {d.paper.archive} · <span lang={locale === 'ar' ? 'en' : 'ar'}>{locale === 'ar' ? 'The archive' : 'الأرشيف'}</span>
          </>
        }
        lead={
          topic && !query && topic.parentNode ? (
            <nav className="topic-trail" aria-label={d.topics}>
              {trail(topic)
                .slice(0, -1)
                .map((n) => (
                  <Link key={n.id} href={`/${locale}/fatwas?topic=${n.slug}`}>
                    {n.name}
                  </Link>
                ))}
            </nav>
          ) : null
        }
        title={query ? d.paper.resultsFor(query) : topic ? topic.name : scholar ? `${d.fatwasBy} ${scholar.name}` : d.nav.fatwas}
        deck={query ? undefined : topic?.description}
      >
        <Form key={query} className="archive-search" action={`/${locale}/fatwas`} role="search">
          <Icon name="search" size={18} />
          <label htmlFor="archive-q" className="sr-only">
            {d.nav.search}
          </label>
          <input id="archive-q" type="search" name="q" maxLength={200} defaultValue={query} placeholder={d.hero.searchPlaceholder} />
          <button className="read-link" type="submit">
            {d.hero.searchButton}
          </button>
        </Form>
        <p className="byline-mono">
          {query ? (
            <>
              <span>{d.search.results(fatwas.length + issues.length)}</span>
              <Link href={`/${locale}/fatwas`}>{d.paper.clearSearch}</Link>
            </>
          ) : (
            <span>
              {formatNumber(topic ? topic.count : tree.total, locale)} {d.paper.published}
            </span>
          )}
          <span>{d.search.hint}</span>
        </p>
      </PageHead>

      <div className="layout-side">
        <div>
          {sections.length && !query ? (
            <nav className="topic-sections" aria-label={d.topics}>
              {sections.map((c) => (
                <Link key={c.id} className="chip-paper" href={`/${locale}/fatwas?topic=${c.slug}`}>
                  {c.name} <span className="count">{formatNumber(c.count, locale)}</span>
                </Link>
              ))}
            </nav>
          ) : null}
          {query && !fatwas.length && !issues.length ? (
            <p className="empty-state">
              {d.search.none} <Link href={`/${locale}/ask`}>{d.ask.title}</Link>
            </p>
          ) : (
            <FatwaList fatwas={fatwas} locale={locale} level="h2" />
          )}
          {issues.length ? (
            <section className="paper-section">
              <h2 className="rule-head">{d.paper.inNewsletters}</h2>
              <ul className="story-list">
                {issues.map((n) => (
                  <li key={n.id} className="story" data-story>
                    <div className="dateline">
                      <span className="boxed" data-carry={`/newsletters/${n.issue}`}>
                        {d.issue} {formatNumber(n.issue, locale)}
                      </span>
                    </div>
                    <h3 className="story-title" {...textDir(n.title, locale)}>
                      <Link href={`/${locale}/newsletters/${n.issue}`}>{n.title}</Link>
                    </h3>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {pager ? <Pager locale={locale} page={pager.page} totalPages={pager.totalPages} makeHref={href} /> : null}
        </div>
        <FilterPanel key={`${topic?.id}-${scholar?.id}-${query}`} label={d.browseFilters} current={topic?.name ?? scholar?.name} title={d.browseFilters}>
          <h2 className="rule-head">{d.topics}</h2>
          <TopicTree roots={tree.roots} active={topic} locale={locale} allLabel={d.allTopics} total={tree.total} />
          {scholars.docs.length ? (
            <>
              <h2 className="rule-head">{d.scholar}</h2>
              <Link href={`/${locale}/scholars`}>
                <span>{d.scholarsPage.all}</span>
                <span className="count">→</span>
              </Link>
              {scholars.docs.map((s) => (
                <Link key={s.id} href={`/${locale}/fatwas?scholar=${s.id}`} aria-current={s.id === scholar?.id}>
                  {s.name}
                </Link>
              ))}
            </>
          ) : null}
          <div className="almanac" style={{ marginTop: '2rem' }}>
            <p className="almanac-label">{d.home.askTitle}</p>
            <p>{d.home.askBody}</p>
            <Link className="read-link" href={`/${locale}/ask`}>
              {d.home.askButton}
            </Link>
          </div>
        </FilterPanel>
      </div>
    </div>
  )
}
